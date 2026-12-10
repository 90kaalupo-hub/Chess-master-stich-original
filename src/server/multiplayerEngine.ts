import { Chess } from 'chess.js';

export interface MultiplayerPlayer {
  id: string;
  token: string;
  name: string;
  rating: number;
  connected: boolean;
  disconnectedAt?: number;
}

export interface ChatMessage {
  id: string;
  senderColor: 'w' | 'b';
  senderName: string;
  text: string;
  timestamp: number;
}

export interface MultiplayerRoom {
  code: string;
  createdAt: number;
  rated: boolean;
  isPrivate: boolean;
  timeControlLabel: string;
  baseMs: number;
  incrementMs: number;
  white: MultiplayerPlayer | null;
  black: MultiplayerPlayer | null;
  fen: string;
  pgn: string;
  movesSan: string[];
  ply: number;
  turn: 'w' | 'b';
  status: 'waiting' | 'active' | 'finished';
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: string;
  whiteMs: number;
  blackMs: number;
  lastClockUpdateAt: number;
  drawOfferBy: 'w' | 'b' | null;
  rematchVotes: { w: boolean; b: boolean };
  chat: ChatMessage[];
}

export interface RoomPublicView {
  code: string;
  rated: boolean;
  isPrivate: boolean;
  timeControlLabel: string;
  baseMs: number;
  incrementMs: number;
  white: { name: string; rating: number; connected: boolean } | null;
  black: { name: string; rating: number; connected: boolean } | null;
  fen: string;
  pgn: string;
  movesSan: string[];
  ply: number;
  turn: 'w' | 'b';
  status: 'waiting' | 'active' | 'finished';
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: string;
  whiteMs: number;
  blackMs: number;
  drawOfferBy: 'w' | 'b' | null;
  rematchVotes: { w: boolean; b: boolean };
  chat: ChatMessage[];
}

export class MultiplayerRoomManager {
  private rooms = new Map<string, MultiplayerRoom>();
  private chessInstances = new Map<string, Chess>();

  public generateRoomCode(): string {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars[Math.floor(Math.random() * chars.length)];
    }
    if (this.rooms.has(code)) return this.generateRoomCode();
    return code;
  }

  public createRoom(params: {
    hostId: string;
    hostName: string;
    hostRating: number;
    baseSeconds: number;
    incrementSeconds: number;
    rated: boolean;
    isPrivate: boolean;
    preferredColor?: 'w' | 'b' | 'random';
  }): { room: MultiplayerRoom; playerToken: string; color: 'w' | 'b' } {
    const code = this.generateRoomCode();
    const token = `tok_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    const color: 'w' | 'b' =
      params.preferredColor === 'b'
        ? 'b'
        : params.preferredColor === 'w'
          ? 'w'
          : Math.random() < 0.5
            ? 'w'
            : 'b';

    const player: MultiplayerPlayer = {
      id: params.hostId,
      token,
      name: params.hostName.slice(0, 32) || 'Player',
      rating: params.hostRating || 1200,
      connected: true,
    };

    const baseMs = Math.max(30, params.baseSeconds) * 1000;
    const incrementMs = Math.max(0, params.incrementSeconds) * 1000;
    const chess = new Chess();

    const room: MultiplayerRoom = {
      code,
      createdAt: Date.now(),
      rated: params.rated,
      isPrivate: params.isPrivate,
      timeControlLabel: `${Math.round(baseMs / 60000)}+${Math.round(incrementMs / 1000)}`,
      baseMs,
      incrementMs,
      white: color === 'w' ? player : null,
      black: color === 'b' ? player : null,
      fen: chess.fen(),
      pgn: '',
      movesSan: [],
      ply: 0,
      turn: 'w',
      status: 'waiting',
      result: '*',
      termination: '',
      whiteMs: baseMs,
      blackMs: baseMs,
      lastClockUpdateAt: Date.now(),
      drawOfferBy: null,
      rematchVotes: { w: false, b: false },
      chat: [],
    };

    this.rooms.set(code, room);
    this.chessInstances.set(code, chess);
    return { room, playerToken: token, color };
  }

  public joinRoom(params: {
    code: string;
    playerId: string;
    playerName: string;
    playerRating: number;
    existingToken?: string;
  }):
    | { ok: true; room: MultiplayerRoom; playerToken: string; color: 'w' | 'b' }
    | { ok: false; error: string } {
    const normalized = params.code.trim().toUpperCase();
    const room = this.rooms.get(normalized);
    if (!room) {
      return { ok: false, error: 'Game room not found.' };
    }

    // Reconnection via token
    if (params.existingToken) {
      if (room.white && room.white.token === params.existingToken) {
        room.white.connected = true;
        room.white.disconnectedAt = undefined;
        return { ok: true, room, playerToken: params.existingToken, color: 'w' };
      }
      if (room.black && room.black.token === params.existingToken) {
        room.black.connected = true;
        room.black.disconnectedAt = undefined;
        return { ok: true, room, playerToken: params.existingToken, color: 'b' };
      }
    }

    if (room.white && room.black) {
      return { ok: false, error: 'Room is already full.' };
    }

    const token = `tok_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
    const player: MultiplayerPlayer = {
      id: params.playerId,
      token,
      name: params.playerName.slice(0, 32) || 'Player',
      rating: params.playerRating || 1200,
      connected: true,
    };

    let color: 'w' | 'b';
    if (!room.white) {
      room.white = player;
      color = 'w';
    } else {
      room.black = player;
      color = 'b';
    }

    if (room.white && room.black && room.status === 'waiting') {
      room.status = 'active';
      room.lastClockUpdateAt = Date.now();
    }

    return { ok: true, room, playerToken: token, color };
  }

  public getRoom(code: string): MultiplayerRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  public listOpenRooms(): RoomPublicView[] {
    const out: RoomPublicView[] = [];
    for (const room of this.rooms.values()) {
      if (!room.isPrivate && room.status === 'waiting') {
        out.push(this.toPublicView(room));
      }
    }
    return out;
  }

  public toPublicView(room: MultiplayerRoom): RoomPublicView {
    this.syncClockOnly(room);
    return {
      code: room.code,
      rated: room.rated,
      isPrivate: room.isPrivate,
      timeControlLabel: room.timeControlLabel,
      baseMs: room.baseMs,
      incrementMs: room.incrementMs,
      white: room.white
        ? { name: room.white.name, rating: room.white.rating, connected: room.white.connected }
        : null,
      black: room.black
        ? { name: room.black.name, rating: room.black.rating, connected: room.black.connected }
        : null,
      fen: room.fen,
      pgn: room.pgn,
      movesSan: room.movesSan,
      ply: room.ply,
      turn: room.turn,
      status: room.status,
      result: room.result,
      termination: room.termination,
      whiteMs: room.whiteMs,
      blackMs: room.blackMs,
      drawOfferBy: room.drawOfferBy,
      rematchVotes: room.rematchVotes,
      chat: room.chat.slice(-40),
    };
  }

  private getColorForToken(room: MultiplayerRoom, token: string): 'w' | 'b' | null {
    if (room.white?.token === token) return 'w';
    if (room.black?.token === token) return 'b';
    return null;
  }

  public syncClockOnly(room: MultiplayerRoom, now = Date.now()): void {
    if (room.status !== 'active' || room.ply === 0) {
      room.lastClockUpdateAt = now;
      return;
    }
    const elapsed = Math.max(0, now - room.lastClockUpdateAt);
    room.lastClockUpdateAt = now;
    if (room.turn === 'w') {
      room.whiteMs = Math.max(0, room.whiteMs - elapsed);
      if (room.whiteMs === 0) {
        room.status = 'finished';
        room.result = '0-1';
        room.termination = 'White ran out of time';
      }
    } else {
      room.blackMs = Math.max(0, room.blackMs - elapsed);
      if (room.blackMs === 0) {
        room.status = 'finished';
        room.result = '1-0';
        room.termination = 'Black ran out of time';
      }
    }
  }

  public submitMove(params: {
    code: string;
    playerToken: string;
    from: string;
    to: string;
    promotion?: 'q' | 'r' | 'b' | 'n';
    expectedPly?: number;
    now?: number;
  }): { ok: true; room: MultiplayerRoom } | { ok: false; error: string } {
    const room = this.rooms.get(params.code.trim().toUpperCase());
    const chess = this.chessInstances.get(params.code.trim().toUpperCase());
    if (!room || !chess) return { ok: false, error: 'Room not found.' };

    const color = this.getColorForToken(room, params.playerToken);
    if (!color) return { ok: false, error: 'Unauthorized player token.' };
    if (room.status !== 'active') return { ok: false, error: 'Game is not active.' };
    if (room.turn !== color) return { ok: false, error: 'Not your turn.' };

    // Prevent duplicate / stale moves
    if (typeof params.expectedPly === 'number' && params.expectedPly !== room.ply) {
      return { ok: false, error: 'Duplicate or out-of-sync move rejected.' };
    }

    const now = params.now || Date.now();
    this.syncClockOnly(room, now);
    if (room.status !== 'active') {
      return { ok: false, error: room.termination || 'Time expired.' };
    }

    try {
      const move = chess.move({
        from: params.from,
        to: params.to,
        promotion: params.promotion,
      });
      if (!move) {
        return { ok: false, error: 'Illegal chess move.' };
      }

      // Apply increment after valid move (only once game clock has started)
      if (room.ply > 0) {
        if (color === 'w') room.whiteMs += room.incrementMs;
        else room.blackMs += room.incrementMs;
      }

      room.fen = chess.fen();
      room.pgn = chess.pgn();
      room.movesSan = chess.history();
      room.ply = room.movesSan.length;
      room.turn = chess.turn();
      room.drawOfferBy = null;
      room.lastClockUpdateAt = now;

      if (chess.isCheckmate()) {
        room.status = 'finished';
        room.result = color === 'w' ? '1-0' : '0-1';
        room.termination = 'Checkmate';
      } else if (chess.isStalemate()) {
        room.status = 'finished';
        room.result = '1/2-1/2';
        room.termination = 'Stalemate';
      } else if (chess.isThreefoldRepetition()) {
        room.status = 'finished';
        room.result = '1/2-1/2';
        room.termination = 'Threefold repetition';
      } else if (chess.isInsufficientMaterial()) {
        room.status = 'finished';
        room.result = '1/2-1/2';
        room.termination = 'Insufficient material';
      } else if (chess.isDraw()) {
        room.status = 'finished';
        room.result = '1/2-1/2';
        room.termination = 'Fifty-move rule';
      }

      return { ok: true, room };
    } catch {
      return { ok: false, error: 'Illegal chess move.' };
    }
  }

  public resign(code: string, playerToken: string): { ok: boolean; room?: MultiplayerRoom; error?: string } {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) return { ok: false, error: 'Room not found.' };
    const color = this.getColorForToken(room, playerToken);
    if (!color) return { ok: false, error: 'Unauthorized.' };
    if (room.status !== 'active') return { ok: false, error: 'Game already finished.' };

    room.status = 'finished';
    room.result = color === 'w' ? '0-1' : '1-0';
    room.termination = `${color === 'w' ? 'White' : 'Black'} resigned`;
    return { ok: true, room };
  }

  public handleDrawAction(
    code: string,
    playerToken: string,
    action: 'offer' | 'accept' | 'decline'
  ): { ok: boolean; room?: MultiplayerRoom; error?: string } {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) return { ok: false, error: 'Room not found.' };
    const color = this.getColorForToken(room, playerToken);
    if (!color) return { ok: false, error: 'Unauthorized.' };
    if (room.status !== 'active') return { ok: false, error: 'Game is not active.' };

    if (action === 'offer') {
      room.drawOfferBy = color;
    } else if (action === 'accept') {
      if (!room.drawOfferBy || room.drawOfferBy === color) {
        return { ok: false, error: 'No opponent draw offer to accept.' };
      }
      room.status = 'finished';
      room.result = '1/2-1/2';
      room.termination = 'Draw by mutual agreement';
      room.drawOfferBy = null;
    } else if (action === 'decline') {
      room.drawOfferBy = null;
    }
    return { ok: true, room };
  }

  public requestRematch(code: string, playerToken: string): { ok: boolean; room?: MultiplayerRoom; restarted?: boolean } {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) return { ok: false };
    const color = this.getColorForToken(room, playerToken);
    if (!color || room.status !== 'finished') return { ok: false };

    room.rematchVotes[color] = true;
    if (room.rematchVotes.w && room.rematchVotes.b) {
      // Swap colors for rematch
      const prevW = room.white;
      const prevB = room.black;
      room.white = prevB;
      room.black = prevW;
      const chess = new Chess();
      this.chessInstances.set(room.code, chess);
      room.fen = chess.fen();
      room.pgn = '';
      room.movesSan = [];
      room.ply = 0;
      room.turn = 'w';
      room.status = 'active';
      room.result = '*';
      room.termination = '';
      room.whiteMs = room.baseMs;
      room.blackMs = room.baseMs;
      room.lastClockUpdateAt = Date.now();
      room.drawOfferBy = null;
      room.rematchVotes = { w: false, b: false };
      return { ok: true, room, restarted: true };
    }
    return { ok: true, room, restarted: false };
  }

  public addChat(code: string, playerToken: string, text: string): { ok: boolean; room?: MultiplayerRoom } {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) return { ok: false };
    const color = this.getColorForToken(room, playerToken);
    if (!color) return { ok: false };
    const clean = text.trim().slice(0, 180);
    if (!clean) return { ok: false };
    const sender = color === 'w' ? room.white : room.black;
    room.chat.push({
      id: `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderColor: color,
      senderName: sender?.name || (color === 'w' ? 'White' : 'Black'),
      text: clean,
      timestamp: Date.now(),
    });
    if (room.chat.length > 100) room.chat = room.chat.slice(-100);
    return { ok: true, room };
  }

  public setConnectionState(code: string, playerToken: string, connected: boolean): MultiplayerRoom | null {
    const room = this.rooms.get(code.trim().toUpperCase());
    if (!room) return null;
    if (room.white?.token === playerToken) {
      room.white.connected = connected;
      room.white.disconnectedAt = connected ? undefined : Date.now();
    } else if (room.black?.token === playerToken) {
      room.black.connected = connected;
      room.black.disconnectedAt = connected ? undefined : Date.now();
    }
    return room;
  }
}
