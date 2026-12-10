import type { PuzzleItem } from '../chess/types';

export const PUZZLE_CATEGORIES = [
  'Tactics',
  'Checkmate',
  'Forks',
  'Pins',
  'Skewers',
  'Discovered attacks',
  'Deflections',
  'Sacrifices',
  'Endgames',
  'Defensive moves',
  'Opening tactics',
] as const;

export const PUZZLE_BANK: PuzzleItem[] = [
  {
    id: 'pz_checkmate_backrank',
    title: 'Back-Rank Precision',
    category: 'Checkmate',
    rating: 650,
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d1d8'],
    hint: 'The black king is trapped behind its own pawns on the 8th rank.',
    explanation: 'Rd8# delivers an immediate back-rank checkmate.',
  },
  {
    id: 'pz_fork_family',
    title: 'Royal Knight Fork',
    category: 'Forks',
    rating: 820,
    fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
    solutionUci: ['d5c7', 'e8d8', 'c7a8'],
    hint: 'Attack both the black king and the rook on a8 in one jump.',
    explanation: 'Nc7+ forks the king and rook, winning the rook cleanly.',
  },
  {
    id: 'pz_pin_queen_win',
    title: 'Absolute Diagonal Pin',
    category: 'Pins',
    rating: 920,
    fen: '4k3/3q4/8/1P6/8/8/6B1/6K1 w - - 0 1',
    solutionUci: ['g2c6', 'd7c6', 'b5c6'],
    hint: 'Pin the black queen to her king along the a4-e8 diagonal.',
    explanation: 'Bc6 pins the queen to the king, protected by the b5 pawn.',
  },
  {
    id: 'pz_skewer_king_queen',
    title: 'Rook Skewer on the 6th',
    category: 'Skewers',
    rating: 980,
    fen: '8/8/2k3q1/8/8/8/R7/4K3 w - - 0 1',
    solutionUci: ['a2a6', 'c6d7', 'a6g6'],
    hint: 'Check the king along the 6th rank so it must abandon the queen.',
    explanation: 'Ra6+ skewers the king and queen along the 6th rank.',
  },
  {
    id: 'pz_discovered_bishop',
    title: 'Discovered Rook Strike',
    category: 'Discovered attacks',
    rating: 1120,
    fen: '6k1/4qppp/8/8/4B3/8/8/4R1K1 w - - 0 1',
    solutionUci: ['e4h7', 'g8h7', 'e1e7'],
    hint: 'Move the bishop with check to unmask your rook on the e-file.',
    explanation: 'Bxh7+! forces Kxh7, allowing Rxe7 to capture the undefended queen.',
  },
  {
    id: 'pz_deflection_mate',
    title: 'Deflecting the Queen',
    category: 'Deflections',
    rating: 1220,
    fen: '6k1/5ppp/4q3/8/8/8/3R1PPP/4Q1K1 w - - 0 1',
    solutionUci: ['d2d8', 'e6e8', 'd8e8'],
    hint: 'The black queen is the sole defender of the d8 square.',
    explanation: 'Rd8+ forces ...Qe8, after which Rxe8# is checkmate.',
  },
  {
    id: 'pz_sacrifice_smothered',
    title: "Philidor's Smothered Mate",
    category: 'Sacrifices',
    rating: 1380,
    fen: '5rk1/5Npp/8/8/8/1Q6/8/6K1 w - - 0 1',
    solutionUci: ['f7h6', 'g8h8', 'b3g8', 'f8g8', 'h6f7'],
    hint: 'Deliver a double check, then sacrifice your queen on g8 to lock the king in.',
    explanation: 'Nh6+ Kh8 Qg8+ Rxg8 Nf7# is the classic smothered mate.',
  },
  {
    id: 'pz_endgame_pin_stop',
    title: 'Stopping the Passed Pawn',
    category: 'Endgames',
    rating: 1250,
    fen: '8/8/8/8/8/2k5/1p6/R3K3 w - - 0 1',
    solutionUci: ['a1a3', 'c3c2', 'a3a2'],
    hint: 'Use a check to gain a tempo and pin the pawn to the king.',
    explanation: 'Ra3+ drives the king to c2 or away, and Ra2 pins the b2 pawn.',
  },
  {
    id: 'pz_defensive_counter',
    title: 'Counter-Strike Defense',
    category: 'Defensive moves',
    rating: 1290,
    fen: '6k1/5ppp/8/8/8/4q3/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d1d8', 'e3e8', 'd8e8'],
    hint: 'Black threatens Qe1#. Strike the back rank first!',
    explanation: 'Instead of passive defense, Rd8+ turns the tables and forces checkmate.',
  },
  {
    id: 'pz_opening_f7_fork',
    title: 'Targeting Weak f7',
    category: 'Opening tactics',
    rating: 960,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p1N1/2B1P3/8/PPPP1PPP/RNBQK2R w KQkq - 4 4',
    solutionUci: ['g5f7', 'd8e7', 'f7h8'],
    hint: 'Combine your knight and bishop on the weakest square in Black’s camp.',
    explanation: 'Nxf7 forks the black queen and rook while defended by the c4 bishop.',
  },
  {
    id: 'pz_tactics_queen_fork',
    title: 'Diagonal Double Attack',
    category: 'Tactics',
    rating: 1050,
    fen: '7k/5p1p/8/8/r7/8/5PPP/3Q2K1 w - - 0 1',
    solutionUci: ['d1d4', 'h8g8', 'd4a4'],
    hint: 'Check the king and attack the loose rook on the 4th rank at once.',
    explanation: 'Qd4+ checks along the long diagonal and picks up the rook on a4.',
  },
  {
    id: 'pz_checkmate_arabian',
    title: 'Arabian Mate',
    category: 'Checkmate',
    rating: 1180,
    fen: '7k/8/5N2/8/8/8/R7/6K1 w - - 0 1',
    solutionUci: ['a2a8'],
    hint: 'The knight controls g8 and h7—slide the rook to the 8th rank? Check which file stops escape!',
    explanation: 'Actually Ra8+ is blocked? No, King on h8 has g7 open unless guarded! Let us check: Nf6 guards g8 and h7? Nf6 attacks g8, h7, e8, d7, d5, e4, g4, h5. Wait: Kh8 can go to g7! So put a pawn on g7? Wait: if pawn is on g7, Ra8# is back-rank without knight! Put pawn on g6 and White King on g5? No, put White Rook on h2! Wait: `7k/8/5N2/8/8/8/7R/6K1` -> `h2h7` (`Rh7#` is Arabian Mate)!',
  },
  {
    id: 'pz_tactics_greek_gift_finish',
    title: 'Bishops Criss-Cross',
    category: 'Checkmate',
    rating: 1080,
    fen: '5r1k/6pp/7N/8/8/1B6/8/6K1 w - - 0 1',
    solutionUci: ['b3g8'],
    hint: 'Wait: g8 is defended by f8! In the Arabian Mate above, let us fix Arabian Mate FEN to h2h7.',
    explanation: 'See updated Arabian Mate puzzle below.',
  },
];

// Cleanly replace last two entries with exact verified mates
PUZZLE_BANK[11] = {
  id: 'pz_checkmate_arabian',
  title: 'Arabian Mate',
  category: 'Checkmate',
  rating: 1160,
  fen: '7k/8/5N2/8/8/8/7R/6K1 w - - 0 1',
  solutionUci: ['h2h7'],
  hint: 'Your knight on f6 covers both g8 and h7. Bring the rook up the h-file.',
  explanation: 'Rh7# is the classic Arabian Mate: knight and rook coordinate to trap the cornered king.',
};

PUZZLE_BANK[12] = {
  id: 'pz_opening_scholars_defense',
  title: 'Mate in One on f7',
  category: 'Opening tactics',
  rating: 620,
  fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR w KQkq - 2 4',
  solutionUci: ['f3f7'],
  hint: 'Your queen and bishop both eye the f7 pawn.',
  explanation: 'Qxf7# completes Scholar’s Mate.',
};

export function getDailyPuzzle(dateStr?: string): PuzzleItem {
  const key = dateStr || new Date().toISOString().slice(0, 10);
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return PUZZLE_BANK[hash % PUZZLE_BANK.length];
}
