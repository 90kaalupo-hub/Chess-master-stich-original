import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';
import { MultiplayerRoomManager } from './src/server/multiplayerEngine';

dotenv.config();

const PORT = 3000;
const app = express();
app.use(express.json({ limit: '1mb' }));

// Security headers
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

// ---- Admin Authorization & Entitlements Store ----
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
let claimedAdminHash: { salt: string; hash: string } | null = null;

interface EntitlementRecord {
  uid: string;
  displayName: string;
  isPremium: boolean;
  adFree: boolean;
  updatedAt: number;
}

const entitlementsMap = new Map<string, EntitlementRecord>();
const bugReports: Array<{ id: string; createdAt: number; category: string; description: string }> = [];
const onlineUsers = new Map<string, { id: string; name: string; rating: number; lastSeen: number }>();

function hashPasscode(passcode: string, salt: string): string {
  return crypto.scryptSync(passcode, salt, 64).toString('hex');
}

function signAdminToken(): string {
  const exp = Date.now() + 1000 * 60 * 60 * 4; // 4 hours
  const payload = Buffer.from(JSON.stringify({ role: 'admin', exp })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyAdminToken(authHeader?: string): boolean {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return false;
  const token = authHeader.slice(7).trim();
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'admin' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function isEnvPasscodeConfigured(): boolean {
  return Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'chess-master', timestamp: Date.now() });
});

// Public Chess.com API proxy (strictly public games only, validated username)
app.get('/api/chesscom/:username', async (req, res) => {
  const raw = String(req.params.username || '').trim().toLowerCase();
  if (!/^[a-z0-9_-]{2,32}$/.test(raw)) {
    res.status(400).json({ error: 'Invalid Chess.com username format.' });
    return;
  }
  const limit = Math.min(30, Math.max(1, Number(req.query.limit) || 15));
  try {
    const archivesResp = await fetch(`https://api.chess.com/pub/player/${raw}/games/archives`, {
      headers: { 'User-Agent': 'ChessMasterApp/1.0 (public-archive-reader)' },
    });
    if (!archivesResp.ok) {
      res.status(archivesResp.status).json({
        error:
          archivesResp.status === 404
            ? `Chess.com player "${raw}" not found.`
            : `Chess.com public API returned HTTP ${archivesResp.status}.`,
      });
      return;
    }
    const archivesJson = (await archivesResp.json()) as { archives?: string[] };
    const archives = Array.isArray(archivesJson.archives) ? archivesJson.archives : [];
    if (archives.length === 0) {
      res.json({ games: [] });
      return;
    }

    const latestUrl = archives[archives.length - 1];
    const parsedUrl = new URL(latestUrl);
    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'api.chess.com') {
      res.status(400).json({ error: 'Unexpected archive host.' });
      return;
    }

    const monthResp = await fetch(parsedUrl.toString(), {
      headers: { 'User-Agent': 'ChessMasterApp/1.0 (public-archive-reader)' },
    });
    if (!monthResp.ok) {
      res.status(monthResp.status).json({ error: 'Could not read latest monthly archive.' });
      return;
    }
    const monthJson = (await monthResp.json()) as { games?: unknown[] };
    const allGames = Array.isArray(monthJson.games) ? monthJson.games : [];
    res.json({ games: allGames.slice(-limit).reverse() });
  } catch {
    res.status(502).json({ error: 'Unable to reach Chess.com Published Data API.' });
  }
});

// Admin bootstrap / login endpoints
app.get('/api/admin/status', (_req, res) => {
  res.json({
    requiresFirstRunClaim: !isEnvPasscodeConfigured() && claimedAdminHash === null,
    envConfigured: isEnvPasscodeConfigured(),
  });
});

app.post('/api/admin/claim', (req, res) => {
  if (isEnvPasscodeConfigured() || claimedAdminHash !== null) {
    res.status(409).json({ error: 'Admin passcode already configured.' });
    return;
  }
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (passcode.length < 6) {
    res.status(400).json({ error: 'Choose an admin passcode of at least 6 characters.' });
    return;
  }
  const salt = crypto.randomBytes(16).toString('hex');
  claimedAdminHash = { salt, hash: hashPasscode(passcode, salt) };
  res.json({ token: signAdminToken() });
});

app.post('/api/admin/login', (req, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
  if (!passcode) {
    res.status(400).json({ error: 'Passcode required.' });
    return;
  }

  if (isEnvPasscodeConfigured()) {
    const expected = process.env.ADMIN_PASSCODE!.trim();
    const a = Buffer.from(passcode);
    const b = Buffer.from(expected);
    if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
      res.json({ token: signAdminToken() });
      return;
    }
    res.status(401).json({ error: 'Invalid admin passcode.' });
    return;
  }

  if (!claimedAdminHash) {
    res.status(400).json({ error: 'Admin passcode not yet claimed.' });
    return;
  }

  const candidate = hashPasscode(passcode, claimedAdminHash.salt);
  if (crypto.timingSafeEqual(Buffer.from(candidate), Buffer.from(claimedAdminHash.hash))) {
    res.json({ token: signAdminToken() });
    return;
  }
  res.status(401).json({ error: 'Invalid admin passcode.' });
});

app.get('/api/admin/metrics', (req, res) => {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'Admin authorization required.' });
    return;
  }
  res.json({
    activeRooms: roomManager.listOpenRooms().length,
    onlinePlayers: onlineUsers.size,
    entitlementRecords: Array.from(entitlementsMap.values()),
    bugReports: bugReports.slice(0, 20),
  });
});

app.post('/api/admin/entitlements', (req, res) => {
  if (!verifyAdminToken(req.headers.authorization)) {
    res.status(401).json({ error: 'Admin authorization required.' });
    return;
  }
  const uid = typeof req.body?.uid === 'string' ? req.body.uid.trim().slice(0, 64) : '';
  const displayName =
    typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 48) : 'Player';
  if (!uid) {
    res.status(400).json({ error: 'uid is required.' });
    return;
  }
  const rec: EntitlementRecord = {
    uid,
    displayName,
    isPremium: Boolean(req.body?.isPremium),
    adFree: Boolean(req.body?.adFree || req.body?.isPremium),
    updatedAt: Date.now(),
  };
  entitlementsMap.set(uid, rec);
  res.json({ ok: true, entitlement: rec });
});

app.get('/api/entitlements/:uid', (req, res) => {
  const uid = String(req.params.uid || '').trim().slice(0, 64);
  const found = entitlementsMap.get(uid);
  res.json(found || { uid, isPremium: false, adFree: false });
});

app.post('/api/bug-report', (req, res) => {
  const category = typeof req.body?.category === 'string' ? req.body.category.slice(0, 40) : 'General';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 1000) : '';
  if (!description) {
    res.status(400).json({ error: 'Description is required.' });
    return;
  }
  const entry = {
    id: `bug_${Date.now()}`,
    createdAt: Date.now(),
    category,
    description,
  };
  bugReports.unshift(entry);
  if (bugReports.length > 100) bugReports.length = 100;
  res.json({ ok: true, id: entry.id });
});

// ---- Real-Time WebSocket Multiplayer ----
const roomManager = new MultiplayerRoomManager();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface ClientMeta {
  ws: WebSocket;
  userId: string;
  userName: string;
  rating: number;
  roomCode?: string;
  playerToken?: string;
}

const clients = new Set<ClientMeta>();

function broadcastRoom(code: string) {
  const room = roomManager.getRoom(code);
  if (!room) return;
  const view = roomManager.toPublicView(room);
  const payload = JSON.stringify({ type: 'room_state', room: view });
  for (const c of clients) {
    if (c.roomCode === room.code && c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

function broadcastLobby() {
  const now = Date.now();
  for (const [id, u] of onlineUsers.entries()) {
    if (now - u.lastSeen > 120000) onlineUsers.delete(id);
  }
  const openRooms = roomManager.listOpenRooms();
  const presence = Array.from(onlineUsers.values()).map((u) => ({
    id: u.id,
    name: u.name,
    rating: u.rating,
  }));
  const payload = JSON.stringify({ type: 'lobby_update', openRooms, onlinePlayers: presence });
  for (const c of clients) {
    if (c.ws.readyState === WebSocket.OPEN) {
      c.ws.send(payload);
    }
  }
}

app.get('/api/multiplayer/rooms', (_req, res) => {
  res.json({ rooms: roomManager.listOpenRooms() });
});

wss.on('connection', (ws) => {
  const meta: ClientMeta = {
    ws,
    userId: `usr_${Math.random().toString(36).slice(2, 9)}`,
    userName: 'Guest Player',
    rating: 1200,
  };
  clients.add(meta);

  ws.on('message', (raw) => {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw.toString()) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type || '');
    if (type === 'hello') {
      meta.userId = typeof msg.userId === 'string' && msg.userId ? msg.userId.slice(0, 48) : meta.userId;
      meta.userName = typeof msg.name === 'string' && msg.name ? msg.name.slice(0, 32) : 'Guest Player';
      meta.rating = typeof msg.rating === 'number' ? Math.round(msg.rating) : 1200;
      onlineUsers.set(meta.userId, {
        id: meta.userId,
        name: meta.userName,
        rating: meta.rating,
        lastSeen: Date.now(),
      });
      broadcastLobby();
      return;
    }

    if (type === 'create_room') {
      const created = roomManager.createRoom({
        hostId: meta.userId,
        hostName: meta.userName,
        hostRating: meta.rating,
        baseSeconds: Number(msg.baseSeconds) || 300,
        incrementSeconds: Number(msg.incrementSeconds) || 3,
        rated: Boolean(msg.rated),
        isPrivate: Boolean(msg.isPrivate),
        preferredColor:
          msg.preferredColor === 'w' || msg.preferredColor === 'b' ? msg.preferredColor : 'random',
      });
      meta.roomCode = created.room.code;
      meta.playerToken = created.playerToken;
      ws.send(
        JSON.stringify({
          type: 'joined_room',
          code: created.room.code,
          color: created.color,
          playerToken: created.playerToken,
          room: roomManager.toPublicView(created.room),
        })
      );
      broadcastLobby();
      return;
    }

    if (type === 'join_room') {
      const code = String(msg.code || '').trim().toUpperCase();
      const joined = roomManager.joinRoom({
        code,
        playerId: meta.userId,
        playerName: meta.userName,
        playerRating: meta.rating,
        existingToken: typeof msg.playerToken === 'string' ? msg.playerToken : undefined,
      });
      if (!joined.ok) {
        ws.send(JSON.stringify({ type: 'error', error: joined.error }));
        return;
      }
      meta.roomCode = joined.room.code;
      meta.playerToken = joined.playerToken;
      ws.send(
        JSON.stringify({
          type: 'joined_room',
          code: joined.room.code,
          color: joined.color,
          playerToken: joined.playerToken,
          room: roomManager.toPublicView(joined.room),
        })
      );
      broadcastRoom(joined.room.code);
      broadcastLobby();
      return;
    }

    if (!meta.roomCode || !meta.playerToken) return;

    if (type === 'move') {
      const resMove = roomManager.submitMove({
        code: meta.roomCode,
        playerToken: meta.playerToken,
        from: String(msg.from || ''),
        to: String(msg.to || ''),
        promotion:
          msg.promotion === 'q' || msg.promotion === 'r' || msg.promotion === 'b' || msg.promotion === 'n'
            ? msg.promotion
            : undefined,
        expectedPly: typeof msg.expectedPly === 'number' ? msg.expectedPly : undefined,
      });
      if (!resMove.ok) {
        ws.send(JSON.stringify({ type: 'error', error: resMove.error }));
        broadcastRoom(meta.roomCode);
        return;
      }
      broadcastRoom(meta.roomCode);
      return;
    }

    if (type === 'resign') {
      roomManager.resign(meta.roomCode, meta.playerToken);
      broadcastRoom(meta.roomCode);
      return;
    }

    if (type === 'draw_action') {
      const action = msg.action === 'offer' || msg.action === 'accept' || msg.action === 'decline' ? msg.action : 'decline';
      roomManager.handleDrawAction(meta.roomCode, meta.playerToken, action);
      broadcastRoom(meta.roomCode);
      return;
    }

    if (type === 'rematch') {
      roomManager.requestRematch(meta.roomCode, meta.playerToken);
      broadcastRoom(meta.roomCode);
      return;
    }

    if (type === 'chat') {
      roomManager.addChat(meta.roomCode, meta.playerToken, String(msg.text || ''));
      broadcastRoom(meta.roomCode);
      return;
    }

    if (type === 'sync_clock') {
      broadcastRoom(meta.roomCode);
    }
  });

  ws.on('close', () => {
    clients.delete(meta);
    if (meta.roomCode && meta.playerToken) {
      roomManager.setConnectionState(meta.roomCode, meta.playerToken, false);
      broadcastRoom(meta.roomCode);
    }
  });
});

// Periodically check active room clocks for timeout flags (every 1s)
setInterval(() => {
  for (const c of clients) {
    if (c.roomCode) {
      const room = roomManager.getRoom(c.roomCode);
      if (room && room.status === 'active' && room.ply > 0) {
        const prevStatus = room.status;
        roomManager.syncClockOnly(room);
        if (room.status !== prevStatus) {
          broadcastRoom(room.code);
        }
      }
    }
  }
}, 1000);

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Chess Master server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
