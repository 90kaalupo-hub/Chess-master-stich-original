import { describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { buildPgnString, parsePgnGames } from '../src/chess/pgn/pgnTools';
import { identifyOpening } from '../src/chess/openings/openingBook';

describe('Chess Rules & Special Moves', () => {
  it('supports castling kingside and queenside legally', () => {
    const chess = new Chess('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
    const wk = chess.move('O-O');
    expect(wk.san).toBe('O-O');
    expect(chess.get('g1')?.type).toBe('k');
    expect(chess.get('f1')?.type).toBe('r');

    const bk = chess.move('O-O-O');
    expect(bk.san).toBe('O-O-O');
    expect(chess.get('c8')?.type).toBe('k');
    expect(chess.get('d8')?.type).toBe('r');
  });

  it('supports en passant capture', () => {
    const chess = new Chess('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
    const mv = chess.move({ from: 'e5', to: 'd6' });
    expect(mv.flags).toContain('e');
    expect(chess.get('d5')).toBeUndefined();
    expect(chess.get('d6')?.type).toBe('p');
  });

  it('supports all four promotion pieces (q, r, b, n)', () => {
    for (const promo of ['q', 'r', 'b', 'n'] as const) {
      const chess = new Chess('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
      const mv = chess.move({ from: 'a7', to: 'a8', promotion: promo });
      expect(mv.promotion).toBe(promo);
      expect(chess.get('a8')?.type).toBe(promo);
    }
  });

  it('detects checkmate, stalemate, insufficient material, and threefold repetition', () => {
    const mate = new Chess('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1');
    mate.move('Rd8#');
    expect(mate.isCheckmate()).toBe(true);

    const stalemate = new Chess('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
    expect(stalemate.isStalemate()).toBe(true);

    const insuff = new Chess('4k3/8/8/8/8/8/8/4K1N1 w - - 0 1');
    expect(insuff.isInsufficientMaterial()).toBe(true);

    const rep = new Chess();
    for (let i = 0; i < 2; i++) {
      rep.move('Nf3');
      rep.move('Nf6');
      rep.move('Ng1');
      rep.move('Ng8');
    }
    expect(rep.isThreefoldRepetition()).toBe(true);
  });

  it('rejects illegal moves', () => {
    const chess = new Chess();
    expect(() => chess.move({ from: 'e2', to: 'e5' })).toThrow();
  });
});

describe('PGN Parsing & Export', () => {
  it('parses single and multi-game PGNs and identifies openings', () => {
    const multi = `[Event "Game 1"]
[White "A"]
[Black "B"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 1-0

[Event "Game 2"]
[White "C"]
[Black "D"]
[Result "0-1"]

1. d4 d5 2. c4 e6 0-1`;

    const parsed = parsePgnGames(multi);
    expect(parsed.errors.length).toBe(0);
    expect(parsed.games.length).toBe(2);
    expect(identifyOpening(parsed.games[0].movesSan).name).toContain('Italian Game');
    expect(identifyOpening(parsed.games[1].movesSan).name).toContain("Queen's Gambit");
  });

  it('reports meaningful errors for empty or malformed PGNs', () => {
    const empty = parsePgnGames('   ');
    expect(empty.games.length).toBe(0);
    expect(empty.errors[0]).toContain('empty');

    const bad = parsePgnGames('1. e4 e5 2. Qh9!!');
    expect(bad.games.length).toBe(0);
    expect(bad.errors.length).toBeGreaterThan(0);
  });

  it('exports valid PGN strings', () => {
    const pgn = buildPgnString(['e4', 'c5', 'Nf3'], { White: 'Alice', Black: 'Bob', Result: '*' });
    expect(pgn).toContain('[White "Alice"]');
    expect(pgn).toContain('1. e4 c5 2. Nf3');
  });
});
