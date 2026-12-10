import type { WatchGame } from '../chess/types';

/**
 * Public-domain historical master games (played 1851-1956).
 */
export const WATCH_GAMES: WatchGame[] = [
  {
    id: 'watch_opera_1858',
    title: 'The Opera Game',
    white: 'Paul Morphy',
    black: 'Duke Karl / Count Isouard',
    year: 1858,
    event: 'Paris Opera House',
    result: '1-0',
    eco: 'C41',
    opening: 'Philidor Defense',
    pgn: `[Event "Paris Opera House"]
[Site "Paris FRA"]
[Date "1858.11.02"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`,
    annotations: {
      6: 'Bg4?! gives up the bishop pair early; Morphy already leads in development.',
      11: 'Bc4 targets f7 immediately.',
      13: 'Qb3 creates a double threat against b7 and f7, forcing Black into passive defense.',
      19: 'Nxb5! Sacrifices a full knight to rip open the dark squares around Black’s uncastled king.',
      23: 'O-O-O! Castling brings the rook straight into the attack on the d7 pin.',
      25: 'Rxd7! Exchanging the attacker and renewing the pin with Rd1.',
      31: 'Qb8+!! The iconic queen sacrifice deflecting the last defender.',
      33: 'Rd8# Checkmate—every White piece cooperated in harmony.',
    },
    keyMoments: [19, 23, 25, 31, 33],
  },
  {
    id: 'watch_immortal_1851',
    title: 'The Immortal Game',
    white: 'Adolf Anderssen',
    black: 'Lionel Kieseritzky',
    year: 1851,
    event: 'London Casual',
    result: '1-0',
    eco: 'C33',
    opening: "King's Gambit Accepted",
    pgn: `[Event "London Casual"]
[Site "London ENG"]
[Date "1851.06.21"]
[White "Adolf Anderssen"]
[Black "Lionel Kieseritzky"]
[Result "1-0"]

1. e4 e5 2. f4 exf4 3. Bc4 Qh4+ 4. Kf1 b5 5. Bxb5 Nf6 6. Nf3 Qh6 7. d3 Nh5 8. Nh4 Qg5 9. Nf5 c6 10. g4 Nf6 11. Rg1 cxb5 12. h4 Qg6 13. h5 Qg5 14. Qf3 Ng8 15. Bxf4 Qf6 16. Nc3 Bc5 17. Nd5 Qxb2 18. Bd6 Bxg1 19. e5 Qxa1+ 20. Ke2 Na6 21. Nxg7+ Kd8 22. Qf6+ Nxf6 23. Be7# 1-0`,
    annotations: {
      11: 'b5?! Bryan’s Countergambit distracts the bishop at the cost of tempo.',
      21: 'Rg1!! Leaves the b5 bishop en prise to trap the Black queen on the kingside.',
      35: 'Bd6! Ignoring both rooks on the back rank to weave a mating net.',
      41: 'Nxg7+! Cutting off escape squares around the d8 king.',
      43: 'Qf6+!! Sacrificing the queen after already giving up both rooks and a bishop.',
      45: 'Be7# Checkmate with just three minor pieces.',
    },
    keyMoments: [21, 35, 41, 43, 45],
  },
  {
    id: 'watch_byrne_fischer_1956',
    title: 'Game of the Century',
    white: 'Donald Byrne',
    black: 'Bobby Fischer',
    year: 1956,
    event: 'Rosenwald Memorial, New York',
    result: '0-1',
    eco: 'D92',
    opening: 'Grunfeld Defense',
    pgn: `[Event "Rosenwald Memorial"]
[Site "New York, NY USA"]
[Date "1956.10.17"]
[White "Donald Byrne"]
[Black "Bobby Fischer"]
[Result "0-1"]

1. Nf3 Nf6 2. c4 g6 3. Nc3 Bg7 4. d4 O-O 5. Bf4 d5 6. Qb3 dxc4 7. Qxc4 c6 8. e4 Nbd7 9. Rd1 Nb6 10. Qc5 Bg4 11. Bg5 Na4 12. Qa3 Nxc3 13. bxc3 Nxe4 14. Bxe7 Qb6 15. Bc4 Nxc3 16. Bc5 Rfe8+ 17. Kf1 Be6 18. Bxb6 Bxc4+ 19. Kg1 Ne2+ 20. Kf1 Nxd4+ 21. Kg1 Ne2+ 22. Kf1 Nc3+ 23. Kg1 axb6 24. Qb4 Ra4 25. Qxb6 Nxd1 26. h3 Rxa2 27. Kh2 Nxf2 28. Re1 Rxe1 29. Qd8+ Bf8 30. Nxe1 Bd5 31. Nf3 Ne4 32. Qb8 b5 33. h4 h5 34. Ne5 Kg7 35. Kg1 Bc5+ 36. Kf1 Ng3+ 37. Ke1 Bb4+ 38. Kd1 Bb3+ 39. Kc1 Ne2+ 40. Kb1 Nc3+ 41. Kc1 Rc2# 0-1`,
    annotations: {
      22: 'Na4!! 13-year-old Fischer initiates tactical complications on the dark squares.',
      34: 'Be6!! Leaves the Black queen hanging to unleash a devastating windmill.',
      38: 'Ne2+ begins the famous windmill sequence stripping White’s center.',
      50: 'Qxb6 allows Nxd1, emerging with a rook, two bishops, and a winning attack for the queen.',
      82: 'Rc2# completes a masterpiece of coordination.',
    },
    keyMoments: [22, 34, 38, 50, 82],
  },
  {
    id: 'watch_capablanca_marshall_1918',
    title: 'Capablanca vs Marshall',
    white: 'Jose Raul Capablanca',
    black: 'Frank Marshall',
    year: 1918,
    event: 'New York International',
    result: '1-0',
    eco: 'C89',
    opening: 'Ruy Lopez: Marshall Attack',
    pgn: `[Event "New York"]
[Site "New York, NY USA"]
[Date "1918.10.23"]
[White "Jose Raul Capablanca"]
[Black "Frank Marshall"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 O-O 8. c3 d5 9. exd5 Nxd5 10. Nxe5 Nxe5 11. Rxe5 Nf6 12. Re1 Bd6 13. h3 Ng4 14. Qf3 Qh4 15. d4 Nxf2 16. Re2 Bg4 17. hxg4 Bh2+ 18. Kf1 Bg3 19. Rxf2 Qh1+ 20. Ke2 Bxf2 21. Bd2 Bh4 22. Qh3 Rae8+ 23. Kd3 Qf1+ 24. Kc2 Bf2 25. Qf3 Qg1 26. Bd5 c5 27. dxc5 Bxc5 28. b4 Bd6 29. a4 a5 30. axb5 axb4 31. Ra6 bxc3 32. Nxc3 Bb4 33. b6 Bxc3 34. Bxc3 h6 35. b7 Re3 36. Bxf7+ Rxf7 37. b8=Q+ Kh7 38. Rxh6+ Kxh6 39. Qh8+ Kg5 40. Qh5# 1-0`,
    annotations: {
      16: 'd5! The debut of Frank Marshall’s prepared pawn sacrifice.',
      25: 'Ng4!? Launches a fierce attack over the board against the world’s best defender.',
      37: 'Rxf2! Calmly returns the exchange to consolidate the kingside.',
      71: 'Bxf7+! Transitions smoothly from defense into a decisive mating counterattack.',
      79: 'Qh5# Checkmate.',
    },
    keyMoments: [16, 25, 37, 71, 79],
  },
];
