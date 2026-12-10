/**
 * Documented Elo Rating System
 * ----------------------------
 * - Only human-vs-human rated games adjust the user's official rating.
 * - Bot games and puzzle training NEVER alter the official human rating.
 * - Provisional status applies for the first 20 rated human games (K-factor = 40)
 *   to allow rapid calibration, after which K-factor = 20 is used.
 */

export const PROVISIONAL_GAMES_THRESHOLD = 20;

export function isProvisionalRating(humanGamesPlayed: number): boolean {
  return humanGamesPlayed < PROVISIONAL_GAMES_THRESHOLD;
}

export function getKFactor(humanGamesPlayed: number): number {
  return isProvisionalRating(humanGamesPlayed) ? 40 : 20;
}

export function expectedScore(playerRating: number, opponentRating: number): number {
  return 1 / (1 + Math.pow(10, (opponentRating - playerRating) / 400));
}

export function calculateEloUpdate(params: {
  playerRating: number;
  opponentRating: number;
  actualScore: 1 | 0.5 | 0;
  humanGamesPlayed: number;
}): { newRating: number; delta: number; kFactor: number; isProvisional: boolean } {
  const { playerRating, opponentRating, actualScore, humanGamesPlayed } = params;
  const kFactor = getKFactor(humanGamesPlayed);
  const exp = expectedScore(playerRating, opponentRating);
  const delta = Math.round(kFactor * (actualScore - exp));
  const newRating = Math.max(100, playerRating + delta);

  return {
    newRating,
    delta: newRating - playerRating,
    kFactor,
    isProvisional: isProvisionalRating(humanGamesPlayed + 1),
  };
}
