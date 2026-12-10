import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, Crown, Eye, Home, Menu, Puzzle } from 'lucide-react';
import type {
  ActiveWorkspace,
  GameRecord,
  NavTab,
  UserAccount,
  UserPreferences,
} from './chess/types';
import { calculateEloUpdate } from './chess/rating/elo';
import {
  clearNonFavoriteGames,
  deleteGameById,
  exportBackupPayload,
  importBackupPayload,
  initializeStoreMigration,
  loadAccount,
  loadGames,
  loadPreferences,
  saveAccount,
  savePreferences,
  toggleFavoriteGame,
  upsertGameRecord,
} from './storage/localStore';
import { HomeView } from './components/HomeView';
import { PlayArena } from './components/PlayArena';
import { AnalysisView } from './components/AnalysisView';
import { HistoryView } from './components/HistoryView';
import { MultiplayerView } from './components/MultiplayerView';
import { PuzzlesView } from './components/PuzzlesView';
import { LearnView } from './components/LearnView';
import { WatchView } from './components/WatchView';
import { MoreView } from './components/MoreView';
import { OfflineIndicator } from './components/PWAHelpers';

export default function App() {
  const [account, setAccount] = useState<UserAccount>(() => {
    initializeStoreMigration();
    return loadAccount();
  });
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [games, setGames] = useState<GameRecord[]>(() => loadGames());

  const [workspace, setWorkspace] = useState<ActiveWorkspace>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const room = params.get('room');
      if (room) {
        return { kind: 'multiplayer', roomCode: room.toUpperCase() };
      }
    }
    return { kind: 'tab', tab: 'home' };
  });

  // Sync account & preferences cleanly
  const updateAccount = useCallback((patch: Partial<UserAccount>) => {
    setAccount((prev) => {
      const next = { ...prev, ...patch };
      saveAccount(next);
      return next;
    });
  }, []);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      savePreferences(next);
      return next;
    });
  }, []);

  // Sync entitlements from backend on mount
  useEffect(() => {
    fetch(`/api/entitlements/${encodeURIComponent(account.uid)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((ent: { isPremium?: boolean; adFree?: boolean } | null) => {
        if (ent && (ent.isPremium || ent.adFree)) {
          updateAccount({ isPremium: Boolean(ent.isPremium), adFree: Boolean(ent.adFree) });
        }
      })
      .catch(() => undefined);
  }, [account.uid, updateAccount]);

  const handleSaveGame = useCallback((record: GameRecord) => {
    const next = upsertGameRecord(record);
    setGames(next);
  }, []);

  const handleSaveMultiplayerGame = useCallback(
    (
      record: GameRecord,
      ratedOutcome?: { actualScore: 1 | 0.5 | 0; opponentRating: number }
    ) => {
      const next = upsertGameRecord(record);
      setGames(next);
      if (ratedOutcome) {
        setAccount((prev) => {
          const elo = calculateEloUpdate({
            playerRating: prev.rating,
            opponentRating: ratedOutcome.opponentRating,
            actualScore: ratedOutcome.actualScore,
            humanGamesPlayed: prev.humanGamesPlayed,
          });
          const today = new Date().toISOString().slice(0, 10);
          const updated: UserAccount = {
            ...prev,
            rating: elo.newRating,
            humanGamesPlayed: prev.humanGamesPlayed + 1,
            ratingHistory: [...prev.ratingHistory.slice(-29), { date: today, rating: elo.newRating }],
          };
          saveAccount(updated);
          return updated;
        });
      }
    },
    []
  );

  const handleConsumeDeepReview = useCallback((): boolean => {
    if (account.isPremium) return true;
    const allowedLimit = 3 + account.dailyAdRewardedReviews;
    if (account.dailyDeepReviewsUsed >= allowedLimit) {
      return false;
    }
    updateAccount({ dailyDeepReviewsUsed: account.dailyDeepReviewsUsed + 1 });
    return true;
  }, [account, updateAccount]);

  const handleGrantAdReward = useCallback(() => {
    if (account.dailyAdRewardedReviews >= 5) return;
    updateAccount({ dailyAdRewardedReviews: account.dailyAdRewardedReviews + 1 });
  }, [account.dailyAdRewardedReviews, updateAccount]);

  const handlePuzzleSolved = useCallback(
    (puzzleId: string, puzzleRating: number, rushScore?: number) => {
      setAccount((prev) => {
        const gain = puzzleRating >= prev.puzzleRating ? 14 : 8;
        const nextStreak = prev.puzzleStreak + 1;
        const updated: UserAccount = {
          ...prev,
          puzzleRating: prev.puzzleRating + gain,
          puzzleStreak: nextStreak,
          bestPuzzleStreak: Math.max(prev.bestPuzzleStreak, nextStreak),
          puzzleRushBest:
            typeof rushScore === 'number'
              ? Math.max(prev.puzzleRushBest, rushScore)
              : prev.puzzleRushBest,
          solvedPuzzleIds: prev.solvedPuzzleIds.includes(puzzleId)
            ? prev.solvedPuzzleIds
            : [...prev.solvedPuzzleIds, puzzleId],
        };
        saveAccount(updated);
        return updated;
      });
    },
    []
  );

  const handlePuzzleFailed = useCallback(() => {
    setAccount((prev) => {
      const updated: UserAccount = {
        ...prev,
        puzzleRating: Math.max(400, prev.puzzleRating - 10),
        puzzleStreak: 0,
      };
      saveAccount(updated);
      return updated;
    });
  }, []);

  const handleCompleteLesson = useCallback((lessonId: string) => {
    setAccount((prev) => {
      if (prev.completedLessonIds.includes(lessonId)) return prev;
      const updated: UserAccount = {
        ...prev,
        completedLessonIds: [...prev.completedLessonIds, lessonId],
      };
      saveAccount(updated);
      return updated;
    });
  }, []);

  const activeBottomTab: NavTab =
    workspace.kind === 'tab'
      ? workspace.tab
      : workspace.kind === 'history' || workspace.kind === 'analysis'
        ? 'home'
        : 'home';

  const navItems: Array<{ id: NavTab; label: string; icon: React.FC<{ className?: string }> }> = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'puzzles', label: 'Puzzles', icon: Puzzle },
    { id: 'learn', label: 'Learn', icon: BookOpen },
    { id: 'watch', label: 'Watch', icon: Eye },
    { id: 'more', label: 'More', icon: Menu },
  ];

  const renderMainContent = () => {
    if (workspace.kind === 'play') {
      const resumeGame = workspace.gameId
        ? games.find((g) => g.id === workspace.gameId)
        : undefined;
      return (
        <PlayArena
          key={`${workspace.mode}_${workspace.gameId || ''}_${workspace.initialFen || ''}`}
          initialMode={workspace.mode}
          initialBotId={workspace.botId}
          initialFen={workspace.initialFen}
          resumeGame={resumeGame}
          preferences={preferences}
          userDisplayName={account.displayName}
          userRating={account.rating}
          onToggleSound={() => updatePreferences({ soundEnabled: !preferences.soundEnabled })}
          onSaveGame={handleSaveGame}
          onAnalyzeGame={(g) => {
            handleSaveGame(g);
            setWorkspace({ kind: 'analysis', gameId: g.id });
          }}
          onBackHome={() => setWorkspace({ kind: 'tab', tab: 'home' })}
        />
      );
    }

    if (workspace.kind === 'analysis') {
      const targetGame = workspace.gameId
        ? games.find((g) => g.id === workspace.gameId)
        : undefined;
      return (
        <AnalysisView
          key={`${workspace.gameId || ''}_${workspace.pgn?.slice(0, 24) || ''}`}
          initialGame={targetGame}
          initialPgn={workspace.pgn}
          preferences={preferences}
          account={account}
          onConsumeDeepReview={handleConsumeDeepReview}
          onGrantAdRewardReview={handleGrantAdReward}
          onSaveGame={handleSaveGame}
          onContinueVsBot={(fen) =>
            setWorkspace({ kind: 'play', mode: 'bot', initialFen: fen })
          }
          onBackHome={() => setWorkspace({ kind: 'tab', tab: 'home' })}
        />
      );
    }

    if (workspace.kind === 'history') {
      return (
        <HistoryView
          games={games}
          onToggleFavorite={(id) => setGames(toggleFavoriteGame(id))}
          onDeleteGame={(id) => setGames(deleteGameById(id))}
          onClearNonFavorites={() => {
            const res = clearNonFavoriteGames();
            setGames(res.remaining);
            return res.deletedCount;
          }}
          onReviewGame={(g) => setWorkspace({ kind: 'analysis', gameId: g.id })}
          onExportBackup={() => JSON.stringify(exportBackupPayload(), null, 2)}
          onImportBackup={(json) => {
            const res = importBackupPayload(json);
            if (res.ok) {
              setGames(loadGames());
              setAccount(loadAccount());
              setPreferences(loadPreferences());
            }
            return res;
          }}
          onBackHome={() => setWorkspace({ kind: 'tab', tab: 'home' })}
        />
      );
    }

    if (workspace.kind === 'multiplayer') {
      return (
        <MultiplayerView
          initialRoomCode={workspace.roomCode}
          account={account}
          preferences={preferences}
          onSaveCompletedGame={handleSaveMultiplayerGame}
          onBackHome={() => setWorkspace({ kind: 'tab', tab: 'home' })}
        />
      );
    }

    switch (workspace.tab) {
      case 'puzzles':
        return (
          <PuzzlesView
            account={account}
            preferences={preferences}
            onPuzzleSolved={handlePuzzleSolved}
            onPuzzleFailed={handlePuzzleFailed}
          />
        );
      case 'learn':
        return (
          <LearnView
            account={account}
            preferences={preferences}
            onCompleteLesson={handleCompleteLesson}
          />
        );
      case 'watch':
        return (
          <WatchView
            preferences={preferences}
            onAnalyzeInWorkbench={(pgn) => setWorkspace({ kind: 'analysis', pgn })}
          />
        );
      case 'more':
        return (
          <MoreView
            account={account}
            preferences={preferences}
            games={games}
            onUpdateAccount={updateAccount}
            onUpdatePreferences={updatePreferences}
            onOpenHistory={() => setWorkspace({ kind: 'history' })}
            onOpenMultiplayer={() => setWorkspace({ kind: 'multiplayer' })}
          />
        );
      case 'home':
      default:
        return (
          <HomeView
            account={account}
            recentGames={games}
            onNavigate={setWorkspace}
            onImportPgnText={(pgn) => setWorkspace({ kind: 'analysis', pgn })}
          />
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#141413] text-[#F4F4F1] flex flex-col">
      {/* Compact Desktop / Mobile Top Header (3-zone contract) */}
      <header className="sticky top-0 z-30 bg-[#141413]/95 backdrop-blur-md border-b border-[#252522]">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setWorkspace({ kind: 'tab', tab: 'home' })}
            className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#F4F4F1] whitespace-nowrap shrink-0"
          >
            <Crown className="w-5 h-5 text-[#84CC16]" />
            <span>Chess Master</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#A1A19A]">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspace({ kind: 'tab', tab: item.id })}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 ${
                  workspace.kind === 'tab' && workspace.tab === item.id
                    ? 'text-[#84CC16] font-semibold'
                    : 'hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setWorkspace({ kind: 'play', mode: 'bot' })}
              className="rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] text-white px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 min-h-[36px]"
            >
              Play Now
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 pt-4 pb-20 md:pb-8">
        {renderMainContent()}
      </main>

      <OfflineIndicator />

      {/* 5-Section Mobile Bottom Navigation */}
      <nav
        aria-label="Primary navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#181816]/95 backdrop-blur-md border-t border-[#282824] pb-safe"
      >
        <div className="grid grid-cols-5 h-15 items-center">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              workspace.kind === 'tab'
                ? workspace.tab === item.id
                : activeBottomTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setWorkspace({ kind: 'tab', tab: item.id })}
                className={`flex flex-col items-center justify-center h-full min-h-[44px] ${
                  isActive ? 'text-[#84CC16]' : 'text-[#9B9B93] hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5" />
                <span className="text-[10px] font-medium mt-0.5">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
