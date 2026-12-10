import { Chess } from 'chess.js';
import type { PieceColor, PieceType } from '../types';

export interface ParsedPgnGame {
  index: number;
  headers: Record<string, string>;
  pgn: string;
  movesSan: string[];
  movesUci: string[];
  fens: string[]; // Length = moves.length + 1
  initialFen: string;
  finalFen: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
}

export interface PgnParseResult {
  games: ParsedPgnGame[];
  errors: string[];
}

export function splitMultiGamePgn(rawText: string): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const chunks: string[] = [];
  let current: string[] = [];
  let sawMovetext = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('[') && sawMovetext && current.length > 0) {
      chunks.push(current.join('\n').trim());
      current = [line];
      sawMovetext = false;
    } else {
      if (trimmed && !trimmed.startsWith('[')) {
        sawMovetext = true;
      }
      current.push(line);
    }
  }

  if (current.length > 0) {
    chunks.push(current.join('\n').trim());
  }

  return chunks.filter(Boolean);
}

export function parsePgnGames(rawText: string): PgnParseResult {
  const chunks = splitMultiGamePgn(rawText);
  if (chunks.length === 0) {
    return {
      games: [],
      errors: ['PGN input is empty. Paste valid PGN text or upload a .pgn file.'],
    };
  }

  const games: ParsedPgnGame[] = [];
  const errors: string[] = [];

  chunks.forEach((chunk, idx) => {
    const chess = new Chess();
    try {
      chess.loadPgn(chunk, { strict: false });
      const headers = chess.getHeaders();
      const history = chess.history({ verbose: true });

      const replay = new Chess(headers.FEN || undefined);
      const initialFen = replay.fen();
      const fens: string[] = [initialFen];
      const movesSan: string[] = [];
      const movesUci: string[] = [];

      for (const m of history) {
        replay.move(m.san);
        fens.push(replay.fen());
        movesSan.push(m.san);
        movesUci.push(`${m.from}${m.to}${m.promotion || ''}`);
      }

      if (movesSan.length === 0 && !headers.FEN) {
        errors.push(`Game ${idx + 1}: No legal moves found in PGN.`);
        return;
      }

      const rawResult = headers.Result;
      const result: ParsedPgnGame['result'] =
        rawResult === '1-0' || rawResult === '0-1' || rawResult === '1/2-1/2' ? rawResult : '*';

      games.push({
        index: idx + 1,
        headers,
        pgn: chess.pgn(),
        movesSan,
        movesUci,
        fens,
        initialFen,
        finalFen: replay.fen(),
        result,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Invalid PGN syntax';
      errors.push(`Game ${idx + 1}: ${msg}`);
    }
  });

  return { games, errors };
}

export function buildPgnString(
  movesSan: string[],
  headers: Record<string, string>,
  initialFen?: string
): string {
  const chess = new Chess(initialFen || undefined);
  for (const [key, val] of Object.entries(headers)) {
    if (val !== undefined && val !== '') {
      chess.setHeader(key, val);
    }
  }
  for (const san of movesSan) {
    chess.move(san);
  }
  return chess.pgn();
}

export function uciToSan(fen: string, uci: string): string {
  if (!uci || uci.length < 4) return '';
  try {
    const chess = new Chess(fen);
    const from = uci.slice(0, 2);
    const to = uci.slice(2, 4);
    const promotion = uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined;
    const move = chess.move({ from, to, promotion });
    return move ? move.san : uci;
  } catch {
    return uci;
  }
}

const MAT_VAL: Record<PieceType, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 0,
};

export function getMaterialScore(fen: string, color: PieceColor): number {
  const chess = new Chess(fen);
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color) {
        total += MAT_VAL[sq.type];
      }
    }
  }
  return total;
}

export function getCapturedPieces(fen: string): {
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
  advantageWhite: number;
} {
  const startingCounts: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const currentW: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const currentB: Record<PieceType, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  const chess = new Chess(fen);
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue;
      if (sq.color === 'w') currentW[sq.type]++;
      else currentB[sq.type]++;
    }
  }

  const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];

  for (const pt of order) {
    const missingB = Math.max(0, startingCounts[pt] - currentB[pt]);
    for (let i = 0; i < missingB; i++) capturedByWhite.push(pt);
    const missingW = Math.max(0, startingCounts[pt] - currentW[pt]);
    for (let i = 0; i < missingW; i++) capturedByBlack.push(pt);
  }

  const wMat = getMaterialScore(fen, 'w');
  const bMat = getMaterialScore(fen, 'b');

  return {
    capturedByWhite,
    capturedByBlack,
    advantageWhite: Math.round((wMat - bMat) / 100),
  };
}
