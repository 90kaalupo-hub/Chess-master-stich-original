export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PromotionPiece = 'q' | 'r' | 'b' | 'n';

export type NavTab = 'home' | 'puzzles' | 'learn' | 'watch' | 'more';

export type ActiveWorkspace =
  | { kind: 'tab'; tab: NavTab }
  | { kind: 'play'; mode: 'bot' | 'bot_vs_bot' | 'local' | 'resume'; gameId?: string; initialFen?: string; botId?: string }
  | { kind: 'analysis'; gameId?: string; pgn?: string }
  | { kind: 'history' }
  | { kind: 'multiplayer'; roomCode?: string };

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'miss';

export type AnalysisMode = 'quick' | 'deep';

export interface EngineEval {
  cp: number;
  mate?: number;
  bestMove: string;
  pv: string[];
  depth: number;
  nodes?: number;
}

export interface MoveAnalysis {
  ply: number;
  moveNumber: number;
  color: PieceColor;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenBefore: string;
  fenAfter: string;
  evalBefore: EngineEval;
  evalAfter: EngineEval;
  bestMoveSan: string;
  bestMoveUci: string;
  cpLoss: number;
  winProbBefore: number;
  winProbAfter: number;
  classification: MoveClassification;
  comment: string;
}

export interface GameAnalysis {
  mode: AnalysisMode;
  depth: number;
  analyzedAt: number;
  openingEco?: string;
  openingName?: string;
  whiteAccuracy: number;
  blackAccuracy: number;
  moves: MoveAnalysis[];
  summary: {
    whiteCounts: Record<MoveClassification, number>;
    blackCounts: Record<MoveClassification, number>;
    criticalMoments: number[];
  };
}

export type GameModeTag = 'bot' | 'bot_vs_bot' | 'local' | 'multiplayer' | 'imported' | 'chesscom';

export interface TimeControl {
  id: string;
  label: string;
  category: 'bullet' | 'blitz' | 'rapid' | 'daily' | 'untimed' | 'custom';
  baseSeconds: number;
  incrementSeconds: number;
  isDaily?: boolean;
}

export interface GameRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  mode: GameModeTag;
  whiteName: string;
  blackName: string;
  whiteRating?: number;
  blackRating?: number;
  userColor?: PieceColor;
  botId?: string;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: string;
  timeControl: string;
  pgn: string;
  initialFen?: string;
  finalFen: string;
  moveCount: number;
  openingName?: string;
  openingEco?: string;
  isFavorite: boolean;
  analysis?: GameAnalysis;
}

export type BotPersonality =
  | 'random_beginner'
  | 'opening_focused'
  | 'tactical'
  | 'positional'
  | 'aggressive'
  | 'defensive'
  | 'endgame_oriented'
  | 'balanced';

export interface BotProfile {
  id: string;
  name: string;
  tierLabel: string;
  ratingEstimate: number;
  personality: BotPersonality;
  tagline: string;
  description: string;
  skillLevel: number;
  searchDepth: number;
  multiPv: number;
  blunderRate: number;
  inaccuracyRate: number;
  thinkTimeMs: number;
  openingLines: string[];
  accentColor: string;
}

export type PuzzleCategory =
  | 'Tactics'
  | 'Checkmate'
  | 'Forks'
  | 'Pins'
  | 'Skewers'
  | 'Discovered attacks'
  | 'Deflections'
  | 'Sacrifices'
  | 'Endgames'
  | 'Defensive moves'
  | 'Opening tactics';

export interface PuzzleItem {
  id: string;
  title: string;
  category: PuzzleCategory;
  rating: number;
  fen: string;
  setupMoveUci?: string;
  solutionUci: string[];
  hint: string;
  explanation: string;
}

export interface LessonExercise {
  id: string;
  prompt: string;
  fen: string;
  expectedMoveUci: string[];
  hint: string;
  successNote: string;
}

export interface LessonItem {
  id: string;
  track:
    | 'Chess rules'
    | 'Opening principles'
    | 'Tactical patterns'
    | 'Strategy'
    | 'Middlegame'
    | 'Endgames'
    | 'Checkmate patterns'
    | 'Beginner mistakes';
  title: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  durationMinutes: number;
  summary: string;
  keyTakeaways: string[];
  exercises: LessonExercise[];
}

export interface WatchGame {
  id: string;
  title: string;
  white: string;
  black: string;
  year: number;
  event: string;
  result: string;
  eco: string;
  opening: string;
  pgn: string;
  annotations: Record<number, string>;
  keyMoments: number[];
}

export type BoardThemeId = 'forest' | 'walnut' | 'slate' | 'olive';

export interface UserPreferences {
  boardTheme: BoardThemeId;
  soundEnabled: boolean;
  showCoordinates: boolean;
  highlightLegalMoves: boolean;
  confirmResignDraw: boolean;
  autoQueen: boolean;
  botThinkSpeed: 'fast' | 'normal' | 'deliberate';
  defaultAnalysisMode: AnalysisMode;
}

export interface UserAccount {
  uid: string;
  displayName: string;
  email?: string;
  isGuest: boolean;
  chessComUsername?: string;
  rating: number;
  humanGamesPlayed: number;
  puzzleRating: number;
  puzzleStreak: number;
  bestPuzzleStreak: number;
  puzzleRushBest: number;
  solvedPuzzleIds: string[];
  completedLessonIds: string[];
  ratingHistory: Array<{ date: string; rating: number }>;
  isPremium: boolean;
  adFree: boolean;
  dailyDeepReviewsUsed: number;
  dailyAdRewardedReviews: number;
  dailyReviewDate: string;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: number;
  account: UserAccount;
  preferences: UserPreferences;
  games: GameRecord[];
}

export interface BugReportEntry {
  id: string;
  createdAt: number;
  category: string;
  description: string;
  appVersion: string;
}
