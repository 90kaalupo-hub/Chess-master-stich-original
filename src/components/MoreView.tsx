import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Bug,
  Crown,
  History,
  Lock,
  Settings,
  ShieldCheck,
  User,
} from 'lucide-react';
import type { BoardThemeId, GameRecord, UserAccount, UserPreferences } from '../chess/types';
import { isProvisionalRating } from '../chess/rating/elo';
import { BOARD_THEMES } from './Chessboard';
import { PWAInstallButton } from './PWAHelpers';

interface MoreViewProps {
  account: UserAccount;
  preferences: UserPreferences;
  games: GameRecord[];
  onUpdateAccount: (patch: Partial<UserAccount>) => void;
  onUpdatePreferences: (patch: Partial<UserPreferences>) => void;
  onOpenHistory: () => void;
  onOpenMultiplayer: () => void;
}

export const MoreView: React.FC<MoreViewProps> = ({
  account,
  preferences,
  games,
  onUpdateAccount,
  onUpdatePreferences,
  onOpenHistory,
  onOpenMultiplayer,
}) => {
  const [section, setSection] = useState<'stats' | 'settings' | 'membership' | 'legal' | 'admin'>('stats');
  const [nameDraft, setNameDraft] = useState(account.displayName);
  const [chessComDraft, setChessComDraft] = useState(account.chessComUsername || '');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // Admin state (Bearer token stored ONLY in React memory)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [requiresClaim, setRequiresClaim] = useState<boolean>(false);
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminError, setAdminError] = useState<string | null>(null);
  const [adminMetrics, setAdminMetrics] = useState<{
    activeRooms: number;
    onlinePlayers: number;
    entitlementRecords: Array<{ uid: string; displayName: string; isPremium: boolean; adFree: boolean }>;
  } | null>(null);
  const [targetUid, setTargetUid] = useState(account.uid);
  const [targetPremium, setTargetPremium] = useState(true);

  // Bug report state
  const [bugCat, setBugCat] = useState('Gameplay');
  const [bugDesc, setBugDesc] = useState('');

  useEffect(() => {
    if (section === 'admin') {
      fetch('/api/admin/status')
        .then((r) => r.json())
        .then((d: { requiresFirstRunClaim?: boolean }) => {
          setRequiresClaim(Boolean(d.requiresFirstRunClaim));
        })
        .catch(() => undefined);
    }
  }, [section]);

  const stats = useMemo(() => {
    let wins = 0;
    let losses = 0;
    let draws = 0;
    const openingCounts = new Map<string, number>();

    for (const g of games) {
      if (g.result === '1/2-1/2') draws++;
      else if (g.result === '1-0' || g.result === '0-1') {
        const userWon =
          (g.result === '1-0' && g.userColor === 'w') ||
          (g.result === '0-1' && g.userColor === 'b');
        if (g.userColor) {
          if (userWon) wins++;
          else losses++;
        }
      }
      if (g.openingName) {
        openingCounts.set(g.openingName, (openingCounts.get(g.openingName) || 0) + 1);
      }
    }

    const topOpenings = Array.from(openingCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4);

    return { total: games.length, wins, losses, draws, topOpenings };
  }, [games]);

  const handleAdminAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminError(null);
    const endpoint = requiresClaim ? '/api/admin/claim' : '/api/admin/login';
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ passcode: adminPasscode }),
    });
    const data = (await resp.json().catch(() => ({}))) as { token?: string; error?: string };
    if (!resp.ok || !data.token) {
      setAdminError(data.error || 'Authentication failed.');
      return;
    }
    setAdminToken(data.token);
    setAdminPasscode('');
    setRequiresClaim(false);
    fetchAdminMetrics(data.token);
  };

  const fetchAdminMetrics = async (token: string) => {
    const resp = await fetch('/api/admin/metrics', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (resp.ok) {
      const m = await resp.json();
      setAdminMetrics(m);
    }
  };

  const handleAdminEntitlement = async (grant: boolean) => {
    if (!adminToken) return;
    const resp = await fetch('/api/admin/entitlements', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        uid: targetUid,
        displayName: targetUid === account.uid ? account.displayName : targetUid,
        isPremium: grant && targetPremium,
        adFree: grant,
      }),
    });
    if (resp.ok) {
      if (targetUid === account.uid) {
        onUpdateAccount({ isPremium: grant && targetPremium, adFree: grant });
      }
      fetchAdminMetrics(adminToken);
      setStatusBanner(grant ? 'Entitlement granted.' : 'Entitlement revoked.');
    }
  };

  const submitBugReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bugDesc.trim()) return;
    await fetch('/api/bug-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: bugCat, description: bugDesc }),
    }).catch(() => undefined);
    setBugDesc('');
    setStatusBanner('Feedback recorded. Thank you for helping improve Chess Master.');
    setTimeout(() => setStatusBanner(null), 3000);
  };

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-[#F4F4F1]">Profile, Stats & Settings</h1>
        <div className="flex gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onOpenHistory}
            className="flex items-center gap-1.5 rounded-lg bg-[#252522] border border-[#34342F] px-3 py-2 text-xs font-medium text-[#F4F4F1] min-h-[40px]"
          >
            <History className="w-3.5 h-3.5 text-[#84CC16]" />
            History
          </button>
        </div>
      </div>

      {statusBanner && (
        <div className="rounded-lg bg-[#232D22] border border-[#2E7D32] px-3 py-2 text-xs text-[#A3E635]">
          {statusBanner}
        </div>
      )}

      {/* Sub-navigation */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'stats', label: 'Stats & Profile', icon: BarChart3 },
            { id: 'settings', label: 'Preferences', icon: Settings },
            { id: 'membership', label: 'Membership', icon: Crown },
            { id: 'legal', label: 'Privacy & Licenses', icon: ShieldCheck },
            { id: 'admin', label: 'Admin', icon: Lock },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSection(tab.id)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 min-h-[40px] ${
                section === tab.id
                  ? 'bg-[#2E7D32] text-white'
                  : 'bg-[#1D1D1B] border border-[#2C2C28] text-[#A1A19A] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {section === 'stats' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F4F1]">
              <User className="w-4 h-4 text-[#84CC16]" />
              <span>Player Account</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs text-[#A1A19A] block mb-1">Display Name</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nameDraft}
                    onChange={(e) => setNameDraft(e.target.value)}
                    className="flex-1 rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateAccount({ displayName: nameDraft.trim() || 'Guest Player' });
                      setStatusBanner('Profile name updated.');
                      setTimeout(() => setStatusBanner(null), 2000);
                    }}
                    className="rounded-lg bg-[#2E7D32] px-3 py-2 text-xs font-semibold text-white min-h-[40px]"
                  >
                    Save
                  </button>
                </div>
              </div>
              <div>
                <label className="text-xs text-[#A1A19A] block mb-1">
                  Chess.com Public Username (Optional)
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={chessComDraft}
                    onChange={(e) => setChessComDraft(e.target.value)}
                    placeholder="e.g. magnuscarlsen"
                    className="flex-1 rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[40px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateAccount({ chessComUsername: chessComDraft.trim() });
                      setStatusBanner('Chess.com public username saved for quick import.');
                      setTimeout(() => setStatusBanner(null), 2000);
                    }}
                    className="rounded-lg bg-[#252522] border border-[#34342F] px-3 py-2 text-xs text-white min-h-[40px]"
                  >
                    Link
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3.5">
              <span className="text-xs text-[#A1A19A]">Human Rating</span>
              <p className="text-xl font-bold font-mono text-[#F4F4F1] mt-1">{account.rating}</p>
              <span className="text-[11px] text-[#84CC16]">
                {isProvisionalRating(account.humanGamesPlayed)
                  ? `Provisional (${account.humanGamesPlayed}/20)`
                  : 'Established'}
              </span>
            </div>
            <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3.5">
              <span className="text-xs text-[#A1A19A]">Record (W/L/D)</span>
              <p className="text-xl font-bold font-mono text-[#F4F4F1] mt-1">
                {stats.wins}/{stats.losses}/{stats.draws}
              </p>
              <span className="text-[11px] text-[#A1A19A]">{stats.total} saved games</span>
            </div>
            <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3.5">
              <span className="text-xs text-[#A1A19A]">Puzzle Rating</span>
              <p className="text-xl font-bold font-mono text-[#F4F4F1] mt-1">{account.puzzleRating}</p>
              <span className="text-[11px] text-[#A1A19A]">Best streak {account.bestPuzzleStreak}</span>
            </div>
            <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3.5">
              <span className="text-xs text-[#A1A19A]">Puzzle Rush</span>
              <p className="text-xl font-bold font-mono text-[#F4F4F1] mt-1">{account.puzzleRushBest}</p>
              <span className="text-[11px] text-[#A1A19A]">{account.completedLessonIds.length} lessons done</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-2">
            <h2 className="text-sm font-semibold text-[#F4F4F1]">Rating & Fair-Play Policy</h2>
            <p className="text-xs text-[#A1A19A] leading-relaxed">
              Your official rating updates exclusively from rated human-vs-human games (K=40 during your first 20 games, then K=20). Playing offline bots never alters your human rating.
            </p>
            <button
              type="button"
              onClick={onOpenMultiplayer}
              className="mt-1 rounded-lg bg-[#252522] border border-[#34342F] px-3 py-2 text-xs font-medium text-[#84CC16]"
            >
              Play Rated Online Match
            </button>
          </div>
        </div>
      )}

      {section === 'settings' && (
        <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-4">
          <div>
            <label className="text-xs font-semibold text-[#F4F4F1] block mb-2">Board Theme</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => {
                const t = BOARD_THEMES[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onUpdatePreferences({ boardTheme: id })}
                    className={`rounded-lg p-2.5 border text-left ${
                      preferences.boardTheme === id
                        ? 'border-[#84CC16] bg-[#232D22]'
                        : 'border-[#2C2C28] bg-[#161614]'
                    }`}
                  >
                    <div className="flex gap-1 mb-1.5">
                      <span className="w-5 h-5 rounded-sm" style={{ backgroundColor: t.light }} />
                      <span className="w-5 h-5 rounded-sm" style={{ backgroundColor: t.dark }} />
                    </div>
                    <span className="text-xs font-medium text-[#F4F4F1]">{t.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 pt-2 border-t border-[#2B2B27]">
            {(
              [
                { key: 'soundEnabled', label: 'Sound effects (distinct checkmate, draw & capture audio)' },
                { key: 'showCoordinates', label: 'Show board rank & file coordinates' },
                { key: 'highlightLegalMoves', label: 'Highlight legal move indicators' },
                { key: 'confirmResignDraw', label: 'Require confirmation before resigning or offering draw' },
                { key: 'autoQueen', label: 'Auto-promote pawns to Queen (off shows 4-piece picker)' },
              ] as const
            ).map((item) => (
              <label key={item.key} className="flex items-center justify-between gap-3 text-xs text-[#E5E5DF] cursor-pointer py-1">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={preferences[item.key]}
                  onChange={(e) => onUpdatePreferences({ [item.key]: e.target.checked })}
                  className="w-4 h-4 accent-[#2E7D32]"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {section === 'membership' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-2">
            <span className="text-xs font-medium text-[#A1A19A]">Free Tier</span>
            <h2 className="text-lg font-bold text-[#F4F4F1]">₹0 / Forever</h2>
            <ul className="text-xs text-[#B8BEB4] space-y-1.5 list-disc pl-4">
              <li>Unlimited Quick Analysis (Depth 9)</li>
              <li>3 Deep Game Reviews per day (+ up to 5 optional rewarded passes)</li>
              <li>All 12 offline bots, online multiplayer, puzzles, and lessons</li>
              <li>Local game history & JSON backups</li>
            </ul>
            <p className="text-xs text-[#84CC16] pt-2 tabular-nums">
              Today: {account.dailyDeepReviewsUsed} / {3 + account.dailyAdRewardedReviews} Deep Reviews used
            </p>
          </div>

          <div className="rounded-xl bg-[#1D241C] border border-[#2E7D32] p-4 space-y-3">
            <span className="text-xs font-medium text-[#84CC16]">Chess Master Plus (Test Proposal)</span>
            <h2 className="text-lg font-bold text-[#F4F4F1]">₹99/month · ₹49 Ad Removal</h2>
            <ul className="text-xs text-[#D5DBD2] space-y-1.5 list-disc pl-4">
              <li>Unlimited Deep Stockfish Analysis (Depth 16+)</li>
              <li>Ad-free experience across all screens</li>
              <li>Extended statistics and priority cloud backup</li>
            </ul>
            <p className="text-[11px] text-[#A1A19A]">
              Billing integration is in preview; test entitlements can be managed via the Admin panel.
            </p>
          </div>
        </div>
      )}

      {section === 'legal' && (
        <div className="space-y-4">
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3 text-xs text-[#B8BEB4] leading-relaxed">
            <h2 className="text-sm font-semibold text-[#F4F4F1]">Privacy Policy & Terms</h2>
            <p>
              Chess Master stores your games, preferences, and puzzle progress locally on your device so you can play and analyze offline. No passwords are ever collected for third-party chess sites, and online multiplayer rooms expose only your chosen display name and rating.
            </p>
            <h3 className="text-xs font-semibold text-[#F4F4F1] pt-1">Open-Source Licenses</h3>
            <p>
              Stockfish WASM engine is licensed under GNU GPL v3 (license included in /stockfish/Copying.txt). Chess rules powered by chess.js (BSD-2-Clause), UI by React & Lucide (MIT/ISC).
            </p>
          </div>

          <form onSubmit={submitBugReport} className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#F4F4F1]">
              <Bug className="w-4 h-4 text-[#84CC16]" />
              <span>Report a Bug or Issue</span>
            </div>
            <select
              value={bugCat}
              onChange={(e) => setBugCat(e.target.value)}
              className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[40px]"
            >
              <option>Gameplay</option>
              <option>Stockfish Analysis</option>
              <option>Multiplayer</option>
              <option>Layout / Mobile</option>
            </select>
            <textarea
              value={bugDesc}
              onChange={(e) => setBugDesc(e.target.value)}
              rows={3}
              placeholder="Describe what happened..."
              className="w-full rounded-lg bg-[#141413] border border-[#30302C] p-2.5 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
            >
              Submit Report
            </button>
          </form>
        </div>
      )}

      {section === 'admin' && (
        <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-4">
          {!adminToken ? (
            <form onSubmit={handleAdminAuth} className="space-y-3 max-w-sm">
              <h2 className="text-sm font-semibold text-[#F4F4F1]">
                {requiresClaim ? 'First-Run Admin Setup' : 'Administrator Sign-In'}
              </h2>
              <p className="text-xs text-[#A1A19A]">
                {requiresClaim
                  ? 'No ADMIN_PASSCODE secret is set yet. Choose an initial admin passcode (min 6 characters) to lock and protect entitlement controls.'
                  : 'Enter your server-verified administrator passcode.'}
              </p>
              <input
                type="password"
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Admin passcode"
                className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[40px]"
              />
              {adminError && <p className="text-xs text-[#F87171]">{adminError}</p>}
              <button
                type="submit"
                className="rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
              >
                {requiresClaim ? 'Claim Admin Access' : 'Sign In'}
              </button>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#F4F4F1]">Operations & Entitlements</h2>
                <button
                  type="button"
                  onClick={() => setAdminToken(null)}
                  className="text-xs text-[#A1A19A] hover:text-white"
                >
                  Sign Out
                </button>
              </div>

              {adminMetrics && (
                <div className="grid grid-cols-2 gap-3 text-xs tabular-nums">
                  <div className="rounded-lg bg-[#161614] border border-[#2B2B27] p-3">
                    <span className="text-[#A1A19A]">Open Rooms</span>
                    <p className="text-lg font-bold font-mono text-white">{adminMetrics.activeRooms}</p>
                  </div>
                  <div className="rounded-lg bg-[#161614] border border-[#2B2B27] p-3">
                    <span className="text-[#A1A19A]">Online Players</span>
                    <p className="text-lg font-bold font-mono text-white">{adminMetrics.onlinePlayers}</p>
                  </div>
                </div>
              )}

              <div className="space-y-2 pt-2 border-t border-[#2B2B27]">
                <label className="text-xs text-[#A1A19A] block">Target User ID (default: current account)</label>
                <input
                  type="text"
                  value={targetUid}
                  onChange={(e) => setTargetUid(e.target.value)}
                  className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs font-mono text-white min-h-[40px]"
                />
                <label className="flex items-center gap-2 text-xs text-[#E5E5DF]">
                  <input
                    type="checkbox"
                    checked={targetPremium}
                    onChange={(e) => setTargetPremium(e.target.checked)}
                    className="accent-[#2E7D32]"
                  />
                  Include Plus (Unlimited Deep Analysis)
                </label>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdminEntitlement(true)}
                    className="rounded-lg bg-[#2E7D32] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
                  >
                    Grant Entitlement
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAdminEntitlement(false)}
                    className="rounded-lg bg-[#7F1D1D] px-4 py-2 text-xs font-semibold text-white min-h-[40px]"
                  >
                    Revoke
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
