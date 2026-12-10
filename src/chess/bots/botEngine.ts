import { Chess } from 'chess.js';
import type { BotProfile } from '../types';
import { stockfishService, type MultiPvCandidate } from '../engine/stockfishService';

/**
 * Selects a legal move for the given bot calibrated by:
 * - Search depth & Stockfish Skill Level
 * - MultiPV candidate sampling
 * - Blunder & inaccuracy probabilities (so low-rated bots genuinely play like beginners)
 * - Personality bias (aggressive checks/captures, defensive solid moves, opening lines)
 */
export async function chooseBotMove(
  fen: string,
  bot: BotProfile,
  options?: {
    thinkSpeed?: 'fast' | 'normal' | 'deliberate';
    signal?: AbortSignal;
    rng?: () => number;
  }
): Promise<{ uci: string; san: string }> {
  const rng = options?.rng || Math.random;
  const chess = new Chess(fen);
  const legalMoves = chess.moves({ verbose: true });

  if (legalMoves.length === 0) {
    throw new Error('No legal moves available for bot');
  }

  // Simulate natural thinking delay without blocking UI thread
  const speedMultiplier =
    options?.thinkSpeed === 'fast' ? 0.45 : options?.thinkSpeed === 'deliberate' ? 1.5 : 1.0;
  const delayMs = Math.max(120, Math.round(bot.thinkTimeMs * speedMultiplier));

  const waitDelay = new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, delayMs);
    options?.signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(t);
        reject(new DOMException('Bot move cancelled', 'AbortError'));
      },
      { once: true }
    );
  });

  // For the lowest-level bots, occasionally pick a human-like imperfect move directly
  // from legal moves (avoiding 1000-rated Stockfish consistency at 250 Elo)
  const roll = rng();
  if (bot.personality === 'random_beginner' && roll < bot.blunderRate) {
    await waitDelay;
    // Prefer pawn pushes or random developing moves, sometimes hanging pieces
    const idx = Math.floor(rng() * legalMoves.length);
    const chosen = legalMoves[idx];
    return {
      uci: `${chosen.from}${chosen.to}${chosen.promotion || ''}`,
      san: chosen.san,
    };
  }

  // Check if opening move preference matches in early game (first 4 plies)
  if (chess.moveNumber() <= 2 && bot.openingLines.length > 0 && rng() < 0.65) {
    const matchingOpening = legalMoves.filter((m) =>
      bot.openingLines.includes(`${m.from}${m.to}${m.promotion || ''}`)
    );
    if (matchingOpening.length > 0) {
      await waitDelay;
      const pick = matchingOpening[Math.floor(rng() * matchingOpening.length)];
      return {
        uci: `${pick.from}${pick.to}${pick.promotion || ''}`,
        san: pick.san,
      };
    }
  }

  const [candidates] = await Promise.all([
    stockfishService.searchMultiPv(fen, {
      depth: bot.searchDepth,
      movetimeMs: Math.min(900, Math.max(120, bot.searchDepth * 75)),
      skillLevel: bot.skillLevel,
      multiPv: bot.multiPv,
      signal: options?.signal,
    }),
    waitDelay,
  ]);

  const selectedUci = pickCandidateByBotProfile(chess, candidates, bot, rng);
  const matched =
    legalMoves.find((m) => `${m.from}${m.to}${m.promotion || ''}` === selectedUci) || legalMoves[0];

  return {
    uci: `${matched.from}${matched.to}${matched.promotion || ''}`,
    san: matched.san,
  };
}

function pickCandidateByBotProfile(
  chess: Chess,
  candidates: MultiPvCandidate[],
  bot: BotProfile,
  rng: () => number
): string {
  const legal = chess.moves({ verbose: true });
  const legalUcis = new Set(legal.map((m) => `${m.from}${m.to}${m.promotion || ''}`));
  const validCandidates = candidates.filter((c) => legalUcis.has(c.uci));

  if (validCandidates.length === 0) {
    const fallback = legal[0];
    return `${fallback.from}${fallback.to}${fallback.promotion || ''}`;
  }

  if (validCandidates.length === 1) {
    return validCandidates[0].uci;
  }

  const roll = rng();
  // Blunder: pick the weakest candidate or a random legal move
  if (roll < bot.blunderRate) {
    if (validCandidates.length >= 3) {
      return validCandidates[validCandidates.length - 1].uci;
    }
    const randomLegal = legal[Math.floor(rng() * legal.length)];
    return `${randomLegal.from}${randomLegal.to}${randomLegal.promotion || ''}`;
  }

  // Inaccuracy: pick 2nd or 3rd candidate
  if (roll < bot.blunderRate + bot.inaccuracyRate && validCandidates.length >= 2) {
    const idx = Math.min(validCandidates.length - 1, 1 + Math.floor(rng() * (validCandidates.length - 1)));
    return validCandidates[idx].uci;
  }

  // Personality nudges among top 2 candidates if evaluation gap is small (<= 55 cp)
  if (validCandidates.length >= 2) {
    const top = validCandidates[0];
    const second = validCandidates[1];
    const gap = Math.abs(top.cp - second.cp);

    if (gap <= 55 && (bot.personality === 'aggressive' || bot.personality === 'tactical')) {
      const secondVerbose = legal.find((m) => `${m.from}${m.to}${m.promotion || ''}` === second.uci);
      if (secondVerbose && (secondVerbose.captured || secondVerbose.san.includes('+'))) {
        return second.uci;
      }
    }
    if (gap <= 45 && bot.personality === 'defensive') {
      const secondVerbose = legal.find((m) => `${m.from}${m.to}${m.promotion || ''}` === second.uci);
      if (secondVerbose && (secondVerbose.san === 'O-O' || !secondVerbose.captured)) {
        return second.uci;
      }
    }
  }

  return validCandidates[0].uci;
}
