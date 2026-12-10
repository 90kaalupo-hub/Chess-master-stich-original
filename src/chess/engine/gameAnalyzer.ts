import { Chess } from 'chess.js';
import type { AnalysisMode, EngineEval, GameAnalysis, MoveAnalysis, MoveClassification } from '../types';
import { getMaterialScore, uciToSan } from '../pgn/pgnTools';
import { identifyOpening } from '../openings/openingBook';
import {
  calculateAccuracyEstimate,
  classifyMove,
  playerWinProbability,
} from './classification';
import { ANALYSIS_PRESETS, stockfishService } from './stockfishService';

function emptyCounts(): Record<MoveClassification, number> {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    miss: 0,
  };
}

export interface AnalyzeGameOptions {
  pgn: string;
  initialFen?: string;
  mode: AnalysisMode;
  signal?: AbortSignal;
  onProgress?: (completedPlies: number, totalPlies: number, partial: MoveAnalysis[]) => void;
}

export async function analyzeGame(options: AnalyzeGameOptions): Promise<GameAnalysis> {
  const { pgn, initialFen, mode, signal, onProgress } = options;
  const preset = ANALYSIS_PRESETS[mode];

  const parser = new Chess();
  parser.loadPgn(pgn, { strict: false });
  const headers = parser.getHeaders();
  const history = parser.history({ verbose: true });

  const replay = new Chess(initialFen || headers.FEN || undefined);
  const fens: string[] = [replay.fen()];
  const movesSan: string[] = [];

  for (const m of history) {
    replay.move(m.san);
    fens.push(replay.fen());
    movesSan.push(m.san);
  }

  const opening = !initialFen && !headers.FEN ? identifyOpening(movesSan) : { eco: 'A00', name: 'Custom Position', bookPlyCount: 0 };

  const positionEvals: EngineEval[] = [];
  const totalPositions = fens.length;

  for (let i = 0; i < totalPositions; i++) {
    if (signal?.aborted) {
      throw new DOMException('Analysis cancelled', 'AbortError');
    }
    const fen = fens[i];
    const checkChess = new Chess(fen);
    let ev: EngineEval;

    if (checkChess.isCheckmate()) {
      const winnerSide = checkChess.turn() === 'w' ? -1 : 1;
      ev = { cp: winnerSide * 10000, mate: winnerSide * 0, bestMove: '', pv: [], depth: preset.depth };
    } else if (checkChess.isDraw()) {
      ev = { cp: 0, bestMove: '', pv: [], depth: preset.depth };
    } else {
      ev = await stockfishService.evaluatePosition(fen, {
        depth: preset.depth,
        movetimeMs: preset.movetimeMs,
        signal,
      });
    }
    positionEvals.push(ev);

    if (i > 0 && onProgress) {
      const partialMoves = buildMoveAnalyses(history.slice(0, i), fens, positionEvals, opening.bookPlyCount);
      onProgress(i, history.length, partialMoves);
    }
  }

  const analyzedMoves = buildMoveAnalyses(history, fens, positionEvals, opening.bookPlyCount);

  const whiteWpLosses: number[] = [];
  const blackWpLosses: number[] = [];
  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();
  const criticalMoments: number[] = [];

  for (const ma of analyzedMoves) {
    const loss = Math.max(0, ma.winProbBefore - ma.winProbAfter);
    if (ma.color === 'w') {
      whiteWpLosses.push(loss);
      whiteCounts[ma.classification]++;
    } else {
      blackWpLosses.push(loss);
      blackCounts[ma.classification]++;
    }

    if (
      ma.classification === 'blunder' ||
      ma.classification === 'mistake' ||
      ma.classification === 'miss' ||
      ma.classification === 'brilliant' ||
      ma.classification === 'great'
    ) {
      criticalMoments.push(ma.ply);
    }
  }

  return {
    mode,
    depth: preset.depth,
    analyzedAt: Date.now(),
    openingEco: opening.eco,
    openingName: opening.name,
    whiteAccuracy: calculateAccuracyEstimate(whiteWpLosses),
    blackAccuracy: calculateAccuracyEstimate(blackWpLosses),
    moves: analyzedMoves,
    summary: {
      whiteCounts,
      blackCounts,
      criticalMoments,
    },
  };
}

function buildMoveAnalyses(
  history: ReturnType<Chess['history']>,
  fens: string[],
  positionEvals: EngineEval[],
  bookPlyCount: number
): MoveAnalysis[] {
  const result: MoveAnalysis[] = [];
  let prevWasBlunder = false;

  for (let i = 0; i < history.length; i++) {
    const m = history[i] as {
      color: 'w' | 'b';
      san: string;
      from: string;
      to: string;
      promotion?: string;
    };
    const fenBefore = fens[i];
    const fenAfter = fens[i + 1];
    const evalBefore = positionEvals[i];
    const evalAfter = positionEvals[i + 1];
    if (!evalBefore || !evalAfter) break;

    const uci = `${m.from}${m.to}${m.promotion || ''}`;
    const matBefore = getMaterialScore(fenBefore, m.color) - getMaterialScore(fenBefore, m.color === 'w' ? 'b' : 'w');
    const matAfter = getMaterialScore(fenAfter, m.color) - getMaterialScore(fenAfter, m.color === 'w' ? 'b' : 'w');
    const materialDeltaForMover = matAfter - matBefore;

    const wpBefore = playerWinProbability(evalBefore, m.color);

    const classified = classifyMove({
      color: m.color,
      playedUci: uci,
      evalBefore,
      evalAfter,
      isBookMove: i < bookPlyCount,
      materialDeltaForMover,
      wasPrevMoveOpponentBlunder: prevWasBlunder,
      isPositionAlreadyLostBefore: wpBefore < 0.12,
    });

    const bestMoveUci = evalBefore.bestMove || uci;
    const bestMoveSan = uciToSan(fenBefore, bestMoveUci);

    result.push({
      ply: i + 1,
      moveNumber: Math.floor(i / 2) + 1,
      color: m.color,
      san: m.san,
      uci,
      from: m.from,
      to: m.to,
      fenBefore,
      fenAfter,
      evalBefore,
      evalAfter,
      bestMoveSan,
      bestMoveUci,
      cpLoss: classified.cpLoss,
      winProbBefore: classified.winProbBefore,
      winProbAfter: classified.winProbAfter,
      classification: classified.classification,
      comment: classified.comment,
    });

    prevWasBlunder = classified.classification === 'blunder' || classified.classification === 'mistake';
  }

  return result;
}
