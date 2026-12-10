import React from 'react';
import type { EngineEval, PieceColor } from '../chess/types';
import { formatEvalDisplay } from '../chess/engine/classification';

interface EvalBarProps {
  evaluation: EngineEval | null;
  orientation?: PieceColor;
  className?: string;
}

export const EvalBar: React.FC<EvalBarProps> = ({ evaluation, orientation = 'w', className = '' }) => {
  const whitePct = React.useMemo(() => {
    if (!evaluation) return 50;
    if (typeof evaluation.mate === 'number') {
      return evaluation.mate > 0 ? 98 : 2;
    }
    // Sigmoid clamp for clean bar height
    const clamped = Math.max(-1000, Math.min(1000, evaluation.cp));
    const sig = 1 / (1 + Math.exp(-0.004 * clamped));
    return Math.round(Math.max(4, Math.min(96, sig * 100)));
  }, [evaluation]);

  const label = evaluation ? formatEvalDisplay(evaluation) : '0.0';
  const topIsBlack = orientation === 'w';
  const blackPct = 100 - whitePct;

  return (
    <div
      className={`relative w-6 sm:w-7 rounded-md overflow-hidden border border-[#2E2E2A] bg-[#222220] flex flex-col justify-between select-none ${className}`}
      aria-label={`Engine evaluation ${label}`}
    >
      {topIsBlack ? (
        <>
          <div
            style={{ height: `${blackPct}%` }}
            className="w-full bg-[#242422] transition-[height] duration-300"
          />
          <div
            style={{ height: `${whitePct}%` }}
            className="w-full bg-[#ECECE6] transition-[height] duration-300"
          />
        </>
      ) : (
        <>
          <div
            style={{ height: `${whitePct}%` }}
            className="w-full bg-[#ECECE6] transition-[height] duration-300"
          />
          <div
            style={{ height: `${blackPct}%` }}
            className="w-full bg-[#242422] transition-[height] duration-300"
          />
        </>
      )}

      <span
        className={`absolute left-0 right-0 text-center text-[9px] font-mono font-bold leading-none py-1 pointer-events-none ${
          whitePct >= 50
            ? topIsBlack
              ? 'bottom-1 text-[#141413]'
              : 'top-1 text-[#141413]'
            : topIsBlack
              ? 'top-1 text-[#ECECE6]'
              : 'bottom-1 text-[#ECECE6]'
        }`}
      >
        {label}
      </span>
    </div>
  );
};
