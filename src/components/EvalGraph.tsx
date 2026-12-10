import React from 'react';
import type { MoveAnalysis, PieceColor } from '../chess/types';
import { evalToWhiteCp } from '../chess/engine/classification';

interface EvalGraphProps {
  moves: MoveAnalysis[];
  selectedPly: number;
  perspective?: PieceColor;
  onSelectPly: (ply: number) => void;
}

export const EvalGraph: React.FC<EvalGraphProps> = ({
  moves,
  selectedPly,
  perspective = 'w',
  onSelectPly,
}) => {
  if (moves.length === 0) {
    return (
      <div className="h-24 rounded-lg bg-[#1A1A18] border border-[#2C2C28] flex items-center justify-center text-xs text-[#A1A19A]">
        Run Quick or Deep Analysis to view the evaluation graph.
      </div>
    );
  }

  const width = 400;
  const height = 96;
  const midY = height / 2;

  const points = moves.map((m, i) => {
    const rawCp = evalToWhiteCp(m.evalAfter) * (perspective === 'w' ? 1 : -1);
    const clamped = Math.max(-700, Math.min(700, rawCp));
    const y = midY - (clamped / 700) * (height * 0.44);
    const x = moves.length === 1 ? width / 2 : (i / (moves.length - 1)) * (width - 16) + 8;
    return { x, y, ply: m.ply, classification: m.classification };
  });

  const polyPoints = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `M ${points[0].x.toFixed(1)},${midY} L ${points
    .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' L ')} L ${points[points.length - 1].x.toFixed(1)},${midY} Z`;

  return (
    <div className="rounded-lg bg-[#181816] border border-[#2C2C28] p-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-24 overflow-visible">
        <line x1="0" y1={midY} x2={width} y2={midY} stroke="#363631" strokeWidth="1" strokeDasharray="3 3" />
        <path d={areaPath} fill="rgba(132, 204, 22, 0.16)" />
        <polyline fill="none" stroke="#84CC16" strokeWidth="2" points={polyPoints} />
        {points.map((pt) => {
          const isSelected = pt.ply === selectedPly;
          const isError =
            pt.classification === 'blunder' ||
            pt.classification === 'mistake' ||
            pt.classification === 'miss';
          const isGreat = pt.classification === 'brilliant' || pt.classification === 'great';
          const dotColor = isSelected
            ? '#FFFFFF'
            : isError
              ? '#EF4444'
              : isGreat
                ? '#22D3EE'
                : 'transparent';

          return (
            <g key={pt.ply} className="cursor-pointer" onClick={() => onSelectPly(pt.ply)}>
              <circle cx={pt.x} cy={pt.y} r={10} fill="transparent" />
              {(isSelected || isError || isGreat) && (
                <circle
                  cx={pt.x}
                  cy={pt.y}
                  r={isSelected ? 4.5 : 3}
                  fill={dotColor}
                  stroke="#141413"
                  strokeWidth="1.2"
                />
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
