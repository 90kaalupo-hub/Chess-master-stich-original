import { Chess } from 'chess.js';

export interface OpeningEntry {
  eco: string;
  name: string;
  moves: string[]; // SAN sequence
  description: string;
}

export const OPENING_BOOK: OpeningEntry[] = [
  {
    eco: 'C50',
    name: 'Italian Game',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
    description: 'Classical king-pawn opening targeting f7 and rapid kingside development.',
  },
  {
    eco: 'C53',
    name: 'Italian Game: Giuoco Piano',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'],
    description: 'Builds a strong pawn center with c3 and d4.',
  },
  {
    eco: 'C55',
    name: 'Italian Game: Two Knights Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
    description: 'Active counterattacking defense against the Italian Bishop.',
  },
  {
    eco: 'C60',
    name: 'Ruy Lopez (Spanish Game)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
    description: 'Deep strategic pressure on Black’s e5 pawn and c6 knight.',
  },
  {
    eco: 'C65',
    name: 'Ruy Lopez: Berlin Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'],
    description: 'Solid endgame-oriented defense favored at master level.',
  },
  {
    eco: 'C78',
    name: 'Ruy Lopez: Morphy Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O'],
    description: 'Mainline Spanish battle for central space and initiative.',
  },
  {
    eco: 'C42',
    name: 'Petrov Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nf6'],
    description: 'Symmetrical counterattack on the e4 pawn.',
  },
  {
    eco: 'C44',
    name: 'Scotch Game',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'],
    description: 'Immediate central tension opening lines for pieces.',
  },
  {
    eco: 'C30',
    name: "King's Gambit",
    moves: ['e4', 'e5', 'f4'],
    description: 'Romantic gambit sacrificing a pawn for rapid f-file attack.',
  },
  {
    eco: 'B20',
    name: 'Sicilian Defense',
    moves: ['e4', 'c5'],
    description: 'Asymmetrical fight for the d4 square and queenside counterplay.',
  },
  {
    eco: 'B90',
    name: 'Sicilian Defense: Najdorf Variation',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    description: 'One of the sharpest and most theoretical fighting defenses in chess.',
  },
  {
    eco: 'B70',
    name: 'Sicilian Defense: Dragon Variation',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
    description: 'Fianchettoes the dark-squared bishop on g7 aiming down the long diagonal.',
  },
  {
    eco: 'B23',
    name: 'Sicilian Defense: Closed Sicilian',
    moves: ['e4', 'c5', 'Nc3'],
    description: 'Solid positional approach avoiding early d4 exchanges.',
  },
  {
    eco: 'C00',
    name: 'French Defense',
    moves: ['e4', 'e6', 'd4', 'd5'],
    description: 'Resilient counterattack against White’s d4-e4 pawn center.',
  },
  {
    eco: 'C02',
    name: 'French Defense: Advance Variation',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5'],
    description: 'Gains kingside space while Black targets the d4 base with c5.',
  },
  {
    eco: 'B10',
    name: 'Caro-Kann Defense',
    moves: ['e4', 'c6', 'd4', 'd5'],
    description: 'Solid structure preserving the light-squared bishop.',
  },
  {
    eco: 'B01',
    name: 'Scandinavian Defense',
    moves: ['e4', 'd5'],
    description: 'Immediate challenge to White’s e4 pawn on move one.',
  },
  {
    eco: 'B07',
    name: 'Pirc Defense',
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'],
    description: 'Hypermodern kingside fianchetto allowing White a broad center to undermine later.',
  },
  {
    eco: 'D06',
    name: "Queen's Gambit",
    moves: ['d4', 'd5', 'c4'],
    description: 'Classical flank offer distracting Black’s central d5 pawn.',
  },
  {
    eco: 'D30',
    name: "Queen's Gambit Declined",
    moves: ['d4', 'd5', 'c4', 'e6'],
    description: 'Steadfast central defense maintaining a pawn on d5.',
  },
  {
    eco: 'D10',
    name: 'Slav Defense',
    moves: ['d4', 'd5', 'c4', 'c6'],
    description: 'Reinforces d5 with c6 while keeping the c8 bishop free.',
  },
  {
    eco: 'D02',
    name: 'London System',
    moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'],
    description: 'Reliable, low-theory system developing the dark-squared bishop outside the pawn chain.',
  },
  {
    eco: 'E60',
    name: "King's Indian Defense",
    moves: ['d4', 'Nf6', 'c4', 'g6'],
    description: 'Dynamic counterattacking setup aiming for ...e5 or ...c5 breaks.',
  },
  {
    eco: 'E20',
    name: 'Nimzo-Indian Defense',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
    description: 'Pins the c3 knight to control e4 and create structural imbalances.',
  },
  {
    eco: 'A10',
    name: 'English Opening',
    moves: ['c4'],
    description: 'Flexible flank opening fighting for d5 from the queenside.',
  },
  {
    eco: 'A04',
    name: 'Reti Opening',
    moves: ['Nf3', 'd5', 'c4'],
    description: 'Hypermodern control of e5 and d4 with pieces before committing center pawns.',
  },
];

export function identifyOpening(movesSan: string[]): { eco: string; name: string; bookPlyCount: number } {
  let bestMatch: OpeningEntry | null = null;
  for (const entry of OPENING_BOOK) {
    if (entry.moves.length <= movesSan.length) {
      const matches = entry.moves.every((m, idx) => m === movesSan[idx]);
      if (matches && (!bestMatch || entry.moves.length > bestMatch.moves.length)) {
        bestMatch = entry;
      }
    }
  }
  if (bestMatch) {
    return {
      eco: bestMatch.eco,
      name: bestMatch.name,
      bookPlyCount: bestMatch.moves.length,
    };
  }
  return {
    eco: 'A00',
    name: movesSan.length > 0 ? 'Unclassified Opening' : 'Starting Position',
    bookPlyCount: 0,
  };
}

export interface ExplorerMoveOption {
  san: string;
  uci: string;
  matchingOpenings: OpeningEntry[];
  masterSampleCount: number; // Real count from bundled verified master games + theory entries
}

export function getBookContinuations(
  movesSan: string[],
  masterGameMoveLists: string[][]
): ExplorerMoveOption[] {
  const chess = new Chess();
  for (const m of movesSan) {
    try {
      chess.move(m);
    } catch {
      return [];
    }
  }

  const legal = chess.moves({ verbose: true });
  const map = new Map<string, ExplorerMoveOption>();

  for (const opening of OPENING_BOOK) {
    if (opening.moves.length > movesSan.length) {
      const prefixOk = movesSan.every((m, idx) => opening.moves[idx] === m);
      if (prefixOk) {
        const nextSan = opening.moves[movesSan.length];
        const foundLegal = legal.find((l) => l.san === nextSan);
        if (foundLegal) {
          const existing = map.get(nextSan) || {
            san: nextSan,
            uci: `${foundLegal.from}${foundLegal.to}${foundLegal.promotion || ''}`,
            matchingOpenings: [],
            masterSampleCount: 0,
          };
          existing.matchingOpenings.push(opening);
          map.set(nextSan, existing);
        }
      }
    }
  }

  for (const gameMoves of masterGameMoveLists) {
    if (gameMoves.length > movesSan.length) {
      const prefixOk = movesSan.every((m, idx) => gameMoves[idx] === m);
      if (prefixOk) {
        const nextSan = gameMoves[movesSan.length];
        const foundLegal = legal.find((l) => l.san === nextSan);
        if (foundLegal) {
          const existing = map.get(nextSan) || {
            san: nextSan,
            uci: `${foundLegal.from}${foundLegal.to}${foundLegal.promotion || ''}`,
            matchingOpenings: [],
            masterSampleCount: 0,
          };
          existing.masterSampleCount += 1;
          map.set(nextSan, existing);
        }
      }
    }
  }

  return Array.from(map.values()).sort(
    (a, b) =>
      b.masterSampleCount + b.matchingOpenings.length - (a.masterSampleCount + a.matchingOpenings.length)
  );
}
