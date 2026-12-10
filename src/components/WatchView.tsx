import React, { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { Activity, ChevronLeft, ChevronRight, Eye, RotateCw } from 'lucide-react';
import type { EngineEval, PieceColor, UserPreferences, WatchGame } from '../chess/types';
import { WATCH_GAMES } from '../data/watchGames';
import { stockfishService } from '../chess/engine/stockfishService';
import { formatEvalDisplay } from '../chess/engine/classification';
import { Chessboard } from './Chessboard';
import { EvalBar } from './EvalBar';

interface WatchViewProps {
  preferences: UserPreferences;
  onAnalyzeInWorkbench: (pgn: string) => void;
}

export const WatchView: React.FC<WatchViewProps> = ({
  preferences,
  onAnalyzeInWorkbench,
}) => {
  const [selectedGame, setSelectedGame] = useState<WatchGame>(WATCH_GAMES[0]);
  const [ply, setPly] = useState<number>(0);
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [liveEval, setLiveEval] = useState<EngineEval | null>(null);

  const parsed = useMemo(() => {
    const c = new Chess();
    c.loadPgn(selectedGame.pgn, { strict: false });
    const history = c.history({ verbose: true });
    const replay = new Chess();
    const fens = [replay.fen()];
    for (const m of history) {
      replay.move(m.san);
      fens.push(replay.fen());
    }
    return { history, fens };
  }, [selectedGame]);

  const currentFen = parsed.fens[Math.min(ply, parsed.fens.length - 1)];
  const lastMove = useMemo(() => {
    if (ply === 0) return null;
    const m = parsed.history[ply - 1];
    return m ? { from: m.from, to: m.to } : null;
  }, [parsed, ply]);

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(() => {
      stockfishService
        .evaluatePosition(currentFen, { depth: 8, movetimeMs: 160 })
        .then((ev) => {
          if (!cancelled) setLiveEval(ev);
        })
        .catch(() => undefined);
    }, 100);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [currentFen]);

  const annotation = selectedGame.annotations[ply];

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-[#F4F4F1]">Watch Classic Master Games</h1>
          <p className="text-xs text-[#A1A19A]">
            Public-domain annotated games with live local Stockfish evaluation
          </p>
        </div>

        <button
          type="button"
          onClick={() => onAnalyzeInWorkbench(selectedGame.pgn)}
          className="flex items-center gap-1.5 rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] px-3.5 py-2 text-xs font-semibold text-white min-h-[40px]"
        >
          <Activity className="w-3.5 h-3.5" />
          Open Full Review
        </button>
      </div>

      {/* Featured Games Selector */}
      <div className="flex gap-2.5 overflow-x-auto pb-1">
        {WATCH_GAMES.map((g) => (
          <button
            key={g.id}
            type="button"
            onClick={() => {
              setSelectedGame(g);
              setPly(0);
            }}
            className={`shrink-0 text-left rounded-xl p-3 border min-w-[200px] transition-colors ${
              selectedGame.id === g.id
                ? 'bg-[#232D22] border-[#84CC16]'
                : 'bg-[#1D1D1B] border-[#2C2C28] hover:border-[#3A3A34]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F4F4F1] flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#84CC16]" />
                {g.title}
              </span>
              <span className="text-[11px] font-mono text-[#A1A19A]">{g.year}</span>
            </div>
            <p className="text-[11px] text-[#A1A19A] mt-1 truncate">
              {g.white} vs {g.black}
            </p>
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        <div className="lg:col-span-7 space-y-2 max-w-[580px] w-full mx-auto">
          <div className="flex items-stretch gap-2">
            <EvalBar evaluation={liveEval} orientation={orientation} />
            <div className="flex-1 min-w-0">
              <Chessboard
                fen={currentFen}
                orientation={orientation}
                interactive={false}
                theme={preferences.boardTheme}
                showCoordinates={preferences.showCoordinates}
                lastMove={lastMove}
                onMove={() => undefined}
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-2">
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setPly(0)}
                className="px-3 py-2 rounded-lg bg-[#252522] text-xs font-mono text-white min-h-[40px]"
              >
                |&lt;
              </button>
              <button
                type="button"
                onClick={() => setPly((p) => Math.max(0, p - 1))}
                className="px-3 py-2 rounded-lg bg-[#252522] text-white min-h-[40px]"
                aria-label="Previous move"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPly((p) => Math.min(parsed.history.length, p + 1))}
                className="px-3 py-2 rounded-lg bg-[#252522] text-white min-h-[40px]"
                aria-label="Next move"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setPly(parsed.history.length)}
                className="px-3 py-2 rounded-lg bg-[#252522] text-xs font-mono text-white min-h-[40px]"
              >
                &gt;|
              </button>
            </div>

            <button
              type="button"
              onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
              className="flex items-center gap-1 rounded-lg bg-[#252522] px-3 py-2 text-xs text-[#E5E5DF] min-h-[40px]"
            >
              <RotateCw className="w-3.5 h-3.5" />
              Flip
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-3">
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#F4F4F1]">{selectedGame.title}</h2>
              <span className="text-xs font-mono text-[#84CC16]">
                {liveEval ? formatEvalDisplay(liveEval) : '0.0'}
              </span>
            </div>
            <p className="text-xs text-[#A1A19A]">
              {selectedGame.white} vs {selectedGame.black} · {selectedGame.event} ({selectedGame.year})
            </p>
            <p className="text-xs text-[#84CC16]">
              {selectedGame.eco} · {selectedGame.opening} · Result {selectedGame.result}
            </p>

            {annotation ? (
              <div className="mt-2 rounded-lg bg-[#232D22] border border-[#2E7D32]/60 p-3 text-xs text-[#E5E5DF] leading-relaxed">
                {annotation}
              </div>
            ) : (
              <p className="text-xs text-[#7D7D75] pt-1">
                Step through the moves or jump to a key moment below.
              </p>
            )}

            <div className="pt-2 border-t border-[#2B2B27]">
              <span className="text-[11px] text-[#A1A19A] block mb-1.5">Key Moments</span>
              <div className="flex flex-wrap gap-1.5">
                {selectedGame.keyMoments.map((km) => {
                  const m = parsed.history[km - 1];
                  if (!m) return null;
                  const num = Math.floor((km - 1) / 2) + 1;
                  return (
                    <button
                      key={km}
                      type="button"
                      onClick={() => setPly(km)}
                      className={`px-2.5 py-1 rounded text-[11px] font-mono ${
                        ply === km
                          ? 'bg-[#2E7D32] text-white font-semibold'
                          : 'bg-[#252522] text-[#E5E5DF] hover:bg-[#30302C]'
                      }`}
                    >
                      {num}
                      {m.color === 'w' ? '.' : '...'} {m.san}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3">
            <div className="max-h-56 overflow-y-auto grid grid-cols-[36px_1fr_1fr] gap-y-1 text-xs font-mono tabular-nums">
              {Array.from({ length: Math.ceil(parsed.history.length / 2) }).map((_, rowIdx) => {
                const wIdx = rowIdx * 2;
                const bIdx = rowIdx * 2 + 1;
                return (
                  <React.Fragment key={rowIdx}>
                    <span className="text-[#7D7D75] py-1">{rowIdx + 1}.</span>
                    <button
                      type="button"
                      onClick={() => setPly(wIdx + 1)}
                      className={`text-left px-2 py-1 rounded ${
                        ply === wIdx + 1
                          ? 'bg-[#2E7D32] text-white font-semibold'
                          : 'text-[#E5E5DF] hover:bg-[#262623]'
                      }`}
                    >
                      {parsed.history[wIdx].san}
                    </button>
                    {parsed.history[bIdx] ? (
                      <button
                        type="button"
                        onClick={() => setPly(bIdx + 1)}
                        className={`text-left px-2 py-1 rounded ${
                          ply === bIdx + 1
                            ? 'bg-[#2E7D32] text-white font-semibold'
                            : 'text-[#E5E5DF] hover:bg-[#262623]'
                        }`}
                      >
                        {parsed.history[bIdx].san}
                      </button>
                    ) : (
                      <span />
                    )}
                  </React.Fragment>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
