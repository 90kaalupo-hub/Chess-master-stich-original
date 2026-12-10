import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  Flag,
  Handshake,
  MessageSquareOff,
  Send,
  ShieldAlert,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import type { GameRecord, PieceColor, PromotionPiece, UserAccount, UserPreferences } from '../chess/types';
import type { RoomPublicView } from '../server/multiplayerEngine';
import { playChessSound } from '../audio/soundEffects';
import { Chessboard } from './Chessboard';

interface MultiplayerViewProps {
  initialRoomCode?: string;
  account: UserAccount;
  preferences: UserPreferences;
  onSaveCompletedGame: (game: GameRecord, ratedOutcome?: { actualScore: 1 | 0.5 | 0; opponentRating: number }) => void;
  onBackHome: () => void;
}

function formatClock(ms: number): string {
  if (ms <= 0) return '0:00';
  const sec = Math.ceil(ms / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  initialRoomCode,
  account,
  preferences,
  onSaveCompletedGame,
  onBackHome,
}) => {
  const [connected, setConnected] = useState(false);
  const [room, setRoom] = useState<RoomPublicView | null>(null);
  const [myColor, setMyColor] = useState<PieceColor>('w');
  const [openRooms, setOpenRooms] = useState<RoomPublicView[]>([]);
  const [onlinePlayers, setOnlinePlayers] = useState<Array<{ id: string; name: string; rating: number }>>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Create/Join setup
  const [joinCode, setJoinCode] = useState(initialRoomCode || '');
  const [baseMinutes, setBaseMinutes] = useState(5);
  const [incSeconds, setIncSeconds] = useState(3);
  const [isRated, setIsRated] = useState(false);
  const [isPrivate, setIsPrivate] = useState(true);
  const [prefColor, setPrefColor] = useState<'w' | 'b' | 'random'>('random');

  // Social & controls
  const [chatInput, setChatInput] = useState('');
  const [chatMuted, setChatMuted] = useState(false);
  const [blockedNames, setBlockedNames] = useState<string[]>([]);
  const [copiedCode, setCopiedCode] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'resign' | 'draw' | null>(null);

  // Smooth local clock interpolation between server ticks
  const [displayWhiteMs, setDisplayWhiteMs] = useState(0);
  const [displayBlackMs, setDisplayBlackMs] = useState(0);

  const wsRef = useRef<WebSocket | null>(null);
  const recordedGameRef = useRef<string | null>(null);
  const prevPlyRef = useRef<number>(0);

  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      setErrorMsg(null);
      ws.send(
        JSON.stringify({
          type: 'hello',
          userId: account.uid,
          name: account.displayName,
          rating: account.rating,
        })
      );

      // Auto-rejoin if deep link or saved session token exists
      const savedToken = sessionStorage.getItem('cm_mp_token');
      const savedCode = sessionStorage.getItem('cm_mp_code');
      const targetCode = initialRoomCode || savedCode;
      if (targetCode) {
        ws.send(
          JSON.stringify({
            type: 'join_room',
            code: targetCode,
            playerToken: savedToken && savedCode === targetCode ? savedToken : undefined,
          })
        );
      }
    };

    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data) as {
          type: string;
          room?: RoomPublicView;
          color?: PieceColor;
          code?: string;
          playerToken?: string;
          openRooms?: RoomPublicView[];
          onlinePlayers?: Array<{ id: string; name: string; rating: number }>;
          error?: string;
        };

        if (msg.type === 'lobby_update') {
          setOpenRooms(msg.openRooms || []);
          setOnlinePlayers(msg.onlinePlayers || []);
        } else if (msg.type === 'joined_room' && msg.room) {
          if (msg.playerToken && msg.code) {
            sessionStorage.setItem('cm_mp_token', msg.playerToken);
            sessionStorage.setItem('cm_mp_code', msg.code);
          }
          if (msg.color) setMyColor(msg.color);
          setRoom(msg.room);
          setDisplayWhiteMs(msg.room.whiteMs);
          setDisplayBlackMs(msg.room.blackMs);
          prevPlyRef.current = msg.room.ply;
          setErrorMsg(null);
        } else if (msg.type === 'room_state' && msg.room) {
          setRoom(msg.room);
          setDisplayWhiteMs(msg.room.whiteMs);
          setDisplayBlackMs(msg.room.blackMs);

          if (msg.room.ply > prevPlyRef.current) {
            if (msg.room.status === 'finished') {
              playChessSound(
                msg.room.result === '1/2-1/2' ? 'draw' : 'checkmate',
                preferences.soundEnabled
              );
            } else {
              playChessSound('move', preferences.soundEnabled);
            }
          }
          prevPlyRef.current = msg.room.ply;
        } else if (msg.type === 'error' && msg.error) {
          setErrorMsg(msg.error);
        }
      } catch {
        // Ignore malformed packets
      }
    };

    ws.onclose = () => setConnected(false);

    return () => {
      ws.close();
    };
  }, [account.uid, account.displayName, account.rating, initialRoomCode, preferences.soundEnabled]);

  // Smooth local clock countdown synced to server state
  useEffect(() => {
    if (!room || room.status !== 'active' || room.ply === 0) return;
    const t = setInterval(() => {
      if (room.turn === 'w') setDisplayWhiteMs((ms) => Math.max(0, ms - 250));
      else setDisplayBlackMs((ms) => Math.max(0, ms - 250));
    }, 250);
    return () => clearInterval(t);
  }, [room]);

  // Persist completed multiplayer game & update human Elo if rated
  useEffect(() => {
    if (!room || room.status !== 'finished' || room.result === '*') return;
    const key = `${room.code}_${room.movesSan.length}_${room.result}`;
    if (recordedGameRef.current === key) return;
    recordedGameRef.current = key;

    const actualScore: 1 | 0.5 | 0 =
      room.result === '1/2-1/2'
        ? 0.5
        : (room.result === '1-0' && myColor === 'w') || (room.result === '0-1' && myColor === 'b')
          ? 1
          : 0;

    const opponent = myColor === 'w' ? room.black : room.white;
    const rec: GameRecord = {
      id: `mp_${room.code}_${Date.now()}`,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      mode: 'multiplayer',
      whiteName: room.white?.name || 'White',
      blackName: room.black?.name || 'Black',
      whiteRating: room.white?.rating,
      blackRating: room.black?.rating,
      userColor: myColor,
      result: room.result,
      termination: room.termination,
      timeControl: room.timeControlLabel,
      pgn: room.pgn || '*',
      finalFen: room.fen,
      moveCount: Math.ceil(room.movesSan.length / 2),
      isFavorite: false,
    };

    onSaveCompletedGame(
      rec,
      room.rated && opponent ? { actualScore, opponentRating: opponent.rating } : undefined
    );
  }, [room, myColor, onSaveCompletedGame]);

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    }
  };

  const handleCreateRoom = () => {
    sendWs({
      type: 'create_room',
      baseSeconds: baseMinutes * 60,
      incrementSeconds: incSeconds,
      rated: isRated,
      isPrivate,
      preferredColor: prefColor,
    });
  };

  const handleJoinCode = (code: string) => {
    const clean = code.trim().toUpperCase();
    if (!clean) return;
    sendWs({ type: 'join_room', code: clean });
  };

  const handleMove = (mv: { from: string; to: string; promotion?: PromotionPiece }) => {
    if (!room || room.status !== 'active' || room.turn !== myColor) return;
    sendWs({
      type: 'move',
      from: mv.from,
      to: mv.to,
      promotion: mv.promotion,
      expectedPly: room.ply,
    });
  };

  const copyInviteLink = () => {
    if (!room) return;
    const url = `${window.location.origin}?room=${room.code}`;
    navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const lastMove = useMemo(() => {
    if (!room || room.movesSan.length === 0) return null;
    try {
      const c = new Chess();
      let last: { from: string; to: string } | null = null;
      for (const san of room.movesSan) {
        const m = c.move(san);
        if (m) last = { from: m.from, to: m.to };
      }
      return last;
    } catch {
      return null;
    }
  }, [room]);

  if (!room) {
    return (
      <div className="space-y-5 pb-8">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-1.5 text-xs font-medium text-[#A1A19A] hover:text-white min-h-[40px]"
          >
            <ArrowLeft className="w-4 h-4" />
            Home
          </button>
          <h1 className="text-lg font-semibold text-[#F4F4F1]">Online Multiplayer</h1>
          <div className="flex items-center gap-1.5 text-xs">
            {connected ? (
              <span className="text-[#84CC16] flex items-center gap-1">
                <Wifi className="w-3.5 h-3.5" /> Live
              </span>
            ) : (
              <span className="text-[#F87171] flex items-center gap-1">
                <WifiOff className="w-3.5 h-3.5" /> Offline
              </span>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-[#3A1E1E] border border-[#EF4444]/50 px-3 py-2 text-xs text-[#FCA5A5]">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Create Room */}
          <div className="lg:col-span-6 rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-4">
            <h2 className="text-sm font-semibold text-[#F4F4F1]">Create Match</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#A1A19A] block mb-1">Minutes</label>
                <select
                  value={baseMinutes}
                  onChange={(e) => setBaseMinutes(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[42px]"
                >
                  {[1, 2, 3, 5, 10, 15, 30].map((m) => (
                    <option key={m} value={m}>
                      {m} min
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-[#A1A19A] block mb-1">Increment (sec)</label>
                <select
                  value={incSeconds}
                  onChange={(e) => setIncSeconds(Number(e.target.value))}
                  className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[42px]"
                >
                  {[0, 1, 2, 3, 5, 10].map((s) => (
                    <option key={s} value={s}>
                      +{s}s
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setIsRated(false)}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium min-h-[40px] ${
                  !isRated ? 'bg-[#2E7D32] text-white' : 'bg-[#252522] text-[#A1A19A]'
                }`}
              >
                Casual (Unrated)
              </button>
              <button
                type="button"
                onClick={() => setIsRated(true)}
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-medium min-h-[40px] ${
                  isRated ? 'bg-[#2E7D32] text-white' : 'bg-[#252522] text-[#A1A19A]'
                }`}
              >
                Rated Match
              </button>
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <label className="flex items-center gap-2 text-[#E5E5DF] cursor-pointer">
                <input
                  type="checkbox"
                  checked={isPrivate}
                  onChange={(e) => setIsPrivate(e.target.checked)}
                  className="accent-[#2E7D32]"
                />
                Private invite-only room
              </label>

              <select
                value={prefColor}
                onChange={(e) => setPrefColor(e.target.value as 'w' | 'b' | 'random')}
                className="rounded-lg bg-[#141413] border border-[#30302C] px-2.5 py-1.5 text-xs text-white"
              >
                <option value="random">Random Color</option>
                <option value="w">Play White</option>
                <option value="b">Play Black</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleCreateRoom}
              disabled={!connected}
              className="w-full rounded-xl bg-[#2E7D32] hover:bg-[#388E3C] disabled:opacity-50 text-white py-3 text-xs font-semibold min-h-[46px]"
            >
              Create Game & Get Invite Link
            </button>
          </div>

          {/* Join by Code & Lobby */}
          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
              <h2 className="text-sm font-semibold text-[#F4F4F1]">Join by Code</h2>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  placeholder="Enter 6-character code"
                  maxLength={8}
                  className="flex-1 rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-sm font-mono uppercase text-white min-h-[42px]"
                />
                <button
                  type="button"
                  onClick={() => handleJoinCode(joinCode)}
                  disabled={!connected || !joinCode.trim()}
                  className="rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] disabled:opacity-50 px-4 py-2 text-xs font-semibold text-white min-h-[42px]"
                >
                  Join
                </button>
              </div>
            </div>

            <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F4F4F1]">Open Lobby & Online Presence</h2>
                <span className="text-xs text-[#A1A19A] flex items-center gap-1 tabular-nums">
                  <Users className="w-3.5 h-3.5 text-[#84CC16]" />
                  {onlinePlayers.length} online
                </span>
              </div>

              {openRooms.length === 0 ? (
                <p className="text-xs text-[#7D7D75]">
                  No public tables waiting right now. Create a public match or share a private link with a friend.
                </p>
              ) : (
                <div className="space-y-2 max-h-40 overflow-y-auto">
                  {openRooms.map((r) => (
                    <div
                      key={r.code}
                      className="flex items-center justify-between rounded-lg bg-[#161614] border border-[#2C2C28] px-3 py-2"
                    >
                      <div className="text-xs">
                        <span className="font-semibold text-[#F4F4F1]">
                          {r.white?.name || r.black?.name || 'Host'} (
                          {r.white?.rating || r.black?.rating || 1200})
                        </span>
                        <span className="block text-[11px] text-[#A1A19A]">
                          {r.timeControlLabel} · {r.rated ? 'Rated' : 'Casual'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleJoinCode(r.code)}
                        className="rounded-lg bg-[#2E7D32] px-3 py-1.5 text-xs font-semibold text-white min-h-[36px]"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  const opponent = myColor === 'w' ? room.black : room.white;
  const selfPlayer = myColor === 'w' ? room.white : room.black;
  const opponentColor: PieceColor = myColor === 'w' ? 'b' : 'w';
  const opponentName = opponent?.name || 'Waiting for opponent...';
  const isOpponentBlocked = opponent ? blockedNames.includes(opponent.name) : false;

  return (
    <div className="space-y-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            sessionStorage.removeItem('cm_mp_code');
            sessionStorage.removeItem('cm_mp_token');
            setRoom(null);
          }}
          className="flex items-center gap-1.5 text-xs font-medium text-[#A1A19A] hover:text-white min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Lobby
        </button>

        <div className="text-xs font-mono text-[#E5E5DF]">
          Room {room.code} · {room.timeControlLabel} · {room.rated ? 'Rated' : 'Casual'}
        </div>

        <button
          type="button"
          onClick={copyInviteLink}
          className="flex items-center gap-1.5 rounded-lg bg-[#252522] border border-[#34342F] px-3 py-1.5 text-xs text-[#F4F4F1] min-h-[38px]"
        >
          {copiedCode ? <Check className="w-3.5 h-3.5 text-[#84CC16]" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copiedCode ? 'Copied' : 'Invite'}</span>
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-lg bg-[#3A1E1E] border border-[#EF4444]/50 px-3 py-2 text-xs text-[#FCA5A5]">
          {errorMsg}
        </div>
      )}

      {room.status === 'waiting' && (
        <div className="rounded-xl bg-[#1D241C] border border-[#2E7D32]/60 p-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#F4F4F1]">Waiting for opponent to join</p>
            <p className="text-xs text-[#B8BEB4] mt-0.5">
              Share code <strong className="font-mono text-[#84CC16]">{room.code}</strong> or copy the invite link.
            </p>
          </div>
          <button
            type="button"
            onClick={copyInviteLink}
            className="rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
          >
            Copy Invite Link
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-2 max-w-[580px] w-full mx-auto">
          {/* Opponent bar */}
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#1B1B19] border border-[#2B2B27]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-[#F4F4F1] truncate">{opponentName}</span>
              {opponent && (
                <span className="text-xs font-mono text-[#A1A19A]">
                  ({opponent.rating}) · {opponent.connected ? 'Online' : 'Reconnecting'}
                </span>
              )}
            </div>
            <span
              className={`px-3 py-1 rounded-md font-mono text-sm font-bold tabular-nums ${
                room.status === 'active' && room.turn === opponentColor
                  ? 'bg-[#2E7D32] text-white'
                  : 'bg-[#252522] text-[#A1A19A]'
              }`}
            >
              {formatClock(opponentColor === 'w' ? displayWhiteMs : displayBlackMs)}
            </span>
          </div>

          <Chessboard
            fen={room.fen}
            orientation={myColor}
            interactive={room.status === 'active' && room.turn === myColor}
            allowedColor={myColor}
            theme={preferences.boardTheme}
            showCoordinates={preferences.showCoordinates}
            highlightLegalMoves={preferences.highlightLegalMoves}
            autoQueen={preferences.autoQueen}
            lastMove={lastMove}
            onMove={handleMove}
            onIllegalMove={() => playChessSound('illegal', preferences.soundEnabled)}
          />

          {/* Self bar */}
          <div className="flex items-center justify-between px-3 py-2 rounded-lg bg-[#1B1B19] border border-[#2B2B27]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="text-sm font-semibold text-[#F4F4F1] truncate">
                {selfPlayer?.name || account.displayName} (You)
              </span>
              <span className="text-xs font-mono text-[#A1A19A]">({account.rating})</span>
            </div>
            <span
              className={`px-3 py-1 rounded-md font-mono text-sm font-bold tabular-nums ${
                room.status === 'active' && room.turn === myColor
                  ? 'bg-[#2E7D32] text-white'
                  : 'bg-[#252522] text-[#A1A19A]'
              }`}
            >
              {formatClock(myColor === 'w' ? displayWhiteMs : displayBlackMs)}
            </span>
          </div>
        </div>

        {/* Right Column: Result, Controls, Chat */}
        <div className="lg:col-span-5 space-y-3">
          {room.status === 'finished' && (
            <div className="rounded-xl bg-[#1D261C] border border-[#84CC16]/60 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-base font-bold text-[#F4F4F1]">
                    {room.result === '1/2-1/2'
                      ? 'Draw'
                      : room.result === '1-0'
                        ? 'White Wins'
                        : 'Black Wins'}
                  </p>
                  <p className="text-xs text-[#B8BEB4]">{room.termination}</p>
                </div>
                <span className="font-mono text-lg font-bold text-[#84CC16]">{room.result}</span>
              </div>
              <button
                type="button"
                onClick={() => sendWs({ type: 'rematch' })}
                className="w-full rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] text-white py-2.5 text-xs font-semibold min-h-[42px]"
              >
                {room.rematchVotes[myColor] ? 'Waiting for opponent rematch...' : 'Request Rematch'}
              </button>
            </div>
          )}

          {room.drawOfferBy && room.drawOfferBy !== myColor && room.status === 'active' && (
            <div className="rounded-xl bg-[#26241B] border border-[#D97706]/50 p-3 flex items-center justify-between gap-2">
              <span className="text-xs text-[#FCD34D]">Opponent offered a draw</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'draw_action', action: 'accept' })}
                  className="px-3 py-1.5 rounded bg-[#2E7D32] text-xs font-semibold text-white"
                >
                  Accept
                </button>
                <button
                  type="button"
                  onClick={() => sendWs({ type: 'draw_action', action: 'decline' })}
                  className="px-3 py-1.5 rounded bg-[#33332E] text-xs text-[#E5E5DF]"
                >
                  Decline
                </button>
              </div>
            </div>
          )}

          {room.status === 'active' && (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction('draw')}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] border border-[#34342F] py-2.5 text-xs text-[#E5E5DF] min-h-[42px]"
              >
                <Handshake className="w-4 h-4" />
                Offer Draw
              </button>
              <button
                type="button"
                onClick={() => setConfirmAction('resign')}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#2E1E1E] hover:bg-[#3B2424] border border-[#5B2D2D] py-2.5 text-xs text-[#FCA5A5] min-h-[42px]"
              >
                <Flag className="w-4 h-4" />
                Resign
              </button>
            </div>
          )}

          {/* Chat & Social Privacy Controls */}
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#F4F4F1]">Match Chat</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setChatMuted((m) => !m)}
                  className={`p-1.5 rounded ${
                    chatMuted ? 'bg-[#3B2424] text-[#FCA5A5]' : 'bg-[#252522] text-[#A1A19A]'
                  }`}
                  title={chatMuted ? 'Unmute chat' : 'Mute chat'}
                >
                  <MessageSquareOff className="w-3.5 h-3.5" />
                </button>
                {opponent && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setBlockedNames((prev) =>
                          prev.includes(opponent.name) ? prev : [...prev, opponent.name]
                        )
                      }
                      className="p-1.5 rounded bg-[#252522] text-[#A1A19A] hover:text-[#FCA5A5]"
                      title="Block opponent messages"
                    >
                      <Ban className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        fetch('/api/bug-report', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            category: 'Player Report',
                            description: `Reported opponent in room ${room.code}`,
                          }),
                        }).catch(() => undefined);
                        setErrorMsg('Report submitted for review.');
                      }}
                      className="p-1.5 rounded bg-[#252522] text-[#A1A19A] hover:text-[#FBBF24]"
                      title="Report match"
                    >
                      <ShieldAlert className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
            </div>

            {chatMuted || isOpponentBlocked ? (
              <p className="text-xs text-[#7D7D75] py-4 text-center">Chat muted or opponent blocked.</p>
            ) : (
              <>
                <div className="h-32 overflow-y-auto space-y-1 text-xs bg-[#151513] rounded-lg p-2">
                  {room.chat.length === 0 ? (
                    <p className="text-[#66665F] text-center py-6">Say hello or Good Game!</p>
                  ) : (
                    room.chat.map((c) => (
                      <div key={c.id}>
                        <span className="font-semibold text-[#84CC16]">{c.senderName}: </span>
                        <span className="text-[#E5E5DF]">{c.text}</span>
                      </div>
                    ))
                  )}
                </div>

                <div className="flex gap-1.5">
                  {['GLHF', 'Nice move!', 'GG'].map((quick) => (
                    <button
                      key={quick}
                      type="button"
                      onClick={() => sendWs({ type: 'chat', text: quick })}
                      className="px-2 py-1 rounded bg-[#252522] hover:bg-[#2F2F2B] text-[11px] text-[#E5E5DF]"
                    >
                      {quick}
                    </button>
                  ))}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    sendWs({ type: 'chat', text: chatInput });
                    setChatInput('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Message opponent..."
                    maxLength={140}
                    className="flex-1 rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[38px]"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-[#2E7D32] px-3 py-2 text-white min-h-[38px]"
                    aria-label="Send message"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      </div>

      {confirmAction && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-xl bg-[#1E1E1C] border border-[#34342F] p-5">
            <h3 className="text-base font-semibold text-[#F4F4F1]">
              {confirmAction === 'resign' ? 'Resign Online Match?' : 'Offer Draw?'}
            </h3>
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="rounded-lg bg-[#272724] py-2.5 text-xs font-medium text-[#E5E5DF]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmAction === 'resign') sendWs({ type: 'resign' });
                  else sendWs({ type: 'draw_action', action: 'offer' });
                  setConfirmAction(null);
                }}
                className={`rounded-lg py-2.5 text-xs font-semibold text-white ${
                  confirmAction === 'resign' ? 'bg-[#B91C1C]' : 'bg-[#2E7D32]'
                }`}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
