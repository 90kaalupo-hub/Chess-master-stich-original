import { Chess } from 'chess.js';
import type { GameRecord } from '../chess/types';

export interface ChessComArchiveGame {
  url: string;
  pgn?: string;
  time_class: string;
  time_control: string;
  end_time: number;
  white: { username: string; rating: number; result: string };
  black: { username: string; rating: number; result: string };
}

/**
 * Fetches PUBLIC Chess.com games via the official Published Data API.
 * Never requests passwords, never accesses private data, and transparently
 * explains rate/public-archive scope.
 */
export async function fetchChessComPublicGames(
  username: string,
  maxGames = 15
): Promise<{ games: GameRecord[]; error?: string }> {
  const cleaned = username.trim().toLowerCase();
  if (!cleaned || !/^[a-z0-9_-]{2,32}$/i.test(cleaned)) {
    return { games: [], error: 'Enter a valid Chess.com public username.' };
  }

  try {
    const res = await fetch(`/api/chesscom/${encodeURIComponent(cleaned)}?limit=${maxGames}`);
    if (!res.ok) {
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      return {
        games: [],
        error: body.error || `Could not load public games for "${cleaned}" (HTTP ${res.status}).`,
      };
    }

    const data = (await res.json()) as { games: ChessComArchiveGame[] };
    const converted: GameRecord[] = [];

    for (const item of data.games || []) {
      if (!item.pgn) continue;
      try {
        const chess = new Chess();
        chess.loadPgn(item.pgn, { strict: false });
        const headers = chess.getHeaders();
        const rawRes = headers.Result;
        const result: GameRecord['result'] =
          rawRes === '1-0' || rawRes === '0-1' || rawRes === '1/2-1/2' ? rawRes : '*';

        converted.push({
          id: `chesscom_${item.end_time}_${item.white.username}_${item.black.username}`,
          createdAt: item.end_time * 1000,
          updatedAt: item.end_time * 1000,
          mode: 'chesscom',
          whiteName: item.white.username,
          blackName: item.black.username,
          whiteRating: item.white.rating,
          blackRating: item.black.rating,
          userColor: item.white.username.toLowerCase() === cleaned ? 'w' : 'b',
          result,
          termination: headers.Termination || item.white.result,
          timeControl: item.time_control || item.time_class,
          pgn: chess.pgn(),
          finalFen: chess.fen(),
          moveCount: Math.ceil(chess.history().length / 2),
          isFavorite: false,
        });
      } catch {
        // Skip malformed archive entries
      }
    }

    if (converted.length === 0) {
      return {
        games: [],
        error: `No recent public PGN games found for "${cleaned}".`,
      };
    }

    return { games: converted };
  } catch {
    return {
      games: [],
      error: 'Network unavailable. Chess.com public archive import requires an internet connection.',
    };
  }
}
