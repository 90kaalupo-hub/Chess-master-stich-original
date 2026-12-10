import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Download,
  FileUp,
  Search,
  Star,
  Trash2,
} from 'lucide-react';
import type { GameRecord } from '../chess/types';

interface HistoryViewProps {
  games: GameRecord[];
  onToggleFavorite: (gameId: string) => void;
  onDeleteGame: (gameId: string) => void;
  onClearNonFavorites: () => number;
  onReviewGame: (game: GameRecord) => void;
  onExportBackup: () => string;
  onImportBackup: (json: string) => { ok: boolean; error?: string; importedGames: number };
  onBackHome: () => void;
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  games,
  onToggleFavorite,
  onDeleteGame,
  onClearNonFavorites,
  onReviewGame,
  onExportBackup,
  onImportBackup,
  onBackHome,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'favorites' | 'analyzed' | 'bot' | 'multiplayer'>('all');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return games.filter((g) => {
      if (filter === 'favorites' && !g.isFavorite) return false;
      if (filter === 'analyzed' && !g.analysis) return false;
      if (filter === 'bot' && g.mode !== 'bot' && g.mode !== 'bot_vs_bot') return false;
      if (filter === 'multiplayer' && g.mode !== 'multiplayer') return false;

      if (!q) return true;
      return (
        g.whiteName.toLowerCase().includes(q) ||
        g.blackName.toLowerCase().includes(q) ||
        (g.openingName || '').toLowerCase().includes(q) ||
        g.result.includes(q)
      );
    });
  }, [games, query, filter]);

  const handleDownloadBackup = () => {
    const payload = onExportBackup();
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chess-master-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Backup JSON downloaded.');
    setTimeout(() => setStatusMsg(null), 2500);
  };

  const handleRestoreFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = onImportBackup(text);
    setStatusMsg(
      res.ok
        ? `Restored ${res.importedGames} game(s) safely while preserving existing favorites.`
        : res.error || 'Backup import failed.'
    );
    setTimeout(() => setStatusMsg(null), 4000);
  };

  const handleExportSinglePgn = (game: GameRecord) => {
    const blob = new Blob([game.pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${game.whiteName}_vs_${game.blackName}.pgn`.replace(/\s+/g, '_');
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="flex items-center gap-1.5 text-xs font-medium text-[#A1A19A] hover:text-white min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Home
        </button>
        <h1 className="text-lg font-semibold text-[#F4F4F1]">Game History & Backups</h1>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="flex items-center gap-1.5 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] border border-[#34342F] px-3 py-2 text-xs font-medium text-[#F4F4F1] min-h-[40px]"
          >
            <Download className="w-3.5 h-3.5 text-[#84CC16]" />
            Backup
          </button>
          <label className="flex items-center gap-1.5 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] border border-[#34342F] px-3 py-2 text-xs font-medium text-[#F4F4F1] min-h-[40px] cursor-pointer">
            <FileUp className="w-3.5 h-3.5 text-[#84CC16]" />
            Restore
            <input type="file" accept=".json" onChange={handleRestoreFile} className="sr-only" />
          </label>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-lg bg-[#232D22] border border-[#2E7D32] px-3 py-2 text-xs text-[#A3E635]">
          {statusMsg}
        </div>
      )}

      {/* Search & Filters */}
      <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3.5 space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#7D7D75] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search player, opening, or result..."
            className="w-full rounded-lg bg-[#141413] border border-[#30302C] pl-9 pr-3 py-2 text-xs text-white min-h-[40px]"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'favorites', label: 'Favorites' },
                { id: 'analyzed', label: 'Analyzed' },
                { id: 'bot', label: 'Bots' },
                { id: 'multiplayer', label: 'Online' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium min-h-[36px] ${
                  filter === tab.id
                    ? 'bg-[#2E7D32] text-white'
                    : 'bg-[#252522] text-[#A1A19A] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              const removed = onClearNonFavorites();
              setStatusMsg(
                `Removed ${removed} non-favorite game(s). All favorites were preserved.`
              );
              setTimeout(() => setStatusMsg(null), 3000);
            }}
            className="text-xs text-[#FCA5A5] hover:underline min-h-[36px]"
          >
            Clear non-favorites
          </button>
        </div>
      </div>

      {/* Game List */}
      {filtered.length === 0 ? (
        <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-8 text-center">
          <p className="text-sm font-medium text-[#F4F4F1]">No matching games</p>
          <p className="text-xs text-[#A1A19A] mt-1">
            Play against a bot, play online, or import a PGN to build your game archive.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((game) => (
            <div
              key={game.id}
              className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(game.id)}
                    className="p-1 rounded hover:bg-[#2A2A26] min-w-[32px] min-h-[32px] flex items-center justify-center"
                    aria-label={game.isFavorite ? 'Remove favorite' : 'Mark favorite'}
                  >
                    <Star
                      className={`w-4 h-4 ${
                        game.isFavorite ? 'text-[#FACC15] fill-[#FACC15]' : 'text-[#66665F]'
                      }`}
                    />
                  </button>
                  <p className="text-sm font-semibold text-[#F4F4F1] truncate">
                    {game.whiteName} vs {game.blackName}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A19A] mt-1 pl-9 tabular-nums">
                  <span className="font-mono font-semibold text-[#E5E5DF]">{game.result}</span>
                  <span>·</span>
                  <span>{game.timeControl}</span>
                  <span>·</span>
                  <span>{game.moveCount} moves</span>
                  <span>·</span>
                  <span>{new Date(game.createdAt).toLocaleDateString()}</span>
                  {game.openingName && (
                    <>
                      <span>·</span>
                      <span className="text-[#84CC16]">{game.openingName}</span>
                    </>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2 pl-9 sm:pl-0 shrink-0">
                <button
                  type="button"
                  onClick={() => onReviewGame(game)}
                  className="flex items-center gap-1.5 rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] px-3 py-2 text-xs font-semibold text-white min-h-[38px]"
                >
                  <Activity className="w-3.5 h-3.5" />
                  {game.analysis ? 'Review' : 'Analyze'}
                </button>
                <button
                  type="button"
                  onClick={() => handleExportSinglePgn(game)}
                  className="rounded-lg bg-[#252522] hover:bg-[#2F2F2B] p-2 text-[#A1A19A] hover:text-white min-h-[38px] min-w-[38px] flex items-center justify-center"
                  title="Export PGN"
                >
                  <Download className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteGame(game.id)}
                  className="rounded-lg bg-[#252522] hover:bg-[#3B2424] p-2 text-[#A1A19A] hover:text-[#FCA5A5] min-h-[38px] min-w-[38px] flex items-center justify-center"
                  title="Delete game"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
