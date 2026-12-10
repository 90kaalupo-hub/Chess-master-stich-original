import { beforeEach, describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import {
  clearNonFavoriteGames,
  exportBackupPayload,
  importBackupPayload,
  loadGames,
  toggleFavoriteGame,
  upsertGameRecord,
} from '../src/storage/localStore';
import { calculateEloUpdate, isProvisionalRating } from '../src/chess/rating/elo';
import { PUZZLE_BANK } from '../src/data/puzzles';
import { LESSONS_CATALOG } from '../src/data/lessons';
import { WATCH_GAMES } from '../src/data/watchGames';
import { MultiplayerRoomManager } from '../src/server/multiplayerEngine';

describe('Persistence, Favorites & Backups', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('preserves favorite games when clearing non-favorite history', () => {
    upsertGameRecord({
      id: 'g1',
      createdAt: 1000,
      updatedAt: 1000,
      mode: 'bot',
      whiteName: 'User',
      blackName: 'Pip',
      result: '1-0',
      termination: 'Checkmate',
      timeControl: '10+0',
      pgn: '1. e4 e5',
      finalFen: new Chess().fen(),
      moveCount: 1,
      isFavorite: false,
    });
    upsertGameRecord({
      id: 'g2',
      createdAt: 2000,
      updatedAt: 2000,
      mode: 'bot',
      whiteName: 'User',
      blackName: 'Atlas',
      result: '1/2-1/2',
      termination: 'Draw',
      timeControl: '10+0',
      pgn: '1. d4 d5',
      finalFen: new Chess().fen(),
      moveCount: 1,
      isFavorite: false,
    });

    toggleFavoriteGame('g2');
    const res = clearNonFavoriteGames();
    expect(res.deletedCount).toBe(1);
    expect(loadGames().map((g) => g.id)).toEqual(['g2']);
  });

  it('exports and imports JSON backups safely without overwriting favorites', () => {
    upsertGameRecord({
      id: 'g_fav',
      createdAt: 1000,
      updatedAt: 1000,
      mode: 'local',
      whiteName: 'A',
      blackName: 'B',
      result: '1-0',
      termination: 'Checkmate',
      timeControl: '5+0',
      pgn: '1. e4 e5',
      finalFen: new Chess().fen(),
      moveCount: 1,
      isFavorite: true,
    });

    const json = JSON.stringify(exportBackupPayload());
    localStorage.clear();
    const imported = importBackupPayload(json);
    expect(imported.ok).toBe(true);
    expect(imported.importedGames).toBe(1);
    expect(loadGames()[0].isFavorite).toBe(true);

    const invalid = importBackupPayload('{not valid json');
    expect(invalid.ok).toBe(false);
  });
});

describe('Elo Rating System', () => {
  it('uses provisional K=40 below 20 games and K=20 afterwards', () => {
    expect(isProvisionalRating(5)).toBe(true);
    expect(isProvisionalRating(20)).toBe(false);

    const provWin = calculateEloUpdate({
      playerRating: 1200,
      opponentRating: 1200,
      actualScore: 1,
      humanGamesPlayed: 3,
    });
    expect(provWin.delta).toBe(20);
    expect(provWin.isProvisional).toBe(true);

    const estWin = calculateEloUpdate({
      playerRating: 1200,
      opponentRating: 1200,
      actualScore: 1,
      humanGamesPlayed: 25,
    });
    expect(estWin.delta).toBe(10);
    expect(estWin.isProvisional).toBe(false);
  });
});

describe('Verified Puzzles, Lessons & Watch Master Games', () => {
  it('verifies every puzzle has 100% legal solution moves', () => {
    for (const pz of PUZZLE_BANK) {
      const c = new Chess(pz.fen);
      expect(pz.solutionUci.length).toBeGreaterThan(0);
      for (const uci of pz.solutionUci) {
        const mv = c.move({
          from: uci.slice(0, 2),
          to: uci.slice(2, 4),
          promotion: uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
        });
        expect(mv, `Puzzle ${pz.id} failed on move ${uci}`).toBeTruthy();
      }
    }
  });

  it('verifies every lesson exercise has valid expected moves', () => {
    for (const lesson of LESSONS_CATALOG) {
      for (const ex of lesson.exercises) {
        for (const uci of ex.expectedMoveUci) {
          const c = new Chess(ex.fen);
          const mv = c.move({
            from: uci.slice(0, 2),
            to: uci.slice(2, 4),
            promotion: uci.length > 4 ? (uci[4] as 'q' | 'r' | 'b' | 'n') : undefined,
          });
          expect(mv, `Lesson ${lesson.id} exercise ${ex.id} failed on ${uci}`).toBeTruthy();
        }
      }
    }
  });

  it('verifies every Watch Master Game PGN loads cleanly', () => {
    for (const wg of WATCH_GAMES) {
      const c = new Chess();
      c.loadPgn(wg.pgn, { strict: false });
      expect(c.history().length).toBeGreaterThan(10);
    }
  });
});

describe('Authoritative Multiplayer Room Manager', () => {
  it('validates moves on server, prevents duplicate plies, and supports draw & rematch', () => {
    const mgr = new MultiplayerRoomManager();
    const host = mgr.createRoom({
      hostId: 'u1',
      hostName: 'Alice',
      hostRating: 1300,
      baseSeconds: 300,
      incrementSeconds: 3,
      rated: true,
      isPrivate: true,
      preferredColor: 'w',
    });
    expect(host.color).toBe('w');

    const guest = mgr.joinRoom({
      code: host.room.code,
      playerId: 'u2',
      playerName: 'Bob',
      playerRating: 1280,
    });
    expect(guest.ok).toBe(true);
    if (!guest.ok) return;

    // White plays e2-e4
    const m1 = mgr.submitMove({
      code: host.room.code,
      playerToken: host.playerToken,
      from: 'e2',
      to: 'e4',
      expectedPly: 0,
    });
    expect(m1.ok).toBe(true);

    // Duplicate move with stale expectedPly=0 must be rejected
    const dup = mgr.submitMove({
      code: host.room.code,
      playerToken: guest.playerToken,
      from: 'e7',
      to: 'e5',
      expectedPly: 0,
    });
    expect(dup.ok).toBe(false);

    // Illegal move must be rejected
    const ill = mgr.submitMove({
      code: host.room.code,
      playerToken: guest.playerToken,
      from: 'e7',
      to: 'e4',
      expectedPly: 1,
    });
    expect(ill.ok).toBe(false);

    // Draw offer & acceptance
    mgr.handleDrawAction(host.room.code, host.playerToken, 'offer');
    const acc = mgr.handleDrawAction(host.room.code, guest.playerToken, 'accept');
    expect(acc.ok).toBe(true);
    expect(mgr.getRoom(host.room.code)?.result).toBe('1/2-1/2');

    // Rematch swaps colors when both vote
    mgr.requestRematch(host.room.code, host.playerToken);
    const rematch = mgr.requestRematch(host.room.code, guest.playerToken);
    expect(rematch.restarted).toBe(true);
    expect(mgr.getRoom(host.room.code)?.white?.name).toBe('Bob');
  });
});
