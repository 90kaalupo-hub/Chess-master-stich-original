import React, { useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { BoardThemeId, MoveClassification, PieceColor, PromotionPiece } from '../chess/types';
import { CLASSIFICATION_META } from '../chess/engine/classification';
import { ChessPieceSvg } from './ChessPieceSvg';

export const BOARD_THEMES: Record<
  BoardThemeId,
  { name: string; light: string; dark: string; lastMoveLight: string; lastMoveDark: string }
> = {
  forest: {
    name: 'Tournament Forest',
    light: '#EEEED2',
    dark: '#4D7C43',
    lastMoveLight: '#D5E578',
    lastMoveDark: '#86B349',
  },
  walnut: {
    name: 'Classic Walnut',
    light: '#F0D9B5',
    dark: '#8C6239',
    lastMoveLight: '#DFCE72',
    lastMoveDark: '#B3943A',
  },
  slate: {
    name: 'Matte Slate',
    light: '#D7DCE0',
    dark: '#52606D',
    lastMoveLight: '#C5D882',
    lastMoveDark: '#7C9B50',
  },
  olive: {
    name: 'Olive Charcoal',
    light: '#E6E4D1',
    dark: '#5E6D4E',
    lastMoveLight: '#CFD97B',
    lastMoveDark: '#8AA14D',
  },
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

export interface ChessboardProps {
  fen: string;
  orientation?: PieceColor;
  interactive?: boolean;
  allowedColor?: PieceColor | 'both';
  theme?: BoardThemeId;
  showCoordinates?: boolean;
  highlightLegalMoves?: boolean;
  autoQueen?: boolean;
  lastMove?: { from: string; to: string } | null;
  bestMoveArrow?: { from: string; to: string } | null;
  moveBadge?: { square: string; classification: MoveClassification } | null;
  hintSquares?: string[];
  onMove: (move: { from: string; to: string; promotion?: PromotionPiece }) => void;
  onIllegalMove?: () => void;
}

function squareToCoords(sq: string, orientation: PieceColor): { x: number; y: number } {
  const fIdx = FILES.indexOf(sq[0]);
  const rIdx = RANKS.indexOf(sq[1]);
  const col = orientation === 'w' ? fIdx : 7 - fIdx;
  const row = orientation === 'w' ? rIdx : 7 - rIdx;
  return { x: col * 100 + 50, y: row * 100 + 50 };
}

export const Chessboard: React.FC<ChessboardProps> = ({
  fen,
  orientation = 'w',
  interactive = true,
  allowedColor = 'both',
  theme = 'forest',
  showCoordinates = true,
  highlightLegalMoves = true,
  autoQueen = false,
  lastMove = null,
  bestMoveArrow = null,
  moveBadge = null,
  hintSquares = [],
  onMove,
  onIllegalMove,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);

  const [dragState, setDragState] = useState<{
    from: string;
    color: PieceColor;
    type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
    clientX: number;
    clientY: number;
  } | null>(null);

  const boardRef = useRef<HTMLDivElement | null>(null);

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const boardMatrix = chess.board();
  const turn = chess.turn();
  const inCheck = chess.inCheck();

  const checkedKingSquare = useMemo(() => {
    if (!inCheck) return null;
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = boardMatrix[r][f];
        if (piece && piece.type === 'k' && piece.color === turn) {
          return `${FILES[f]}${RANKS[r]}`;
        }
      }
    }
    return null;
  }, [boardMatrix, inCheck, turn]);

  const legalDestinations = useMemo(() => {
    if (!selectedSquare) return new Map<string, { isCapture: boolean; isPromotion: boolean }>();
    const moves = chess.moves({ square: selectedSquare as Square, verbose: true });
    const map = new Map<string, { isCapture: boolean; isPromotion: boolean }>();
    for (const m of moves) {
      map.set(m.to, {
        isCapture: Boolean(m.captured) || m.flags.includes('e'),
        isPromotion: Boolean(m.promotion),
      });
    }
    return map;
  }, [chess, selectedSquare]);

  const colors = BOARD_THEMES[theme] || BOARD_THEMES.forest;

  const canControlPiece = (pieceColor: PieceColor): boolean => {
    if (!interactive) return false;
    if (pieceColor !== turn) return false;
    if (allowedColor === 'both') return true;
    return pieceColor === allowedColor;
  };

  const attemptMove = (from: string, to: string) => {
    if (from === to) return;
    const moves = chess.moves({ square: from as Square, verbose: true });
    const matching = moves.filter((m) => m.to === to);

    if (matching.length === 0) {
      onIllegalMove?.();
      return;
    }

    const isPromo = matching.some((m) => Boolean(m.promotion));
    if (isPromo) {
      if (autoQueen) {
        setSelectedSquare(null);
        onMove({ from, to, promotion: 'q' });
      } else {
        setPendingPromotion({ from, to, color: turn });
      }
      return;
    }

    setSelectedSquare(null);
    onMove({ from, to });
  };

  const handleSquareClick = (sq: string) => {
    if (!interactive || pendingPromotion) return;

    const piece = chess.get(sq as Square);

    if (selectedSquare) {
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      if (legalDestinations.has(sq)) {
        attemptMove(selectedSquare, sq);
        return;
      }
      if (piece && canControlPiece(piece.color)) {
        setSelectedSquare(sq);
        return;
      }
      setSelectedSquare(null);
      if (piece) {
        onIllegalMove?.();
      }
      return;
    }

    if (piece && canControlPiece(piece.color)) {
      setSelectedSquare(sq);
    }
  };

  const getSquareFromPoint = (clientX: number, clientY: number): string | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) {
      return null;
    }
    const col = Math.floor(((clientX - rect.left) / rect.width) * 8);
    const row = Math.floor(((clientY - rect.top) / rect.height) * 8);
    if (col < 0 || col > 7 || row < 0 || row > 7) return null;
    const file = orientation === 'w' ? FILES[col] : FILES[7 - col];
    const rank = orientation === 'w' ? RANKS[row] : RANKS[7 - row];
    return `${file}${rank}`;
  };

  const handlePointerDownPiece = (
    e: React.PointerEvent,
    sq: string,
    piece: { color: PieceColor; type: 'p' | 'n' | 'b' | 'r' | 'q' | 'k' }
  ) => {
    if (!canControlPiece(piece.color) || pendingPromotion) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    e.currentTarget.setPointerCapture(e.pointerId);
    setSelectedSquare(sq);
    setDragState({
      from: sq,
      color: piece.color,
      type: piece.type,
      clientX: e.clientX,
      clientY: e.clientY,
    });
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragState) return;
    setDragState((prev) => (prev ? { ...prev, clientX: e.clientX, clientY: e.clientY } : null));
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragState) return;
    const targetSq = getSquareFromPoint(e.clientX, e.clientY);
    const fromSq = dragState.from;
    setDragState(null);
    if (targetSq && targetSq !== fromSq) {
      attemptMove(fromSq, targetSq);
    }
  };

  const displayRows = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const displayCols = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  const arrowCoords = useMemo(() => {
    if (!bestMoveArrow) return null;
    const from = squareToCoords(bestMoveArrow.from, orientation);
    const to = squareToCoords(bestMoveArrow.to, orientation);
    return { from, to };
  }, [bestMoveArrow, orientation]);

  return (
    <div className="relative w-full aspect-square select-none rounded-lg overflow-hidden border border-[#2D2D29] shadow-lg bg-[#1C1C1A]">
      <div
        ref={boardRef}
        className="grid grid-cols-8 grid-rows-8 w-full h-full"
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={() => setDragState(null)}
        role="grid"
        aria-label="Chessboard"
      >
        {displayRows.map((rIdx, visualRow) =>
          displayCols.map((fIdx, visualCol) => {
            const sq = `${FILES[fIdx]}${RANKS[rIdx]}`;
            const isLight = (rIdx + fIdx) % 2 === 0;
            const piece = boardMatrix[rIdx][fIdx];
            const isSelected = selectedSquare === sq;
            const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
            const isHint = hintSquares.includes(sq);
            const isCheckedKing = checkedKingSquare === sq;
            const legalInfo = highlightLegalMoves ? legalDestinations.get(sq) : undefined;

            let bgColor = isLight ? colors.light : colors.dark;
            if (isLastMove) {
              bgColor = isLight ? colors.lastMoveLight : colors.lastMoveDark;
            }
            if (isSelected) {
              bgColor = '#93C44F';
            }

            const isDraggedOrigin = dragState?.from === sq;
            const showRankLabel = showCoordinates && visualCol === 0;
            const showFileLabel = showCoordinates && visualRow === 7;
            const labelColor = isLight ? colors.dark : colors.light;

            const hasBadge = moveBadge && moveBadge.square === sq;
            const badgeMeta = hasBadge ? CLASSIFICATION_META[moveBadge.classification] : null;

            return (
              <div
                key={sq}
                data-square={sq}
                onClick={() => handleSquareClick(sq)}
                style={{ backgroundColor: bgColor }}
                className="relative w-full h-full flex items-center justify-center cursor-pointer"
                role="gridcell"
                aria-label={`${sq}${piece ? ` ${piece.color === 'w' ? 'white' : 'black'} ${piece.type}` : ''}`}
              >
                {isCheckedKing && (
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(239,68,68,0.88) 0%, rgba(220,38,38,0.45) 55%, rgba(220,38,38,0) 78%)',
                    }}
                  />
                )}

                {isHint && (
                  <div className="absolute inset-1 rounded-sm border-2 border-[#84CC16] bg-[#84CC16]/20 pointer-events-none" />
                )}

                {showRankLabel && (
                  <span
                    style={{ color: labelColor }}
                    className="absolute top-0.5 left-1 text-[10px] font-semibold leading-none pointer-events-none font-mono"
                  >
                    {RANKS[rIdx]}
                  </span>
                )}

                {showFileLabel && (
                  <span
                    style={{ color: labelColor }}
                    className="absolute bottom-0.5 right-1 text-[10px] font-semibold leading-none pointer-events-none font-mono"
                  >
                    {FILES[fIdx]}
                  </span>
                )}

                {piece && !isDraggedOrigin && (
                  <div
                    onPointerDown={(e) => handlePointerDownPiece(e, sq, piece)}
                    className={`w-[88%] h-[88%] z-10 transition-transform duration-100 ${
                      canControlPiece(piece.color) ? 'touch-none cursor-grab active:cursor-grabbing' : ''
                    }`}
                  >
                    <ChessPieceSvg color={piece.color} type={piece.type} />
                  </div>
                )}

                {legalInfo && !legalInfo.isCapture && (
                  <div className="absolute w-[30%] h-[30%] rounded-full bg-black/25 pointer-events-none z-20" />
                )}

                {legalInfo && legalInfo.isCapture && (
                  <div className="absolute inset-[6%] rounded-full border-[4px] sm:border-[5px] border-black/25 pointer-events-none z-20" />
                )}

                {badgeMeta && (
                  <div
                    style={{ backgroundColor: badgeMeta.color }}
                    className="absolute -top-0.5 -right-0.5 z-30 min-w-[18px] h-[18px] px-1 rounded-full flex items-center justify-center text-[10px] font-bold text-[#141413] shadow border border-[#141413] pointer-events-none"
                    title={badgeMeta.label}
                  >
                    {badgeMeta.symbol}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Best Move Arrow Overlay */}
      {arrowCoords && (
        <svg
          viewBox="0 0 800 800"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
          aria-hidden="true"
        >
          <defs>
            <marker id="cm-arrow-head" markerWidth="4" markerHeight="4" refX="2.2" refY="2" orient="auto">
              <polygon points="0 0, 4 2, 0 4" fill="rgba(132, 204, 22, 0.86)" />
            </marker>
          </defs>
          <line
            x1={arrowCoords.from.x}
            y1={arrowCoords.from.y}
            x2={arrowCoords.to.x}
            y2={arrowCoords.to.y}
            stroke="rgba(132, 204, 22, 0.86)"
            strokeWidth="18"
            strokeLinecap="round"
            markerEnd="url(#cm-arrow-head)"
          />
        </svg>
      )}

      {/* Floating dragged piece */}
      {dragState && (
        <div
          style={{
            left: dragState.clientX,
            top: dragState.clientY,
            transform: 'translate(-50%, -55%) scale(1.15)',
          }}
          className="fixed w-14 h-14 sm:w-16 sm:h-16 pointer-events-none z-50 drop-shadow-xl"
        >
          <ChessPieceSvg color={dragState.color} type={dragState.type} />
        </div>
      )}

      {/* 4-Piece Promotion Picker */}
      {pendingPromotion && (
        <div className="absolute inset-0 z-40 bg-black/70 backdrop-blur-[2px] flex items-center justify-center p-4">
          <div className="bg-[#1E1E1C] border border-[#34342F] rounded-xl p-4 shadow-2xl max-w-xs w-full">
            <p className="text-sm font-semibold text-[#F4F4F1] text-center mb-3">Choose promotion piece</p>
            <div className="grid grid-cols-4 gap-2">
              {(['q', 'r', 'b', 'n'] as PromotionPiece[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    const { from, to } = pendingPromotion;
                    setPendingPromotion(null);
                    setSelectedSquare(null);
                    onMove({ from, to, promotion: promo });
                  }}
                  className="aspect-square rounded-lg bg-[#282824] hover:bg-[#2E7D32]/30 border border-[#3A3A34] hover:border-[#84CC16] p-2 flex flex-col items-center justify-center transition-colors min-h-[48px]"
                  aria-label={`Promote to ${promo === 'q' ? 'Queen' : promo === 'r' ? 'Rook' : promo === 'b' ? 'Bishop' : 'Knight'}`}
                >
                  <ChessPieceSvg color={pendingPromotion.color} type={promo} className="w-10 h-10" />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-3 w-full py-2 text-xs font-medium text-[#A1A19A] hover:text-white rounded-lg bg-[#252522] min-h-[40px]"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
