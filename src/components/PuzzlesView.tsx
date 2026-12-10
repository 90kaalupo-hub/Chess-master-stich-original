import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  CheckCircle2,
  Flame,
  Lightbulb,
  Play,
  RotateCcw,
  Timer,
  XCircle,
} from 'lucide-react';
import type { PromotionPiece, PuzzleCategory, PuzzleItem, UserAccount, UserPreferences } from '../chess/types';
import { getDailyPuzzle, PUZZLE_BANK, PUZZLE_CATEGORIES } from '../data/puzzles';
import { playChessSound } from '../audio/soundEffects';
import { Chessboard } from './Chessboard';

interface PuzzlesViewProps {
  account: UserAccount;
  preferences: UserPreferences;
  onPuzzleSolved: (puzzleId: string, puzzleRating: number, isRushBest?: number) => void;
  onPuzzleFailed: () => void;
}

export const PuzzlesView: React.FC<PuzzlesViewProps> = ({
  account,
  preferences,
  onPuzzleSolved,
  onPuzzleFailed,
}) => {
  const [mode, setMode] = useState<'practice' | 'daily' | 'rush'>('practice');
  const [category, setCategory] = useState<'All' | PuzzleCategory>('All');
  const [puzzleIdx, setPuzzleIdx] = useState(0);

  // Puzzle Rush state
  const [rushActive, setRushActive] = useState(false);
  const [rushSecondsLeft, setRushSecondsLeft] = useState(180);
  const [rushScore, setRushScore] = useState(0);
  const [rushErrors, setRushErrors] = useState(0);

  const filteredPool = useMemo(() => {
    if (category === 'All') return PUZZLE_BANK;
    return PUZZLE_BANK.filter((p) => p.category === category);
  }, [category]);

  const currentPuzzle: PuzzleItem = useMemo(() => {
    if (mode === 'daily') return getDailyPuzzle();
    return filteredPool[puzzleIdx % filteredPool.length] || PUZZLE_BANK[0];
  }, [mode, filteredPool, puzzleIdx]);

  const [fen, setFen] = useState(currentPuzzle.fen);
  const [stepIdx, setStepIdx] = useState(0);
  const [status, setStatus] = useState<'solving' | 'solved' | 'failed'>('solving');
  const [showHint, setShowHint] = useState(false);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);

  const resetPuzzle = (pz: PuzzleItem) => {
    setFen(pz.fen);
    setStepIdx(0);
    setStatus('solving');
    setShowHint(false);
    setLastMove(null);
  };

  useEffect(() => {
    resetPuzzle(currentPuzzle);
  }, [currentPuzzle]);

  // Puzzle Rush countdown
  useEffect(() => {
    if (mode !== 'rush' || !rushActive) return;
    const timer = setInterval(() => {
      setRushSecondsLeft((s) => {
        if (s <= 1) {
          setRushActive(false);
          onPuzzleSolved(currentPuzzle.id, currentPuzzle.rating, rushScore);
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [mode, rushActive, rushScore, currentPuzzle, onPuzzleSolved]);

  const turnColor = useMemo(() => {
    try {
      return new Chess(fen).turn();
    } catch {
      return 'w' as const;
    }
  }, [fen]);

  const startRush = () => {
    setRushScore(0);
    setRushErrors(0);
    setRushSecondsLeft(180);
    setRushActive(true);
    setPuzzleIdx(0);
    resetPuzzle(PUZZLE_BANK[0]);
  };

  const handlePlayerMove = (mv: { from: string; to: string; promotion?: PromotionPiece }) => {
    if (status !== 'solving') return;
    if (mode === 'rush' && !rushActive) return;

    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    const expected = currentPuzzle.solutionUci[stepIdx];
    const chess = new Chess(fen);

    // Also allow any immediate checkmate if puzzle ends in mate
    let isMateAlternative = false;
    try {
      const test = new Chess(fen);
      test.move(mv);
      if (test.isCheckmate() && stepIdx === currentPuzzle.solutionUci.length - 1) {
        isMateAlternative = true;
      }
    } catch {
      return;
    }

    if (uci === expected || isMateAlternative) {
      const played = chess.move(mv);
      if (!played) return;
      setLastMove({ from: played.from, to: played.to });
      playChessSound(chess.inCheck() ? 'check' : 'move', preferences.soundEnabled);

      const nextStep = stepIdx + 1;
      if (nextStep >= currentPuzzle.solutionUci.length) {
        setFen(chess.fen());
        setStepIdx(nextStep);
        setStatus('solved');
        playChessSound('checkmate', preferences.soundEnabled);
        if (mode === 'rush') {
          const nextScore = rushScore + 1;
          setRushScore(nextScore);
          onPuzzleSolved(currentPuzzle.id, currentPuzzle.rating, nextScore);
          setTimeout(() => {
            setPuzzleIdx((i) => i + 1);
          }, 500);
        } else {
          onPuzzleSolved(currentPuzzle.id, currentPuzzle.rating);
        }
        return;
      }

      // Opponent forced reply
      const replyUci = currentPuzzle.solutionUci[nextStep];
      setFen(chess.fen());
      setTimeout(() => {
        const afterReply = new Chess(chess.fen());
        const rFrom = replyUci.slice(0, 2);
        const rTo = replyUci.slice(2, 4);
        const rPromo = replyUci.length > 4 ? (replyUci[4] as PromotionPiece) : undefined;
        const rep = afterReply.move({ from: rFrom, to: rTo, promotion: rPromo });
        if (rep) {
          setFen(afterReply.fen());
          setLastMove({ from: rep.from, to: rep.to });
          setStepIdx(nextStep + 1);
        }
      }, 320);
    } else {
      playChessSound('illegal', preferences.soundEnabled);
      if (mode === 'rush') {
        const nextErr = rushErrors + 1;
        setRushErrors(nextErr);
        if (nextErr >= 3) {
          setRushActive(false);
          onPuzzleSolved(currentPuzzle.id, currentPuzzle.rating, rushScore);
        } else {
          setPuzzleIdx((i) => i + 1);
        }
      } else {
        setStatus('failed');
        onPuzzleFailed();
      }
    }
  };

  const hintSquares = useMemo(() => {
    if (!showHint) return [];
    const expected = currentPuzzle.solutionUci[stepIdx];
    if (!expected) return [];
    return [expected.slice(0, 2)];
  }, [showHint, currentPuzzle, stepIdx]);

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-[#F4F4F1]">Tactical Puzzles</h1>
          <p className="text-xs text-[#A1A19A] tabular-nums">
            Puzzle Rating <strong className="text-white">{account.puzzleRating}</strong> · Streak{' '}
            <strong className="text-[#84CC16]">{account.puzzleStreak}</strong> · Rush Best{' '}
            <strong className="text-white">{account.puzzleRushBest}</strong>
          </p>
        </div>

        <div className="flex gap-1 p-1 rounded-lg bg-[#1D1D1B] border border-[#2C2C28]">
          {(
            [
              { id: 'practice', label: 'Practice' },
              { id: 'daily', label: 'Daily' },
              { id: 'rush', label: 'Puzzle Rush' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setMode(m.id);
                setRushActive(false);
              }}
              className={`px-3 py-1.5 rounded-md text-xs font-medium min-h-[36px] ${
                mode === m.id ? 'bg-[#2E7D32] text-white' : 'text-[#A1A19A] hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'practice' && (
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(['All', ...PUZZLE_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => {
                setCategory(cat);
                setPuzzleIdx(0);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[36px] ${
                category === cat
                  ? 'bg-[#2E7D32] text-white'
                  : 'bg-[#1D1D1B] border border-[#2C2C28] text-[#A1A19A] hover:text-white'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {mode === 'rush' && (
        <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs tabular-nums">
            <span className="flex items-center gap-1.5 text-sm font-mono font-bold text-[#F4F4F1]">
              <Timer className="w-4 h-4 text-[#84CC16]" />
              {Math.floor(rushSecondsLeft / 60)}:{(rushSecondsLeft % 60).toString().padStart(2, '0')}
            </span>
            <span className="flex items-center gap-1 text-[#84CC16] font-semibold">
              <Flame className="w-4 h-4" />
              Score: {rushScore}
            </span>
            <span className="text-[#F87171]">Mistakes: {rushErrors}/3</span>
          </div>
          {!rushActive && (
            <button
              type="button"
              onClick={startRush}
              className="flex items-center gap-1.5 rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              {rushSecondsLeft < 180 || rushErrors >= 3 ? 'Play Rush Again' : 'Start 3-Min Rush'}
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 max-w-[560px] w-full mx-auto">
          <Chessboard
            fen={fen}
            orientation={turnColor}
            interactive={status === 'solving' && (mode !== 'rush' || rushActive)}
            allowedColor={turnColor}
            theme={preferences.boardTheme}
            showCoordinates={preferences.showCoordinates}
            highlightLegalMoves={preferences.highlightLegalMoves}
            autoQueen={preferences.autoQueen}
            lastMove={lastMove}
            hintSquares={hintSquares}
            onMove={handlePlayerMove}
          />
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#84CC16]">{currentPuzzle.category}</span>
              <span className="text-xs font-mono text-[#A1A19A] tabular-nums">
                Rating {currentPuzzle.rating}
              </span>
            </div>

            <h2 className="text-base font-semibold text-[#F4F4F1]">{currentPuzzle.title}</h2>
            <p className="text-xs text-[#A1A19A]">
              {turnColor === 'w' ? 'White to move.' : 'Black to move.'} Find the best tactical sequence.
            </p>

            {status === 'solved' && (
              <div className="rounded-lg bg-[#1E2A1D] border border-[#84CC16]/60 p-3 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-[#84CC16] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-[#F4F4F1]">Puzzle Solved!</p>
                  <p className="text-[#B8BEB4] mt-0.5">{currentPuzzle.explanation}</p>
                </div>
              </div>
            )}

            {status === 'failed' && (
              <div className="rounded-lg bg-[#2E1E1E] border border-[#EF4444]/60 p-3 flex items-start gap-2">
                <XCircle className="w-4 h-4 text-[#F87171] shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-[#FCA5A5]">Not the sharpest move</p>
                  <p className="text-[#E5E5DF] mt-0.5">Try again or use a hint to spot the target square.</p>
                </div>
              </div>
            )}

            {showHint && status === 'solving' && (
              <div className="rounded-lg bg-[#24241B] border border-[#FACC15]/40 p-3 text-xs text-[#FDE68A]">
                Hint: {currentPuzzle.hint}
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowHint(true)}
                disabled={status !== 'solving'}
                className="flex items-center justify-center gap-1 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] disabled:opacity-40 py-2.5 text-xs text-[#E5E5DF] min-h-[42px]"
              >
                <Lightbulb className="w-3.5 h-3.5 text-[#FACC15]" />
                Hint
              </button>
              <button
                type="button"
                onClick={() => resetPuzzle(currentPuzzle)}
                className="flex items-center justify-center gap-1 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] py-2.5 text-xs text-[#E5E5DF] min-h-[42px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Retry
              </button>
              <button
                type="button"
                onClick={() => setPuzzleIdx((i) => i + 1)}
                disabled={mode === 'daily'}
                className="rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] disabled:opacity-40 py-2.5 text-xs font-semibold text-white min-h-[42px]"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
