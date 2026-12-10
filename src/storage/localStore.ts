import type {
  BackupPayload,
  BugReportEntry,
  GameRecord,
  UserAccount,
  UserPreferences,
} from '../chess/types';

const STORAGE_KEYS = {
  schemaVersion: 'cm_schema_version',
  preferences: 'cm_preferences_v1',
  games: 'cm_games_v1',
  account: 'cm_account_v1',
  bugReports: 'cm_bug_reports_v1',
} as const;

export const CURRENT_SCHEMA_VERSION = 1;

export const DEFAULT_PREFERENCES: UserPreferences = {
  boardTheme: 'forest',
  soundEnabled: true,
  showCoordinates: true,
  highlightLegalMoves: true,
  confirmResignDraw: true,
  autoQueen: false,
  botThinkSpeed: 'normal',
  defaultAnalysisMode: 'quick',
};

export function createDefaultAccount(): UserAccount {
  const today = new Date().toISOString().slice(0, 10);
  return {
    uid: `guest_${Math.random().toString(36).slice(2, 10)}`,
    displayName: 'Guest Player',
    isGuest: true,
    rating: 1200,
    humanGamesPlayed: 0,
    puzzleRating: 1000,
    puzzleStreak: 0,
    bestPuzzleStreak: 0,
    puzzleRushBest: 0,
    solvedPuzzleIds: [],
    completedLessonIds: [],
    ratingHistory: [{ date: today, rating: 1200 }],
    isPremium: false,
    adFree: false,
    dailyDeepReviewsUsed: 0,
    dailyAdRewardedReviews: 0,
    dailyReviewDate: today,
  };
}

function safeReadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota exceptions gracefully
  }
}

export function initializeStoreMigration(): void {
  const ver = Number(localStorage.getItem(STORAGE_KEYS.schemaVersion) || '0');
  if (ver < CURRENT_SCHEMA_VERSION) {
    // Preserve any existing user data while ensuring schema marker is set
    localStorage.setItem(STORAGE_KEYS.schemaVersion, String(CURRENT_SCHEMA_VERSION));
  }
}

export function loadPreferences(): UserPreferences {
  const saved = safeReadJson<Partial<UserPreferences>>(STORAGE_KEYS.preferences, {});
  return { ...DEFAULT_PREFERENCES, ...saved };
}

export function savePreferences(prefs: UserPreferences): void {
  safeWriteJson(STORAGE_KEYS.preferences, prefs);
}

export function loadGames(): GameRecord[] {
  const list = safeReadJson<GameRecord[]>(STORAGE_KEYS.games, []);
  if (!Array.isArray(list)) return [];
  return list.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function saveGames(games: GameRecord[]): void {
  safeWriteJson(STORAGE_KEYS.games, games);
}

export function upsertGameRecord(record: GameRecord): GameRecord[] {
  const existing = loadGames();
  const idx = existing.findIndex((g) => g.id === record.id);
  const next = [...existing];
  if (idx >= 0) {
    next[idx] = { ...record, updatedAt: Date.now() };
  } else {
    next.unshift({ ...record, updatedAt: Date.now() });
  }
  saveGames(next);
  return next;
}

export function toggleFavoriteGame(gameId: string): GameRecord[] {
  const next = loadGames().map((g) =>
    g.id === gameId ? { ...g, isFavorite: !g.isFavorite, updatedAt: Date.now() } : g
  );
  saveGames(next);
  return next;
}

export function deleteGameById(gameId: string): GameRecord[] {
  const next = loadGames().filter((g) => g.id !== gameId);
  saveGames(next);
  return next;
}

/**
 * Clears non-favorite games ONLY. Favorites are strictly preserved
 * per product specification.
 */
export function clearNonFavoriteGames(): { remaining: GameRecord[]; deletedCount: number } {
  const current = loadGames();
  const favorites = current.filter((g) => g.isFavorite);
  saveGames(favorites);
  return {
    remaining: favorites,
    deletedCount: current.length - favorites.length,
  };
}

export function loadAccount(): UserAccount {
  const today = new Date().toISOString().slice(0, 10);
  const saved = safeReadJson<Partial<UserAccount>>(STORAGE_KEYS.account, {});
  const base = createDefaultAccount();
  const merged: UserAccount = {
    ...base,
    ...saved,
    solvedPuzzleIds: Array.isArray(saved.solvedPuzzleIds) ? saved.solvedPuzzleIds : [],
    completedLessonIds: Array.isArray(saved.completedLessonIds) ? saved.completedLessonIds : [],
    ratingHistory:
      Array.isArray(saved.ratingHistory) && saved.ratingHistory.length > 0
        ? saved.ratingHistory
        : base.ratingHistory,
  };

  if (merged.dailyReviewDate !== today) {
    merged.dailyReviewDate = today;
    merged.dailyDeepReviewsUsed = 0;
    merged.dailyAdRewardedReviews = 0;
  }
  return merged;
}

export function saveAccount(account: UserAccount): void {
  safeWriteJson(STORAGE_KEYS.account, account);
}

export function exportBackupPayload(): BackupPayload {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    exportedAt: Date.now(),
    account: loadAccount(),
    preferences: loadPreferences(),
    games: loadGames(),
  };
}

/**
 * Conflict-safe backup restore:
 * - Validates structure
 * - Preserves existing favorites and newer records
 * - Never drops newer local changes blindly
 */
export function importBackupPayload(rawJson: string): {
  ok: boolean;
  error?: string;
  importedGames: number;
} {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, error: 'Backup file is not valid JSON.', importedGames: 0 };
  }

  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Invalid backup structure.', importedGames: 0 };
  }

  const payload = parsed as Partial<BackupPayload>;
  if (!Array.isArray(payload.games)) {
    return { ok: false, error: 'Backup missing games list.', importedGames: 0 };
  }

  const currentGames = loadGames();
  const mergedMap = new Map<string, GameRecord>();
  for (const g of currentGames) {
    mergedMap.set(g.id, g);
  }

  let addedOrUpdated = 0;
  for (const incoming of payload.games) {
    if (!incoming || typeof incoming.id !== 'string' || typeof incoming.pgn !== 'string') {
      continue;
    }
    const existing = mergedMap.get(incoming.id);
    if (!existing) {
      mergedMap.set(incoming.id, incoming);
      addedOrUpdated++;
    } else {
      // Preserve favorite status from either copy, and pick newer updatedAt / analysis
      const pickIncoming = (incoming.updatedAt || 0) >= (existing.updatedAt || 0);
      mergedMap.set(incoming.id, {
        ...(pickIncoming ? incoming : existing),
        isFavorite: existing.isFavorite || incoming.isFavorite,
        analysis: (pickIncoming ? incoming.analysis : existing.analysis) || existing.analysis || incoming.analysis,
      });
      addedOrUpdated++;
    }
  }

  const mergedGames = Array.from(mergedMap.values()).sort((a, b) => b.updatedAt - a.updatedAt);
  saveGames(mergedGames);

  if (payload.preferences) {
    savePreferences({ ...loadPreferences(), ...payload.preferences });
  }

  if (payload.account) {
    const curAcc = loadAccount();
    const incAcc = payload.account;
    saveAccount({
      ...curAcc,
      ...incAcc,
      solvedPuzzleIds: Array.from(
        new Set([...(curAcc.solvedPuzzleIds || []), ...(incAcc.solvedPuzzleIds || [])])
      ),
      completedLessonIds: Array.from(
        new Set([...(curAcc.completedLessonIds || []), ...(incAcc.completedLessonIds || [])])
      ),
      puzzleRushBest: Math.max(curAcc.puzzleRushBest, incAcc.puzzleRushBest || 0),
      bestPuzzleStreak: Math.max(curAcc.bestPuzzleStreak, incAcc.bestPuzzleStreak || 0),
    });
  }

  return { ok: true, importedGames: addedOrUpdated };
}

export function loadBugReports(): BugReportEntry[] {
  return safeReadJson<BugReportEntry[]>(STORAGE_KEYS.bugReports, []);
}

export function saveBugReport(entry: BugReportEntry): BugReportEntry[] {
  const list = loadBugReports();
  list.unshift(entry);
  safeWriteJson(STORAGE_KEYS.bugReports, list.slice(0, 50));
  return list;
}
