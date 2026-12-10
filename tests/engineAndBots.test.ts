import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { classifyMove, calculateAccuracyEstimate } from '../src/chess/engine/classification';
import { ANALYSIS_PRESETS, evaluatePositionFallback, stockfishService } from '../src/chess/engine/stockfishService';
import { BOT_ROSTER } from '../src/chess/bots/botRoster';
import { chooseBotMove } from '../src/chess/bots/botEngine';

describe('Engine & Move Classification', () => {
  it('Quick and Deep analysis presets use genuinely different depth and movetime', () => {
    expect(ANALYSIS_PRESETS.deep.depth).toBeGreaterThan(ANALYSIS_PRESETS.quick.depth);
    expect(ANALYSIS_PRESETS.deep.movetimeMs).toBeGreaterThan(ANALYSIS_PRESETS.quick.movetimeMs);
  });

  it('initializes engine cleanly and supports AbortSignal cancellation', async () => {
    const ready = await stockfishService.init();
    expect(ready).toBe(true);

    const controller = new AbortController();
    controller.abort();
    await expect(
      stockfishService.evaluatePosition(new Chess().fen(), {
        depth: 4,
        signal: controller.signal,
      })
    ).rejects.toThrow();
  });

  it('evaluates mate and material accurately in fallback mode', () => {
    const ev = evaluatePositionFallback('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    expect(ev.bestMove).toBe('d1d8');
  });

  it('classifies book, blunder, and avoids false brilliant on unsound sacrifices', () => {
    const book = classifyMove({
      color: 'w',
      playedUci: 'e2e4',
      evalBefore: { cp: 20, bestMove: 'e2e4', pv: ['e2e4'], depth: 10 },
      evalAfter: { cp: 20, bestMove: 'e7e5', pv: ['e7e5'], depth: 10 },
      isBookMove: true,
      materialDeltaForMover: 0,
    });
    expect(book.classification).toBe('book');

    // Unsound sacrifice dropping 500 cp must NEVER be classified brilliant
    const badSac = classifyMove({
      color: 'w',
      playedUci: 'd1h5',
      evalBefore: { cp: 40, bestMove: 'g1f3', pv: ['g1f3'], depth: 10 },
      evalAfter: { cp: -550, bestMove: 'g7g6', pv: ['g7g6'], depth: 10 },
      isBookMove: false,
      materialDeltaForMover: -900,
    });
    expect(badSac.classification).toBe('blunder');

    // Sound sacrifice maintaining top engine choice & winning chances
    const soundSac = classifyMove({
      color: 'w',
      playedUci: 'b3g8',
      evalBefore: { cp: 650, bestMove: 'b3g8', pv: ['b3g8'], depth: 12 },
      evalAfter: { cp: 650, bestMove: 'f8g8', pv: ['f8g8'], depth: 12 },
      isBookMove: false,
      materialDeltaForMover: -900,
      isPositionAlreadyLostBefore: false,
    });
    expect(soundSac.classification).toBe('brilliant');

    expect(calculateAccuracyEstimate([0, 0, 0])).toBe(100);
  });
});

describe('Calibrated Bot Roster', () => {
  it('provides 12 bots with gradual difficulty progression', () => {
    expect(BOT_ROSTER.length).toBe(12);
    expect(BOT_ROSTER[0].ratingEstimate).toBeLessThan(350);
    expect(BOT_ROSTER[0].blunderRate).toBeGreaterThan(BOT_ROSTER[11].blunderRate);
    expect(BOT_ROSTER[11].searchDepth).toBeGreaterThan(BOT_ROSTER[0].searchDepth);
  });

  it('produces legal moves for beginner and master bots', async () => {
    const startFen = new Chess().fen();
    const rookieMove = await chooseBotMove(startFen, BOT_ROSTER[0], {
      thinkSpeed: 'fast',
      rng: () => 0.1,
    });
    const chess1 = new Chess(startFen);
    expect(chess1.move(rookieMove.san)).toBeTruthy();

    const masterMove = await chooseBotMove(startFen, BOT_ROSTER[11], {
      thinkSpeed: 'fast',
      rng: () => 0.5,
    });
    const chess2 = new Chess(startFen);
    expect(chess2.move(masterMove.san)).toBeTruthy();
  });
});
