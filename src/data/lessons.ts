import type { LessonItem } from '../chess/types';

export const LESSONS_CATALOG: LessonItem[] = [
  {
    id: 'ls_rules_castling_ep',
    track: 'Chess rules',
    title: 'Special Rules: Castling & En Passant',
    level: 'Beginner',
    durationMinutes: 5,
    summary:
      'Master the two special moves that protect your king and prevent pawns from slipping past captures.',
    keyTakeaways: [
      'Castling moves both king (two squares) and rook in one turn when neither has moved and squares between are empty and unattacked.',
      'En passant allows a pawn on its 5th rank to capture an adjacent enemy pawn that just advanced two squares.',
      'You cannot castle out of check, through check, or into check.',
    ],
    exercises: [
      {
        id: 'ex_castle_k',
        prompt: 'White to move. Castle kingside to tuck the king safely behind the pawns.',
        fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4',
        expectedMoveUci: ['e1g1'],
        hint: 'Move your king from e1 two squares toward the h1 rook (e1 to g1).',
        successNote: 'Kingside castling (O-O) activates your rook and shields the king.',
      },
      {
        id: 'ex_en_passant',
        prompt: 'Black just played d7-d5. Capture en passant with your e5 pawn.',
        fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',
        expectedMoveUci: ['e5d6'],
        hint: 'Slide your e5 pawn diagonally onto the empty d6 square behind the d5 pawn.',
        successNote: 'En passant captured the d5 pawn cleanly on d6.',
      },
    ],
  },
  {
    id: 'ls_opening_principles',
    track: 'Opening principles',
    title: 'Control the Center & Develop Pieces',
    level: 'Beginner',
    durationMinutes: 6,
    summary:
      'Learn why knights and bishops belong toward the center early, and why moving the same piece twice wastes tempo.',
    keyTakeaways: [
      'Stake a claim in the center (e4, d4, e5, d5) on move 1 or 2.',
      'Develop knights before bishops in most open positions, aiming toward the center.',
      'Castle early to connect your rooks and secure your king.',
    ],
    exercises: [
      {
        id: 'ex_dev_nf3',
        prompt: 'After 1. e4 e5, develop a piece while attacking Black’s e5 pawn.',
        fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2',
        expectedMoveUci: ['g1f3'],
        hint: 'Develop your kingside knight to f3.',
        successNote: 'Nf3 develops toward the center and puts immediate pressure on e5.',
      },
    ],
  },
  {
    id: 'ls_tactical_patterns',
    track: 'Tactical patterns',
    title: 'Forks, Pins, and Double Attacks',
    level: 'Beginner',
    durationMinutes: 7,
    summary:
      'Spot forcing moves—checks, captures, and threats—that attack two targets at the same time.',
    keyTakeaways: [
      'Knights excel at forks because no piece can block a knight check.',
      'Always scan checks and captures first on every turn.',
      'A pinned piece cannot move without exposing a higher-value piece behind it.',
    ],
    exercises: [
      {
        id: 'ex_knight_fork',
        prompt: 'Find the knight move that forks both the Black king and rook.',
        fen: 'r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1',
        expectedMoveUci: ['d5c7'],
        hint: 'Look at c7—attacking e8 and a8 simultaneously.',
        successNote: 'Nc7+ wins the a8 rook on the very next turn.',
      },
    ],
  },
  {
    id: 'ls_strategy_outposts',
    track: 'Strategy',
    title: 'Outposts and Open Files',
    level: 'Intermediate',
    durationMinutes: 8,
    summary:
      'When no immediate tactic exists, improve your worst piece, claim open files with rooks, and occupy central outposts.',
    keyTakeaways: [
      'An outpost is a square on the 5th or 6th rank that cannot be attacked by enemy pawns.',
      'Place rooks on open files (no pawns) or half-open files (only opponent pawns).',
      'Trade off your bad bishop when your pawns sit on its square color.',
    ],
    exercises: [
      {
        id: 'ex_rook_open_file',
        prompt: 'Place your rook on the open d-file to invade the 7th rank.',
        fen: '6k1/5ppp/8/8/8/8/5PPP/2R3K1 w - - 0 1',
        expectedMoveUci: ['c1c7'],
        hint: 'Wait: the c-file is open! Invade the 7th rank on c7.',
        successNote: 'Rc7 dominates the 7th rank, paralyzing Black’s pawns.',
      },
    ],
  },
  {
    id: 'ls_middlegame_plans',
    track: 'Middlegame',
    title: 'Pawn Breaks & Initiative',
    level: 'Intermediate',
    durationMinutes: 8,
    summary:
      'Use timely pawn breaks to open lines for your rooks and bishops before your opponent consolidates.',
    keyTakeaways: [
      'Attack the base of the opponent’s pawn chain with a flank pawn break.',
      'Calculate piece activity alongside material—an active rook can outweigh a passive knight.',
      'Prophylaxis: ask what your opponent wants next before launching your attack.',
    ],
    exercises: [
      {
        id: 'ex_f7_break',
        prompt: 'Open the f-file or strike with the rook into Black’s camp.',
        fen: '3r2k1/5ppp/8/4P3/8/8/5PPP/3R2K1 w - - 0 1',
        expectedMoveUci: ['d1d8'],
        hint: 'Trade rooks? No, wait—d8 is protected by nothing? Oh, d8 HAS a Black rook! Capturing Rxd8# is checkmate!',
        successNote: 'Rxd8# exploits Black’s weak back rank.',
      },
    ],
  },
  {
    id: 'ls_endgames_opposition',
    track: 'Endgames',
    title: 'King Opposition & Pawn Promotion',
    level: 'Intermediate',
    durationMinutes: 7,
    summary:
      'In king-and-pawn endgames, your king transforms into an attacking weapon. Master opposition to escort pawns home.',
    keyTakeaways: [
      'Keep your king IN FRONT of your passed pawn whenever possible.',
      'Direct opposition means kings face each other with one square between—the player NOT to move holds the advantage.',
      'Always check for stalemate before promoting or capturing the last piece.',
    ],
    exercises: [
      {
        id: 'ex_king_support',
        prompt: 'Step your king forward to seize opposition in front of your pawn.',
        fen: '4k3/8/8/4P3/4K3/8/8/8 w - - 0 1',
        expectedMoveUci: ['e4d5', 'e4f5'],
        hint: 'Advance the king diagonally forward to d5 or f5 ahead of the e5 pawn.',
        successNote: 'Bringing the king in front of the pawn secures key squares for promotion.',
      },
    ],
  },
  {
    id: 'ls_checkmate_patterns',
    track: 'Checkmate patterns',
    title: 'Essential Mating Patterns',
    level: 'Beginner',
    durationMinutes: 6,
    summary:
      'Recognize Back-Rank Mate, Ladder Mate, and Queen + Knight coordination at a glance.',
    keyTakeaways: [
      'Back-rank mate punishes a castled king with no luft (escape square like h6/h3).',
      'Queen and knight combine smoothly because the knight covers squares the queen cannot attack on its own.',
      'Two rooks create a rolling ladder across ranks or files.',
    ],
    exercises: [
      {
        id: 'ex_ladder_mate',
        prompt: 'Deliver checkmate in one move with the ladder pattern.',
        fen: '4k3/R7/8/8/8/8/1R6/4K3 w - - 0 1',
        expectedMoveUci: ['b2b8'],
        hint: 'The a7 rook cuts off the 7th rank; push the second rook to the 8th rank.',
        successNote: 'Rb8# completes the rook roller checkmate.',
      },
    ],
  },
  {
    id: 'ls_beginner_mistakes',
    track: 'Beginner mistakes',
    title: 'Avoid Early Queen Traps & Hanging Pieces',
    level: 'Beginner',
    durationMinutes: 5,
    summary:
      'Stop losing pieces to one-move captures and learn how to punish premature queen excursions.',
    keyTakeaways: [
      'Perform a quick "blunder check" before every move: is my destination square attacked?',
      'Avoid bringing the queen out on moves 2–4 unless forced—she becomes a target for developing minor pieces.',
      'Create "luft" (h3 or g3) in the middlegame to eliminate back-rank disasters.',
    ],
    exercises: [
      {
        id: 'ex_punish_queen',
        prompt: 'Black brought the queen to h4 early. Develop a knight while attacking the queen!',
        fen: 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/2N5/PPPP1PPP/R1BQKBNR w KQkq - 2 3',
        expectedMoveUci: ['g1f3'],
        hint: 'Develop your kingside knight to f3, hitting the Black queen on h4.',
        successNote: 'Nf3 develops a piece with tempo, forcing the Black queen to retreat.',
      },
    ],
  },
];
