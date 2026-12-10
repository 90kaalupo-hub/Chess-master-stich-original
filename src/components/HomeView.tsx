import React, { useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Bot,
  ChevronRight,
  Clock,
  Crown,
  Eye,
  FileUp,
  History,
  Play,
  Puzzle,
  Swords,
  Users,
} from 'lucide-react';
import type { ActiveWorkspace, GameRecord, UserAccount } from '../chess/types';
import { isProvisionalRating } from '../chess/rating/elo';
import { parsePgnGames } from '../chess/pgn/pgnTools';
import { PWAInstallButton } from './PWAHelpers';

interface HomeViewProps {
  account: UserAccount;
  recentGames: GameRecord[];
  onNavigate: (ws: ActiveWorkspace) => void;
  onImportPgnText: (pgn: string) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  account,
  recentGames,
  onNavigate,
  onImportPgnText,
}) => {
  const [showPgnModal, setShowPgnModal] = useState(false);
  const [pgnInput, setPgnInput] = useState('');
  const [pgnError, setPgnError] = useState<string | null>(null);

  const latestGame = recentGames[0];
  const provisional = isProvisionalRating(account.humanGamesPlayed);

  const handlePgnSubmit = () => {
    const parsed = parsePgnGames(pgnInput);
    if (parsed.games.length === 0) {
      setPgnError(parsed.errors[0] || 'Could not parse PGN.');
      return;
    }
    setPgnError(null);
    setShowPgnModal(false);
    onImportPgnText(pgnInput);
    setPgnInput('');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setPgnInput(text);
    setPgnError(null);
  };

  const featureCards: Array<{
    id: string;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    onClick: () => void;
  }> = [
    {
      id: 'bots',
      title: 'Play Bots',
      subtitle: '12 calibrated personalities',
      icon: <Bot className="w-5 h-5 text-[#84CC16]" />,
      onClick: () => onNavigate({ kind: 'play', mode: 'bot' }),
    },
    {
      id: 'analysis',
      title: 'Game Analysis',
      subtitle: 'Local Stockfish WASM',
      icon: <Activity className="w-5 h-5 text-[#84CC16]" />,
      onClick: () => onNavigate({ kind: 'analysis' }),
    },
    {
      id: 'puzzles',
      title: 'Tactical Puzzles',
      subtitle: '11 themes & Puzzle Rush',
      icon: <Puzzle className="w-5 h-5 text-[#84CC16]" />,
      onClick: () => onNavigate({ kind: 'tab', tab: 'puzzles' }),
    },
    {
      id: 'multiplayer',
      title: 'Online Play',
      subtitle: 'Invite friends & live clocks',
      icon: <Users className="w-5 h-5 text-[#84CC16]" />,
      onClick: () => onNavigate({ kind: 'multiplayer' }),
    },
    {
      id: 'learn',
      title: 'Learn & Openings',
      subtitle: 'Interactive lessons & ECO',
      icon: <BookOpen className="w-5 h-5 text-[#84CC16]" />,
      onClick: () => onNavigate({ kind: 'tab', tab: 'learn' }),
    },
    {
      id: 'watch',
      title: 'Master Games',
      subtitle: 'Annotated classics',
      icon: <Eye className="w-5 h-5 text-[#84CC16]" />,
      onClick: () => onNavigate({ kind: 'tab', tab: 'watch' }),
    },
    {
      id: 'history',
      title: 'Game History',
      subtitle: `${recentGames.length} saved games`,
      icon: <History className="w-5 h-5 text-[#84CC16]" />,
      onClick: () => onNavigate({ kind: 'history' }),
    },
  ];

  return (
    <div className="space-y-6 pb-8">
      {/* Profile & Rating Summary */}
      <section className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[#262B24] border border-[#2E7D32]/60 flex items-center justify-center shrink-0">
              <Crown className="w-6 h-6 text-[#84CC16]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-semibold text-[#F4F4F1] truncate">{account.displayName}</h1>
                {account.isPremium && (
                  <span className="text-xs font-medium text-[#84CC16]">· Plus</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A19A] mt-0.5 tabular-nums">
                <span>
                  Rating <strong className="text-[#F4F4F1]">{account.rating}</strong>
                  {provisional ? ' (Provisional)' : ''}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Puzzles <strong className="text-[#F4F4F1]">{account.puzzleRating}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>{account.isGuest ? 'Guest Mode' : 'Synced'}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => setShowPgnModal(true)}
              className="flex items-center gap-2 rounded-lg bg-[#262623] hover:bg-[#30302C] border border-[#353530] px-3.5 py-2 text-xs font-medium text-[#F4F4F1] min-h-[40px] whitespace-nowrap shrink-0"
            >
              <FileUp className="w-4 h-4 text-[#84CC16]" />
              Import PGN
            </button>
          </div>
        </div>
      </section>

      {/* Primary Play Anchor + Continue Game */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 rounded-xl bg-[#1D241C] border border-[#2E7D32]/50 p-5 flex flex-col justify-between">
          <div>
            <p className="text-xs font-medium text-[#A3E635]">Ready to play</p>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#F4F4F1] mt-1 tracking-tight">
              Play, Analyze, and Improve Every Move
            </h2>
            <p className="text-sm text-[#B8BEB4] mt-2 max-w-xl leading-relaxed">
              Challenge 12 calibrated bots, play friends with live clocks, or run local Stockfish 19 analysis completely offline.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 mt-5">
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'play', mode: 'bot' })}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] text-white px-5 py-3 text-sm font-semibold transition-colors min-h-[46px] whitespace-nowrap"
            >
              <Play className="w-4 h-4 fill-current" />
              Play Chess
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'multiplayer' })}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#252522] hover:bg-[#2E2E2A] border border-[#383832] text-[#F4F4F1] px-4 py-3 text-sm font-medium transition-colors min-h-[46px] whitespace-nowrap"
            >
              <Swords className="w-4 h-4 text-[#84CC16]" />
              Play a Friend
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ kind: 'play', mode: 'local' })}
              className="flex items-center justify-center gap-2 rounded-lg bg-[#252522] hover:bg-[#2E2E2A] border border-[#383832] text-[#F4F4F1] px-4 py-3 text-sm font-medium transition-colors min-h-[46px] whitespace-nowrap"
            >
              Pass & Play
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#A1A19A]">Continue Game or Review</span>
              <Clock className="w-4 h-4 text-[#A1A19A]" />
            </div>

            {latestGame ? (
              <div className="mt-3">
                <p className="text-base font-semibold text-[#F4F4F1] truncate">
                  {latestGame.whiteName} vs {latestGame.blackName}
                </p>
                <p className="text-xs text-[#A1A19A] mt-1 tabular-nums">
                  {latestGame.result === '*' ? 'In Progress' : latestGame.result} · {latestGame.moveCount} moves ·{' '}
                  {latestGame.timeControl}
                </p>
                {latestGame.openingName && (
                  <p className="text-xs text-[#84CC16] mt-1 truncate">{latestGame.openingName}</p>
                )}
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-sm font-medium text-[#F4F4F1]">No saved games yet</p>
                <p className="text-xs text-[#A1A19A] mt-1">
                  Start a game against a bot or import a PGN to review moves with Stockfish.
                </p>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 mt-4">
            {latestGame ? (
              <>
                {latestGame.result === '*' && (
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ kind: 'play', mode: 'resume', gameId: latestGame.id })
                    }
                    className="flex-1 rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] text-white px-3 py-2.5 text-xs font-semibold min-h-[42px]"
                  >
                    Resume Game
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onNavigate({ kind: 'analysis', gameId: latestGame.id })}
                  className="flex-1 rounded-lg bg-[#272724] hover:bg-[#31312D] border border-[#363631] text-[#F4F4F1] px-3 py-2.5 text-xs font-medium min-h-[42px]"
                >
                  Review Game
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onNavigate({ kind: 'analysis' })}
                className="w-full rounded-lg bg-[#272724] hover:bg-[#31312D] border border-[#363631] text-[#F4F4F1] px-3 py-2.5 text-xs font-medium min-h-[42px]"
              >
                Open Analysis Board
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Horizontal Feature Cards */}
      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-[#F4F4F1]">Explore Chess Master</h2>
          <button
            type="button"
            onClick={() => onNavigate({ kind: 'history' })}
            className="text-xs text-[#84CC16] hover:underline flex items-center gap-0.5 min-h-[36px]"
          >
            All history
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex gap-3 overflow-x-auto pb-2 snap-x">
          {featureCards.map((card) => (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className="snap-start shrink-0 w-44 sm:w-48 text-left rounded-xl bg-[#1D1D1B] hover:bg-[#242421] border border-[#2C2C28] hover:border-[#3A3A34] p-4 transition-colors flex flex-col justify-between min-h-[112px]"
            >
              <div className="w-9 h-9 rounded-lg bg-[#252A23] flex items-center justify-center">
                {card.icon}
              </div>
              <div className="mt-3">
                <p className="text-sm font-semibold text-[#F4F4F1]">{card.title}</p>
                <p className="text-xs text-[#A1A19A] mt-0.5 truncate">{card.subtitle}</p>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Membership Info Strip */}
      {!account.isPremium && (
        <section className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#252B23] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5 text-[#84CC16]" />
            </div>
            <div>
              <p className="text-sm font-semibold text-[#F4F4F1]">
                Free Tier · 3 Deep Game Reviews / Day
              </p>
              <p className="text-xs text-[#A1A19A]">
                Quick Analysis, Bots, Puzzles, and Online Play are free. Optional Plus removes ads and unlocks unlimited Deep Analysis.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ kind: 'tab', tab: 'more' })}
            className="rounded-lg bg-[#272724] hover:bg-[#31312D] border border-[#363631] px-4 py-2 text-xs font-medium text-[#F4F4F1] min-h-[40px] whitespace-nowrap"
          >
            Membership Options
          </button>
        </section>
      )}

      {/* PGN Import Modal */}
      {showPgnModal && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-[#1E1E1C] border border-[#34342F] p-5 shadow-2xl">
            <h3 className="text-base font-semibold text-[#F4F4F1]">Import PGN Game(s)</h3>
            <p className="text-xs text-[#A1A19A] mt-1">
              Paste single or multi-game PGN text, or upload a .pgn file to replay and analyze.
            </p>

            <div className="mt-3">
              <label className="inline-flex items-center gap-2 rounded-lg bg-[#272724] hover:bg-[#30302C] border border-[#363631] px-3 py-2 text-xs font-medium text-[#F4F4F1] cursor-pointer min-h-[40px]">
                <FileUp className="w-4 h-4 text-[#84CC16]" />
                <span>Choose .pgn file</span>
                <input type="file" accept=".pgn,.txt" onChange={handleFileUpload} className="sr-only" />
              </label>
            </div>

            <textarea
              value={pgnInput}
              onChange={(e) => setPgnInput(e.target.value)}
              rows={7}
              placeholder={'[Event "Casual Game"]\n1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ...'}
              className="mt-3 w-full rounded-lg bg-[#141413] border border-[#30302C] p-3 text-xs font-mono text-[#F4F4F1] placeholder:text-[#66665F] focus:outline-none focus:border-[#84CC16]"
            />

            {pgnError && (
              <p className="mt-2 text-xs text-[#F87171]" role="alert">
                {pgnError}
              </p>
            )}

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowPgnModal(false);
                  setPgnError(null);
                }}
                className="rounded-lg bg-[#272724] px-4 py-2 text-xs font-medium text-[#A1A19A] hover:text-white min-h-[40px]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handlePgnSubmit}
                className="rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
              >
                Load & Analyze
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
