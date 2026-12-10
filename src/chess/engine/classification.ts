import type { EngineEval, MoveClassification, PieceColor } from '../types';

export const CLASSIFICATION_THRESHOLDS = {
  bestMaxWpLoss: 0.015,
  excellentMaxWpLoss: 0.035,
  goodMaxWpLoss: 0.075,
  inaccuracyMaxWpLoss: 0.14,
  mistakeMaxWpLoss: 0.24,
  missAdvantageBefore: 0.68,
  missAdvantageLoss: 0.18,
  greatUniquenessGap: 0.12,
} as const;

export const CLASSIFICATION_META: Record<
  MoveClassification,
  { label: string; symbol: string; color: string; bg: string; description: string }
> = {
  brilliant: {
    label: 'Brilliant',
    symbol: '!!',
    color: '#22D3EE',
    bg: 'rgba(34, 211, 238, 0.16)',
    description: 'Sound tactical sacrifice or deep resource maintaining a strong position.',
  },
  great: {
    label: 'Great',
    symbol: '!',
    color: '#60A5FA',
    bg: 'rgba(96, 165, 250, 0.16)',
    description: 'Critical move that navigates a sharp or only-move position.',
  },
  best: {
    label: 'Best',
    symbol: '★',
    color: '#84CC16',
    bg: 'rgba(132, 204, 22, 0.16)',
    description: 'Top engine recommendation.',
  },
  excellent: {
    label: 'Excellent',
    symbol: '✓',
    color: '#4ADE80',
    bg: 'rgba(74, 222, 128, 0.14)',
    description: 'Nearly equal to the best engine move.',
  },
  good: {
    label: 'Good',
    symbol: '•',
    color: '#A3E635',
    bg: 'rgba(163, 230, 53, 0.12)',
    description: 'Solid move keeping the position playable.',
  },
  book: {
    label: 'Book',
    symbol: '📖',
    color: '#D6B98C',
    bg: 'rgba(214, 185, 140, 0.14)',
    description: 'Established opening theory.',
  },
  inaccuracy: {
    label: 'Inaccuracy',
    symbol: '?!',
    color: '#FBBF24',
    bg: 'rgba(251, 191, 36, 0.16)',
    description: 'Slight slip that concedes some advantage.',
  },
  mistake: {
    label: 'Mistake',
    symbol: '?',
    color: '#FB923C',
    bg: 'rgba(251, 146, 60, 0.16)',
    description: 'Significant error that worsens the evaluation.',
  },
  blunder: {
    label: 'Blunder',
    symbol: '??',
    color: '#EF4444',
    bg: 'rgba(239, 68, 68, 0.18)',
    description: 'Severe tactical or positional error.',
  },
  miss: {
    label: 'Miss',
    symbol: '×',
    color: '#F87171',
    bg: 'rgba(248, 113, 113, 0.16)',
    description: 'Missed a decisive tactical opportunity or mate.',
  },
};

export function evalToWhiteCp(ev: EngineEval): number {
  if (typeof ev.mate === 'number') {
    const sign = ev.mate > 0 ? 1 : -1;
    return sign * (10000 - Math.min(99, Math.abs(ev.mate)) * 50);
  }
  return Math.max(-10000, Math.min(10000, ev.cp));
}

export function cpToWinProbability(cpWhite: number): number {
  const clamped = Math.max(-4000, Math.min(4000, cpWhite));
  return 1 / (1 + Math.exp(-0.00368208 * clamped));
}

export function playerWinProbability(ev: EngineEval, color: PieceColor): number {
  const whiteProb = cpToWinProbability(evalToWhiteCp(ev));
  return color === 'w' ? whiteProb : 1 - whiteProb;
}

export interface ClassifyMoveInput {
  color: PieceColor;
  playedUci: string;
  evalBefore: EngineEval;
  evalAfter: EngineEval;
  isBookMove: boolean;
  materialDeltaForMover: number;
  wasPrevMoveOpponentBlunder?: boolean;
  isPositionAlreadyLostBefore?: boolean;
}

export function classifyMove(input: ClassifyMoveInput): {
  classification: MoveClassification;
  cpLoss: number;
  winProbBefore: number;
  winProbAfter: number;
  comment: string;
} {
  const {
    color,
    playedUci,
    evalBefore,
    evalAfter,
    isBookMove,
    materialDeltaForMover,
    wasPrevMoveOpponentBlunder,
    isPositionAlreadyLostBefore,
  } = input;

  const wpBefore = playerWinProbability(evalBefore, color);
  const wpAfter = playerWinProbability(evalAfter, color);
  const wpLoss = Math.max(0, wpBefore - wpAfter);

  const cpBeforePerspective = (color === 'w' ? 1 : -1) * evalToWhiteCp(evalBefore);
  const cpAfterPerspective = (color === 'w' ? 1 : -1) * evalToWhiteCp(evalAfter);
  const cpLoss = Math.max(0, Math.round(cpBeforePerspective - cpAfterPerspective));

  const isBestUci = evalBefore.bestMove && playedUci.toLowerCase() === evalBefore.bestMove.toLowerCase();

  if (isBookMove) {
    return {
      classification: 'book',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Standard opening theory move.',
    };
  }

  if (
    !isBestUci &&
    ((typeof evalBefore.mate === 'number' &&
      ((color === 'w' && evalBefore.mate > 0) || (color === 'b' && evalBefore.mate < 0)) &&
      typeof evalAfter.mate !== 'number') ||
      (wasPrevMoveOpponentBlunder &&
        wpBefore >= CLASSIFICATION_THRESHOLDS.missAdvantageBefore &&
        wpLoss >= CLASSIFICATION_THRESHOLDS.missAdvantageLoss &&
        wpAfter >= 0.45))
  ) {
    return {
      classification: 'miss',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Missed a clear tactical winning continuation.',
    };
  }

  if (
    (isBestUci || wpLoss <= 0.02) &&
    materialDeltaForMover <= -200 &&
    wpAfter >= 0.52 &&
    !isPositionAlreadyLostBefore
  ) {
    return {
      classification: 'brilliant',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Sound sacrifice that maintains or strengthens the initiative.',
    };
  }

  if (isBestUci && wasPrevMoveOpponentBlunder && wpAfter >= 0.62) {
    return {
      classification: 'great',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Precise move capitalizing on the critical moment.',
    };
  }

  if (isBestUci || wpLoss <= CLASSIFICATION_THRESHOLDS.bestMaxWpLoss) {
    return {
      classification: 'best',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Matches the strongest engine continuation.',
    };
  }

  if (wpLoss <= CLASSIFICATION_THRESHOLDS.excellentMaxWpLoss) {
    return {
      classification: 'excellent',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Very strong move with minimal loss.',
    };
  }

  if (wpLoss <= CLASSIFICATION_THRESHOLDS.goodMaxWpLoss) {
    return {
      classification: 'good',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Playable move keeping the position steady.',
    };
  }

  if (wpLoss <= CLASSIFICATION_THRESHOLDS.inaccuracyMaxWpLoss) {
    return {
      classification: 'inaccuracy',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Slight inaccuracy; a sharper continuation was available.',
    };
  }

  if (wpLoss <= CLASSIFICATION_THRESHOLDS.mistakeMaxWpLoss) {
    return {
      classification: 'mistake',
      cpLoss,
      winProbBefore: wpBefore,
      winProbAfter: wpAfter,
      comment: 'Significant mistake that shifts the evaluation.',
    };
  }

  return {
    classification: 'blunder',
    cpLoss,
    winProbBefore: wpBefore,
    winProbAfter: wpAfter,
    comment: 'Major blunder allowing a decisive swing.',
  };
}

export function calculateAccuracyEstimate(wpLosses: number[]): number {
  if (wpLosses.length === 0) return 100;
  const moveAccuracies = wpLosses.map((loss) => {
    const pctLoss = Math.max(0, loss * 100);
    const raw = 103.1668 * Math.exp(-0.04354 * pctLoss) - 3.1669;
    return Math.max(0, Math.min(100, raw));
  });
  const avg = moveAccuracies.reduce((sum, v) => sum + v, 0) / moveAccuracies.length;
  return Math.round(avg * 10) / 10;
}

export function formatEvalDisplay(ev: EngineEval): string {
  if (typeof ev.mate === 'number') {
    return ev.mate > 0 ? `+M${ev.mate}` : `-M${Math.abs(ev.mate)}`;
  }
  const pawns = ev.cp / 100;
  const sign = pawns > 0 ? '+' : '';
  return `${sign}${pawns.toFixed(1)}`;
}
