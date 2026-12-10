import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  Bot,
  Flag,
  Handshake,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Save,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type {
  GameRecord,
  PieceColor,
  PromotionPiece,
  TimeControl,
  UserPreferences,
} from '../chess/types';
import { BOT_ROSTER, getBotById } from '../chess/bots/botRoster';
import { chooseBotMove } from '../chess/bots/botEngine';
import { getCapturedPieces } from '../chess/pgn/pgnTools';
import { identifyOpening } from '../chess/openings/openingBook';
import { playChessSound } from '../audio/soundEffects';
import { Chessboard } from './Chessboard';
import { ChessPieceSvg } from './ChessPieceSvg';

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'untimed', label: 'Untimed', category: 'untimed', baseSeconds: 0, incrementSeconds: 0 },
  { id: 'bullet_1_0', label: '1+0', category: 'bullet', baseSeconds: 60, incrementSeconds: 0 },
  { id: 'bullet_1_1', label: '1+1', category: 'bullet', baseSeconds: 60, incrementSeconds: 1 },
  { id: 'bullet_2_1', label: '2+1', category: 'bullet', baseSeconds: 120, incrementSeconds: 1 },
  { id: 'blitz_3_0', label: '3+0', category: 'blitz', baseSeconds: 180, incrementSeconds: 0 },
  { id: 'blitz_3_2', label: '3+2', category: 'blitz', baseSeconds: 180, incrementSeconds: 2 },
  { id: 'blitz_5_0', label: '5+0', category: 'blitz', baseSeconds: 300, incrementSeconds: 0 },
  { id: 'rapid_10_0', label: '10+0', category: 'rapid', baseSeconds: 600, incrementSeconds: 0 },
  { id: 'rapid_10_5', label: '10+5', category: 'rapid', baseSeconds: 600, incrementSeconds: 5 },
  { id: 'rapid_15_10', label: '15+10', category: 'rapid', baseSeconds: 900, incrementSeconds: 10 },
  { id: 'daily_1d', label: '1 Day', category: 'daily', baseSeconds: 86400, incrementSeconds: 0, isDaily: true },
  { id: 'daily_3d', label: '3 Days', category: 'daily', baseSeconds: 259200, incrementSeconds: 0, isDaily: true },
  { id: 'daily_7d', label: '7 Days', category: 'daily', baseSeconds: 604800, incrementSeconds: 0, isDaily: true },
];

function formatClock(ms: number, isDaily?: boolean): string {
  if (ms <= 0) return '0:00';
  if (isDaily) {
    const hours = Math.floor(ms / 3600000);
    const days = Math.floor(hours / 24);
    const remH = hours % 24;
    return days > 0 ? `${days}d ${remH}h` : `${hours}h`;
  }
  const totalSec = Math.ceil(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

interface PlayArenaProps {
  initialMode: 'bot' | 'bot_vs_bot' | 'local' | 'resume';
  initialBotId?: string;
  initialFen?: string;
  resumeGame?: GameRecord;
  preferences: UserPreferences;
  userDisplayName: string;
  userRating: number;
  onToggleSound: () => void;
  onSaveGame: (game: GameRecord) => void;
  onAnalyzeGame: (game: GameRecord) => void;
  onBackHome: () => void;
}

export const PlayArena: React.FC<PlayArenaProps> = ({
  initialMode,
  initialBotId,
  initialFen,
  resumeGame,
  preferences,
  userDisplayName,
  userRating,
  onToggleSound,
  onSaveGame,
  onAnalyzeGame,
  onBackHome,
}) => {
  const [playType, setPlayType] = useState<'bot' | 'bot_vs_bot' | 'local'>(() => {
    if (resumeGame) {
      return resumeGame.mode === 'bot_vs_bot'
        ? 'bot_vs_bot'
        : resumeGame.mode === 'bot'
          ? 'bot'
          : 'local';
    }
    return initialMode === 'resume' ? 'bot' : initialMode;
  });

  const [whiteBotId, setWhiteBotId] = useState<string>(initialBotId || BOT_ROSTER[2].id);
  const [blackBotId, setBlackBotId] = useState<string>(initialBotId || resumeGame?.botId || BOT_ROSTER[2].id);
  const [userSidePref, setUserSidePref] = useState<'w' | 'b' | 'random'>(
    resumeGame?.userColor || 'w'
  );
  const [userColor, setUserColor] = useState<PieceColor>(resumeGame?.userColor || 'w');
  const [orientation, setOrientation] = useState<PieceColor>(resumeGame?.userColor || 'w');

  const [selectedTcId, setSelectedTcId] = useState<string>('rapid_10_0');
  const [customMinutes, setCustomMinutes] = useState<number>(5);
  const [customIncrement, setCustomIncrement] = useState<number>(3);
  const [useCustomTc, setUseCustomTc] = useState<boolean>(false);

  const [gameStarted, setGameStarted] = useState<boolean>(Boolean(resumeGame || initialFen));
  const [gameId, setGameId] = useState<string>(() => resumeGame?.id || `game_${Date.now()}`);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [botThinking, setBotThinking] = useState<boolean>(false);

  // Chess state timeline
  const [startFen, setStartFen] = useState<string>(() => {
    if (resumeGame?.initialFen) return resumeGame.initialFen;
    if (initialFen) return initialFen;
    return new Chess().fen();
  });

  const [movesSan, setMovesSan] = useState<string[]>(() => {
    if (resumeGame?.pgn) {
      try {
        const c = new Chess();
        c.loadPgn(resumeGame.pgn, { strict: false });
        return c.history();
      } catch {
        return [];
      }
    }
    return [];
  });

  const [viewPly, setViewPly] = useState<number>(() => movesSan.length);
  const [redoStack, setRedoStack] = useState<string[]>([]);

  const [gameResult, setGameResult] = useState<{
    result: '1-0' | '0-1' | '1/2-1/2' | '*';
    termination: string;
    isDraw?: boolean;
  }>({
    result: resumeGame?.result || '*',
    termination: resumeGame?.termination || '',
    isDraw: resumeGame?.result === '1/2-1/2',
  });

  const activeTimeControl = useMemo<TimeControl>(() => {
    if (useCustomTc) {
      return {
        id: 'custom',
        label: `${customMinutes}+${customIncrement}`,
        category: 'custom',
        baseSeconds: Math.max(1, customMinutes) * 60,
        incrementSeconds: Math.max(0, customIncrement),
      };
    }
    return TIME_CONTROLS.find((t) => t.id === selectedTcId) || TIME_CONTROLS[7];
  }, [useCustomTc, customMinutes, customIncrement, selectedTcId]);

  const [whiteMs, setWhiteMs] = useState<number>(
    activeTimeControl.baseSeconds > 0 ? activeTimeControl.baseSeconds * 1000 : 0
  );
  const [blackMs, setBlackMs] = useState<number>(
    activeTimeControl.baseSeconds > 0 ? activeTimeControl.baseSeconds * 1000 : 0
  );

  // Dialogs & notifications
  const [confirmDialog, setConfirmDialog] = useState<'resign' | 'draw' | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const botAbortRef = useRef<AbortController | null>(null);

  // Recompute current board state from startFen + movesSan[0..viewPly]
  const { currentChess, lastMove } = useMemo(() => {
    const c = new Chess(startFen === new Chess().fen() ? undefined : startFen);
    let last: { from: string; to: string } | null = null;
    for (let i = 0; i < viewPly && i < movesSan.length; i++) {
      try {
        const mv = c.move(movesSan[i]);
        if (mv) last = { from: mv.from, to: mv.to };
      } catch {
        break;
      }
    }
    return { currentChess: c, lastMove: last };
  }, [startFen, movesSan, viewPly]);

  const liveChess = useMemo(() => {
    const c = new Chess(startFen === new Chess().fen() ? undefined : startFen);
    for (const san of movesSan) {
      try {
        c.move(san);
      } catch {
        break;
      }
    }
    return c;
  }, [startFen, movesSan]);

  const isViewingLatest = viewPly === movesSan.length;
  const turn = liveChess.turn();
  const isFinished = gameResult.result !== '*';

  const whiteBot = getBotById(whiteBotId);
  const blackBot = getBotById(blackBotId);

  const whitePlayerLabel =
    playType === 'bot_vs_bot'
      ? `${whiteBot.name} (${whiteBot.ratingEstimate})`
      : playType === 'bot' && userColor === 'b'
        ? `${blackBot.name} (${blackBot.ratingEstimate})`
        : playType === 'local'
          ? 'White'
          : `${userDisplayName} (${userRating})`;

  const blackPlayerLabel =
    playType === 'bot_vs_bot'
      ? `${blackBot.name} (${blackBot.ratingEstimate})`
      : playType === 'bot' && userColor === 'w'
        ? `${blackBot.name} (${blackBot.ratingEstimate})`
        : playType === 'local'
          ? 'Black'
          : `${userDisplayName} (${userRating})`;

  const buildCurrentGameRecord = (
    overrideResult?: { result: '1-0' | '0-1' | '1/2-1/2' | '*'; termination: string }
  ): GameRecord => {
    const c = new Chess(startFen === new Chess().fen() ? undefined : startFen);
    c.setHeader('White', whitePlayerLabel);
    c.setHeader('Black', blackPlayerLabel);
    const finalRes = overrideResult?.result ?? gameResult.result;
    c.setHeader('Result', finalRes);
    c.setHeader('TimeControl', activeTimeControl.label);
    for (const san of movesSan) {
      c.move(san);
    }
    const op = startFen === new Chess().fen() ? identifyOpening(movesSan) : undefined;
    return {
      id: gameId,
      createdAt: resumeGame?.createdAt || Date.now(),
      updatedAt: Date.now(),
      mode: playType,
      whiteName: whitePlayerLabel,
      blackName: blackPlayerLabel,
      userColor: playType === 'bot' ? userColor : undefined,
      botId: playType === 'bot' ? blackBot.id : undefined,
      result: finalRes,
      termination: overrideResult?.termination ?? gameResult.termination,
      timeControl: activeTimeControl.label,
      pgn: c.pgn(),
      initialFen: startFen === new Chess().fen() ? undefined : startFen,
      finalFen: c.fen(),
      moveCount: Math.ceil(movesSan.length / 2),
      openingEco: op?.eco,
      openingName: op?.name,
      isFavorite: resumeGame?.isFavorite || false,
    };
  };

  // Detect automatic game-ending states
  const evaluateBoardEndState = (c: Chess): { result: '1-0' | '0-1' | '1/2-1/2'; termination: string; isDraw: boolean } | null => {
    if (c.isCheckmate()) {
      const winner = c.turn() === 'w' ? '0-1' : '1-0';
      return { result: winner, termination: 'Checkmate', isDraw: false };
    }
    if (c.isStalemate()) {
      return { result: '1/2-1/2', termination: 'Stalemate', isDraw: true };
    }
    if (c.isThreefoldRepetition()) {
      return { result: '1/2-1/2', termination: 'Draw by threefold repetition', isDraw: true };
    }
    if (c.isInsufficientMaterial()) {
      return { result: '1/2-1/2', termination: 'Draw by insufficient material', isDraw: true };
    }
    if (c.isDraw()) {
      return { result: '1/2-1/2', termination: 'Draw by fifty-move rule', isDraw: true };
    }
    return null;
  };

  const applyMoveObject = (moveArgs: { from: string; to: string; promotion?: PromotionPiece }) => {
    if (isFinished || isPaused || !isViewingLatest) return false;

    const nextChess = new Chess(liveChess.fen());
    try {
      const played = nextChess.move(moveArgs);
      if (!played) {
        playChessSound('illegal', preferences.soundEnabled);
        return false;
      }

      const nextMoves = [...movesSan, played.san];
      setMovesSan(nextMoves);
      setViewPly(nextMoves.length);
      setRedoStack([]);

      // Apply clock increment
      if (activeTimeControl.baseSeconds > 0 && movesSan.length > 0) {
        const incMs = activeTimeControl.incrementSeconds * 1000;
        if (played.color === 'w') setWhiteMs((w) => w + incMs);
        else setBlackMs((b) => b + incMs);
      }

      const end = evaluateBoardEndState(nextChess);
      if (end) {
        setGameResult(end);
        playChessSound(end.isDraw ? 'draw' : 'checkmate', preferences.soundEnabled);
        // Save completed game automatically
        const c = new Chess(startFen === new Chess().fen() ? undefined : startFen);
        c.setHeader('White', whitePlayerLabel);
        c.setHeader('Black', blackPlayerLabel);
        c.setHeader('Result', end.result);
        for (const s of nextMoves) c.move(s);
        const op = startFen === new Chess().fen() ? identifyOpening(nextMoves) : undefined;
        onSaveGame({
          id: gameId,
          createdAt: resumeGame?.createdAt || Date.now(),
          updatedAt: Date.now(),
          mode: playType,
          whiteName: whitePlayerLabel,
          blackName: blackPlayerLabel,
          userColor: playType === 'bot' ? userColor : undefined,
          botId: playType === 'bot' ? blackBot.id : undefined,
          result: end.result,
          termination: end.termination,
          timeControl: activeTimeControl.label,
          pgn: c.pgn(),
          initialFen: startFen === new Chess().fen() ? undefined : startFen,
          finalFen: c.fen(),
          moveCount: Math.ceil(nextMoves.length / 2),
          openingEco: op?.eco,
          openingName: op?.name,
          isFavorite: resumeGame?.isFavorite || false,
        });
      } else if (nextChess.inCheck()) {
        playChessSound('check', preferences.soundEnabled);
      } else if (played.san === 'O-O' || played.san === 'O-O-O') {
        playChessSound('castle', preferences.soundEnabled);
      } else if (played.captured) {
        playChessSound('capture', preferences.soundEnabled);
      } else {
        playChessSound('move', preferences.soundEnabled);
      }

      return true;
    } catch {
      playChessSound('illegal', preferences.soundEnabled);
      return false;
    }
  };

  // Clock ticker
  useEffect(() => {
    if (!gameStarted || isFinished || isPaused || activeTimeControl.baseSeconds <= 0 || movesSan.length === 0) {
      return;
    }
    const timer = setInterval(() => {
      if (turn === 'w') {
        setWhiteMs((prev) => {
          const next = Math.max(0, prev - 250);
          if (next === 0) {
            setGameResult({ result: '0-1', termination: 'White ran out of time', isDraw: false });
          }
          return next;
        });
      } else {
        setBlackMs((prev) => {
          const next = Math.max(0, prev - 250);
          if (next === 0) {
            setGameResult({ result: '1-0', termination: 'Black ran out of time', isDraw: false });
          }
          return next;
        });
      }
    }, 250);
    return () => clearInterval(timer);
  }, [gameStarted, isFinished, isPaused, activeTimeControl.baseSeconds, movesSan.length, turn]);

  // Bot turn execution (strictly respects selected mode: never runs Bot-vs-Bot in Human-vs-Bot!)
  useEffect(() => {
    if (!gameStarted || isFinished || isPaused || !isViewingLatest) return;

    const shouldBotMove =
      playType === 'bot_vs_bot' || (playType === 'bot' && turn !== userColor);

    if (!shouldBotMove) return;

    const botToUse =
      playType === 'bot_vs_bot' ? (turn === 'w' ? whiteBot : blackBot) : blackBot;

    const controller = new AbortController();
    botAbortRef.current = controller;
    setBotThinking(true);

    chooseBotMove(liveChess.fen(), botToUse, {
      thinkSpeed: preferences.botThinkSpeed,
      signal: controller.signal,
    })
      .then((choice) => {
        if (controller.signal.aborted) return;
        const from = choice.uci.slice(0, 2);
        const to = choice.uci.slice(2, 4);
        const promo = choice.uci.length > 4 ? (choice.uci[4] as PromotionPiece) : undefined;
        applyMoveObject({ from, to, promotion: promo });
      })
      .catch(() => {
        // Cancelled cleanly
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setBotThinking(false);
        }
      });

    return () => {
      controller.abort();
      setBotThinking(false);
    };
  }, [
    gameStarted,
    isFinished,
    isPaused,
    isViewingLatest,
    playType,
    turn,
    userColor,
    liveChess,
    whiteBot,
    blackBot,
    preferences.botThinkSpeed,
  ]);

  const startNewGame = (overrideType?: 'bot' | 'bot_vs_bot' | 'local') => {
    botAbortRef.current?.abort();
    const chosenType = overrideType || playType;
    const assignedColor: PieceColor =
      userSidePref === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : userSidePref;

    setPlayType(chosenType);
    setUserColor(assignedColor);
    setOrientation(chosenType === 'bot' ? assignedColor : 'w');
    setGameId(`game_${Date.now()}`);
    setStartFen(initialFen || new Chess().fen());
    setMovesSan([]);
    setViewPly(0);
    setRedoStack([]);
    setGameResult({ result: '*', termination: '' });
    setIsPaused(false);
    setWhiteMs(activeTimeControl.baseSeconds * 1000);
    setBlackMs(activeTimeControl.baseSeconds * 1000);
    setGameStarted(true);
  };

  const handleUndo = () => {
    if (playType === 'bot_vs_bot' || isFinished || movesSan.length === 0) return;
    botAbortRef.current?.abort();
    const stepsBack = playType === 'bot' && turn === userColor && movesSan.length >= 2 ? 2 : 1;
    const removed = movesSan.slice(-stepsBack);
    const remaining = movesSan.slice(0, -stepsBack);
    setMovesSan(remaining);
    setViewPly(remaining.length);
    setRedoStack((prev) => [...removed, ...prev]);
  };

  const handleRedo = () => {
    if (redoStack.length === 0 || isFinished) return;
    const nextMove = redoStack[0];
    setRedoStack((prev) => prev.slice(1));
    const nextMoves = [...movesSan, nextMove];
    setMovesSan(nextMoves);
    setViewPly(nextMoves.length);
  };

  const executeResign = () => {
    setConfirmDialog(null);
    botAbortRef.current?.abort();
    const losingColor: PieceColor = playType === 'bot' ? userColor : turn;
    const result: '1-0' | '0-1' = losingColor === 'w' ? '0-1' : '1-0';
    const termination = `${losingColor === 'w' ? 'White' : 'Black'} resigned`;
    setGameResult({ result, termination, isDraw: false });
    playChessSound('checkmate', preferences.soundEnabled);
    onSaveGame(buildCurrentGameRecord({ result, termination }));
  };

  const executeDrawOffer = () => {
    setConfirmDialog(null);
    if (playType === 'local') {
      const termination = 'Draw by mutual agreement';
      setGameResult({ result: '1/2-1/2', termination, isDraw: true });
      playChessSound('draw', preferences.soundEnabled);
      onSaveGame(buildCurrentGameRecord({ result: '1/2-1/2', termination }));
      return;
    }

    // Bot evaluates draw offer honestly: accepts if evaluation is near equal or bot is behind
    const cap = getCapturedPieces(liveChess.fen());
    const botAdvantage = userColor === 'w' ? -cap.advantageWhite : cap.advantageWhite;
    if (botAdvantage <= 1 && movesSan.length >= 20) {
      const termination = 'Bot accepted draw offer';
      setGameResult({ result: '1/2-1/2', termination, isDraw: true });
      playChessSound('draw', preferences.soundEnabled);
      onSaveGame(buildCurrentGameRecord({ result: '1/2-1/2', termination }));
    } else {
      setToastMsg(`${blackBot.name} declined the draw offer and wants to play on.`);
      setTimeout(() => setToastMsg(null), 3000);
    }
  };

  const handleSaveCurrent = () => {
    const rec = buildCurrentGameRecord();
    onSaveGame(rec);
    setToastMsg('Game saved to History.');
    setTimeout(() => setToastMsg(null), 2500);
  };

  const capturedInfo = useMemo(() => getCapturedPieces(currentChess.fen()), [currentChess]);

  const allowedBoardColor: PieceColor | 'both' =
    !gameStarted || isFinished || isPaused || !isViewingLatest
      ? 'w' // interactive=false handles lock
      : playType === 'bot'
        ? userColor
        : playType === 'local'
          ? 'both'
          : 'w';

  const boardInteractive =
    gameStarted &&
    !isFinished &&
    !isPaused &&
    isViewingLatest &&
    (playType === 'local' || (playType === 'bot' && turn === userColor));

  // Pre-Game Setup Panel
  if (!gameStarted) {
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
          <h1 className="text-lg font-semibold text-[#F4F4F1]">Play Setup</h1>
          <div className="w-14" />
        </div>

        {/* Mode Selector */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-[#1C1C1A] border border-[#2C2C28]">
          {[
            { id: 'bot' as const, label: 'Human vs Bot' },
            { id: 'local' as const, label: 'Pass & Play' },
            { id: 'bot_vs_bot' as const, label: 'Bot vs Bot' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setPlayType(m.id)}
              className={`py-2.5 px-2 rounded-lg text-xs font-semibold transition-colors min-h-[44px] ${
                playType === m.id
                  ? 'bg-[#2E7D32] text-white'
                  : 'text-[#A1A19A] hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Bot Roster */}
        {playType !== 'local' && (
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#F4F4F1]">
                {playType === 'bot_vs_bot' ? 'Select Black Bot (and White Bot below)' : 'Choose Opponent Bot'}
              </h2>
              <span className="text-xs text-[#A1A19A] tabular-nums">12 calibrated bots</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
              {BOT_ROSTER.map((bot) => {
                const selected = blackBotId === bot.id;
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => setBlackBotId(bot.id)}
                    className={`text-left rounded-lg p-3 border transition-colors ${
                      selected
                        ? 'bg-[#232D22] border-[#84CC16]'
                        : 'bg-[#171715] border-[#2C2C28] hover:border-[#3E3E38]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#F4F4F1] flex items-center gap-1.5">
                        <Bot className="w-4 h-4" style={{ color: bot.accentColor }} />
                        {bot.name}
                      </span>
                      <span className="text-xs font-mono font-semibold text-[#A3E635] tabular-nums">
                        ~{bot.ratingEstimate}
                      </span>
                    </div>
                    <p className="text-xs text-[#A1A19A] mt-1">
                      {bot.tierLabel} · {bot.personality.replace('_', ' ')}
                    </p>
                    <p className="text-[11px] text-[#7D7D75] mt-1 line-clamp-1">{bot.tagline}</p>
                  </button>
                );
              })}
            </div>

            {playType === 'bot_vs_bot' && (
              <div className="pt-2 border-t border-[#2B2B27]">
                <label className="text-xs font-medium text-[#A1A19A] block mb-1.5">White Bot</label>
                <select
                  value={whiteBotId}
                  onChange={(e) => setWhiteBotId(e.target.value)}
                  className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2.5 text-sm text-[#F4F4F1] min-h-[44px]"
                >
                  {BOT_ROSTER.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} — {b.tierLabel} (~{b.ratingEstimate})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {playType === 'bot' && (
              <div className="pt-2 border-t border-[#2B2B27] flex items-center justify-between gap-3">
                <span className="text-xs font-medium text-[#A1A19A]">Play as</span>
                <div className="flex gap-1.5">
                  {[
                    { id: 'w' as const, label: 'White' },
                    { id: 'random' as const, label: 'Random' },
                    { id: 'b' as const, label: 'Black' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setUserSidePref(s.id)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-medium min-h-[40px] ${
                        userSidePref === s.id
                          ? 'bg-[#2E7D32] text-white'
                          : 'bg-[#252522] text-[#A1A19A] hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Time Control Picker */}
        <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#F4F4F1]">Time Control</h2>
            <button
              type="button"
              onClick={() => setUseCustomTc((v) => !v)}
              className={`text-xs font-medium px-3 py-1.5 rounded-lg min-h-[36px] ${
                useCustomTc ? 'bg-[#2E7D32] text-white' : 'bg-[#252522] text-[#A1A19A]'
              }`}
            >
              Custom
            </button>
          </div>

          {!useCustomTc ? (
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
              {TIME_CONTROLS.map((tc) => (
                <button
                  key={tc.id}
                  type="button"
                  onClick={() => setSelectedTcId(tc.id)}
                  className={`py-2 px-2 rounded-lg text-xs font-medium border min-h-[42px] tabular-nums ${
                    selectedTcId === tc.id
                      ? 'bg-[#232D22] border-[#84CC16] text-[#F4F4F1]'
                      : 'bg-[#171715] border-[#2C2C28] text-[#A1A19A] hover:text-white'
                  }`}
                >
                  <span className="block font-semibold">{tc.label}</span>
                  <span className="block text-[10px] opacity-75 capitalize">{tc.category}</span>
                </button>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#A1A19A] block mb-1">Minutes</label>
                <input
                  type="number"
                  min={1}
                  max={180}
                  value={customMinutes}
                  onChange={(e) => setCustomMinutes(Number(e.target.value) || 1)}
                  className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-sm font-mono text-white min-h-[42px]"
                />
              </div>
              <div>
                <label className="text-xs text-[#A1A19A] block mb-1">Increment (sec)</label>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={customIncrement}
                  onChange={(e) => setCustomIncrement(Number(e.target.value) || 0)}
                  className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-sm font-mono text-white min-h-[42px]"
                />
              </div>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={() => startNewGame()}
          className="w-full rounded-xl bg-[#2E7D32] hover:bg-[#388E3C] text-white py-3.5 text-sm font-semibold shadow-lg min-h-[50px]"
        >
          Start {playType === 'bot_vs_bot' ? 'Bot Match' : playType === 'local' ? 'Local Game' : `vs ${blackBot.name}`}
        </button>
      </div>
    );
  }

  const topColor: PieceColor = orientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = orientation;

  const renderPlayerBar = (side: PieceColor) => {
    const isTopTurn = turn === side && !isFinished;
    const name = side === 'w' ? whitePlayerLabel : blackPlayerLabel;
    const ms = side === 'w' ? whiteMs : blackMs;
    const captured = side === 'w' ? capturedInfo.capturedByWhite : capturedInfo.capturedByBlack;
    const adv = side === 'w' ? capturedInfo.advantageWhite : -capturedInfo.advantageWhite;
    const isBotTurn =
      botThinking &&
      turn === side &&
      (playType === 'bot_vs_bot' || (playType === 'bot' && side !== userColor));

    return (
      <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#1B1B19] border border-[#2B2B27]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div
            className={`w-3 h-3 rounded-sm shrink-0 ${
              side === 'w' ? 'bg-[#ECECE6]' : 'bg-[#2C2C2A] border border-[#52524C]'
            }`}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-[#F4F4F1] truncate">{name}</span>
              {isBotTurn && (
                <span className="text-[11px] text-[#84CC16] font-medium whitespace-nowrap">
                  Thinking...
                </span>
              )}
            </div>
            <div className="flex items-center gap-1 min-h-[16px]">
              {captured.slice(0, 8).map((pt, idx) => (
                <ChessPieceSvg
                  key={`${pt}_${idx}`}
                  color={side === 'w' ? 'b' : 'w'}
                  type={pt}
                  className="w-3.5 h-3.5"
                />
              ))}
              {adv > 0 && (
                <span className="text-[11px] font-mono text-[#A1A19A] ml-1">+{adv}</span>
              )}
            </div>
          </div>
        </div>

        {activeTimeControl.baseSeconds > 0 && (
          <div
            className={`px-3 py-1.5 rounded-md font-mono text-sm font-bold tabular-nums shrink-0 ${
              isTopTurn
                ? ms < 15000
                  ? 'bg-[#7F1D1D] text-white'
                  : 'bg-[#2E7D32] text-white'
                : 'bg-[#252522] text-[#A1A19A]'
            }`}
          >
            {formatClock(ms, activeTimeControl.isDaily)}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-4 pb-8">
      {/* Compact Top Bar */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            botAbortRef.current?.abort();
            setGameStarted(false);
          }}
          className="flex items-center gap-1.5 text-xs font-medium text-[#A1A19A] hover:text-white min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Setup
        </button>

        <div className="text-xs text-[#A1A19A] font-medium tabular-nums">
          {playType === 'bot'
            ? `vs ${blackBot.name} · ${activeTimeControl.label}`
            : playType === 'bot_vs_bot'
              ? `Bot Match · ${activeTimeControl.label}`
              : `Pass & Play · ${activeTimeControl.label}`}
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          className="p-2 rounded-lg bg-[#1D1D1B] border border-[#2C2C28] text-[#A1A19A] hover:text-white min-h-[40px] min-w-[40px] flex items-center justify-center"
          aria-label="Toggle sound"
        >
          {preferences.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>
      </div>

      {toastMsg && (
        <div className="rounded-lg bg-[#232D22] border border-[#2E7D32] px-3 py-2 text-xs text-[#A3E635]">
          {toastMsg}
        </div>
      )}

      {/* Main Arena Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left/Center: Board + Player Bars */}
        <div className="lg:col-span-7 space-y-2 max-w-[580px] w-full mx-auto">
          {renderPlayerBar(topColor)}

          <Chessboard
            fen={currentChess.fen()}
            orientation={orientation}
            interactive={boardInteractive}
            allowedColor={allowedBoardColor}
            theme={preferences.boardTheme}
            showCoordinates={preferences.showCoordinates}
            highlightLegalMoves={preferences.highlightLegalMoves}
            autoQueen={preferences.autoQueen}
            lastMove={lastMove}
            onMove={(mv) => applyMoveObject(mv)}
            onIllegalMove={() => playChessSound('illegal', preferences.soundEnabled)}
          />

          {renderPlayerBar(bottomColor)}
        </div>

        {/* Right: Result Banner + Move List + Controls */}
        <div className="lg:col-span-5 space-y-3">
          {isFinished && (
            <div
              className={`rounded-xl p-4 border ${
                gameResult.isDraw
                  ? 'bg-[#26241B] border-[#D97706]/50'
                  : 'bg-[#1D261C] border-[#84CC16]/60'
              }`}
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-base font-bold text-[#F4F4F1]">
                    {gameResult.result === '1/2-1/2'
                      ? 'Draw'
                      : gameResult.result === '1-0'
                        ? 'White Wins'
                        : 'Black Wins'}
                  </p>
                  <p className="text-xs text-[#B8BEB4] mt-0.5">{gameResult.termination}</p>
                </div>
                <span className="font-mono text-lg font-bold text-[#84CC16]">{gameResult.result}</span>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-3">
                <button
                  type="button"
                  onClick={() => onAnalyzeGame(buildCurrentGameRecord())}
                  className="rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] text-white py-2.5 text-xs font-semibold min-h-[42px]"
                >
                  Analyze Game
                </button>
                <button
                  type="button"
                  onClick={() => startNewGame()}
                  className="rounded-lg bg-[#272724] hover:bg-[#31312D] border border-[#363631] text-white py-2.5 text-xs font-semibold min-h-[42px]"
                >
                  Rematch
                </button>
              </div>
            </div>
          )}

          {/* Action Controls */}
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3 space-y-2.5">
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                className="flex flex-col items-center justify-center gap-1 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] py-2 text-[11px] text-[#E5E5DF] min-h-[48px]"
                title="Flip board"
              >
                <RotateCw className="w-4 h-4" />
                <span>Flip</span>
              </button>

              <button
                type="button"
                onClick={handleUndo}
                disabled={playType === 'bot_vs_bot' || isFinished || movesSan.length === 0}
                className="flex flex-col items-center justify-center gap-1 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] disabled:opacity-40 py-2 text-[11px] text-[#E5E5DF] min-h-[48px]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Undo</span>
              </button>

              <button
                type="button"
                onClick={handleRedo}
                disabled={redoStack.length === 0 || isFinished}
                className="flex flex-col items-center justify-center gap-1 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] disabled:opacity-40 py-2 text-[11px] text-[#E5E5DF] min-h-[48px]"
              >
                <Play className="w-4 h-4" />
                <span>Redo</span>
              </button>

              <button
                type="button"
                onClick={handleSaveCurrent}
                className="flex flex-col items-center justify-center gap-1 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] py-2 text-[11px] text-[#E5E5DF] min-h-[48px]"
              >
                <Save className="w-4 h-4" />
                <span>Save</span>
              </button>
            </div>

            {!isFinished && (
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setIsPaused((p) => !p)}
                  className="flex items-center justify-center gap-1.5 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] py-2 text-xs text-[#E5E5DF] min-h-[42px]"
                >
                  {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{isPaused ? 'Resume' : 'Pause'}</span>
                </button>

                {playType !== 'bot_vs_bot' && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        preferences.confirmResignDraw ? setConfirmDialog('draw') : executeDrawOffer()
                      }
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] py-2 text-xs text-[#E5E5DF] min-h-[42px]"
                    >
                      <Handshake className="w-3.5 h-3.5" />
                      <span>Draw</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        preferences.confirmResignDraw ? setConfirmDialog('resign') : executeResign()
                      }
                      className="flex items-center justify-center gap-1.5 rounded-lg bg-[#2E1E1E] hover:bg-[#3B2424] py-2 text-xs text-[#FCA5A5] min-h-[42px]"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      <span>Resign</span>
                    </button>
                  </>
                )}

                {playType === 'bot_vs_bot' && (
                  <button
                    type="button"
                    onClick={() => startNewGame('bot_vs_bot')}
                    className="col-span-2 flex items-center justify-center gap-1.5 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] py-2 text-xs text-[#E5E5DF] min-h-[42px]"
                  >
                    Restart Match
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Move List */}
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-[#F4F4F1]">Moves</span>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setViewPly(0)}
                  className="px-2 py-1 rounded bg-[#252522] text-[11px] text-[#A1A19A] hover:text-white min-h-[30px]"
                >
                  |&lt;
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly((p) => Math.max(0, p - 1))}
                  className="px-2 py-1 rounded bg-[#252522] text-[11px] text-[#A1A19A] hover:text-white min-h-[30px]"
                >
                  &lt;
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly((p) => Math.min(movesSan.length, p + 1))}
                  className="px-2 py-1 rounded bg-[#252522] text-[11px] text-[#A1A19A] hover:text-white min-h-[30px]"
                >
                  &gt;
                </button>
                <button
                  type="button"
                  onClick={() => setViewPly(movesSan.length)}
                  className="px-2 py-1 rounded bg-[#252522] text-[11px] text-[#A1A19A] hover:text-white min-h-[30px]"
                >
                  &gt;|
                </button>
              </div>
            </div>

            {movesSan.length === 0 ? (
              <p className="text-xs text-[#7D7D75] py-3 text-center">No moves played yet.</p>
            ) : (
              <div className="max-h-52 overflow-y-auto grid grid-cols-[36px_1fr_1fr] gap-y-1 text-xs font-mono tabular-nums">
                {Array.from({ length: Math.ceil(movesSan.length / 2) }).map((_, rowIdx) => {
                  const wIdx = rowIdx * 2;
                  const bIdx = rowIdx * 2 + 1;
                  return (
                    <React.Fragment key={rowIdx}>
                      <span className="text-[#7D7D75] py-1">{rowIdx + 1}.</span>
                      <button
                        type="button"
                        onClick={() => setViewPly(wIdx + 1)}
                        className={`text-left px-2 py-1 rounded ${
                          viewPly === wIdx + 1
                            ? 'bg-[#2E7D32] text-white font-semibold'
                            : 'text-[#E5E5DF] hover:bg-[#262623]'
                        }`}
                      >
                        {movesSan[wIdx]}
                      </button>
                      {movesSan[bIdx] ? (
                        <button
                          type="button"
                          onClick={() => setViewPly(bIdx + 1)}
                          className={`text-left px-2 py-1 rounded ${
                            viewPly === bIdx + 1
                              ? 'bg-[#2E7D32] text-white font-semibold'
                              : 'text-[#E5E5DF] hover:bg-[#262623]'
                          }`}
                        >
                          {movesSan[bIdx]}
                        </button>
                      ) : (
                        <span />
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal */}
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-xs rounded-xl bg-[#1E1E1C] border border-[#34342F] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-[#F4F4F1]">
              {confirmDialog === 'resign' ? 'Resign Game?' : 'Offer a Draw?'}
            </h3>
            <p className="text-xs text-[#A1A19A] mt-1.5">
              {confirmDialog === 'resign'
                ? 'Resigning ends the game immediately and counts as a loss.'
                : 'Send a draw proposal for this position.'}
            </p>
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                type="button"
                onClick={() => setConfirmDialog(null)}
                className="rounded-lg bg-[#272724] py-2.5 text-xs font-medium text-[#E5E5DF] min-h-[42px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDialog === 'resign' ? executeResign : executeDrawOffer}
                className={`rounded-lg py-2.5 text-xs font-semibold text-white min-h-[42px] ${
                  confirmDialog === 'resign' ? 'bg-[#B91C1C]' : 'bg-[#2E7D32]'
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
