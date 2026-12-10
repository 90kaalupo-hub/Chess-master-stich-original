import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Chess } from 'chess.js';
import {
  Activity,
  ArrowLeft,
  Bot,
  ChevronLeft,
  ChevronRight,
  Download,
  FileUp,
  Globe,
  RotateCw,
  Save,
  Square,
} from 'lucide-react';
import type {
  AnalysisMode,
  EngineEval,
  GameAnalysis,
  GameRecord,
  MoveClassification,
  PieceColor,
  UserAccount,
  UserPreferences,
} from '../chess/types';
import { parsePgnGames, uciToSan, type ParsedPgnGame } from '../chess/pgn/pgnTools';
import { identifyOpening } from '../chess/openings/openingBook';
import { ANALYSIS_PRESETS, stockfishService } from '../chess/engine/stockfishService';
import { analyzeGame } from '../chess/engine/gameAnalyzer';
import { CLASSIFICATION_META, formatEvalDisplay } from '../chess/engine/classification';
import { fetchChessComPublicGames } from '../storage/chessComApi';
import { Chessboard } from './Chessboard';
import { EvalBar } from './EvalBar';
import { EvalGraph } from './EvalGraph';

const SAMPLE_PGN = `[Event "Opera Game"]
[White "Paul Morphy"]
[Black "Duke Karl / Count Isouard"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`;

interface AnalysisViewProps {
  initialGame?: GameRecord;
  initialPgn?: string;
  preferences: UserPreferences;
  account: UserAccount;
  onConsumeDeepReview: () => boolean;
  onGrantAdRewardReview: () => void;
  onSaveGame: (game: GameRecord) => void;
  onContinueVsBot: (fen: string) => void;
  onBackHome: () => void;
}

export const AnalysisView: React.FC<AnalysisViewProps> = ({
  initialGame,
  initialPgn,
  preferences,
  account,
  onConsumeDeepReview,
  onGrantAdRewardReview,
  onSaveGame,
  onContinueVsBot,
  onBackHome,
}) => {
  const [rawPgnText, setRawPgnText] = useState<string>(
    initialGame?.pgn || initialPgn || SAMPLE_PGN
  );
  const [parsedList, setParsedList] = useState<ParsedPgnGame[]>([]);
  const [selectedParsedIdx, setSelectedParsedIdx] = useState<number>(0);
  const [parseErrors, setParseErrors] = useState<string[]>([]);

  const [selectedPly, setSelectedPly] = useState<number>(0);
  const [orientation, setOrientation] = useState<PieceColor>(initialGame?.userColor || 'w');
  const [perspective, setPerspective] = useState<PieceColor>('w');
  const [mode, setMode] = useState<AnalysisMode>(preferences.defaultAnalysisMode);

  const [analysis, setAnalysis] = useState<GameAnalysis | undefined>(initialGame?.analysis);
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({ done: 0, total: 0 });
  const [livePositionEval, setLivePositionEval] = useState<EngineEval | null>(null);
  const [showImportPanel, setShowImportPanel] = useState<boolean>(false);

  // Chess.com Public Importer
  const [chessComUser, setChessComUser] = useState<string>(account.chessComUsername || '');
  const [chessComGames, setChessComGames] = useState<GameRecord[]>([]);
  const [chessComLoading, setChessComLoading] = useState<boolean>(false);
  const [chessComError, setChessComError] = useState<string | null>(null);

  const [reviewLimitMsg, setReviewLimitMsg] = useState<string | null>(null);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const res = parsePgnGames(rawPgnText);
    setParsedList(res.games);
    setParseErrors(res.errors);
    setSelectedParsedIdx(0);
    if (res.games[0]) {
      setSelectedPly(res.games[0].movesSan.length);
    }
  }, [rawPgnText]);

  const activeGame = parsedList[selectedParsedIdx] || null;
  const currentFen = activeGame
    ? activeGame.fens[Math.min(selectedPly, activeGame.fens.length - 1)]
    : new Chess().fen();

  const openingInfo = useMemo(() => {
    if (!activeGame) return { eco: 'A00', name: 'Starting Position' };
    return identifyOpening(activeGame.movesSan);
  }, [activeGame]);

  const activeMoveAnalysis = useMemo(() => {
    if (!analysis || selectedPly === 0) return null;
    return analysis.moves[selectedPly - 1] || null;
  }, [analysis, selectedPly]);

  // Evaluate single position quickly whenever user browses moves without full review
  useEffect(() => {
    if (activeMoveAnalysis) {
      setLivePositionEval(activeMoveAnalysis.evalAfter);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      stockfishService
        .evaluatePosition(currentFen, { depth: 8, movetimeMs: 160 })
        .then((ev) => {
          if (!cancelled) setLivePositionEval(ev);
        })
        .catch(() => undefined);
    }, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [currentFen, activeMoveAnalysis]);

  const runAnalysis = async (chosenMode: AnalysisMode) => {
    if (!activeGame) return;
    if (chosenMode === 'deep') {
      const allowed = onConsumeDeepReview();
      if (!allowed) {
        setReviewLimitMsg(
          'Daily free Deep Review limit reached (3/day). Watch an optional rewarded pass or upgrade to Plus for unlimited Deep Analysis.'
        );
        return;
      }
    }
    setReviewLimitMsg(null);
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setAnalyzing(true);
    setProgress({ done: 0, total: activeGame.movesSan.length });

    try {
      const result = await analyzeGame({
        pgn: activeGame.pgn,
        initialFen: activeGame.headers.FEN,
        mode: chosenMode,
        signal: controller.signal,
        onProgress: (done, total) => setProgress({ done, total }),
      });
      setAnalysis(result);
    } catch {
      // Cancelled cleanly
    } finally {
      setAnalyzing(false);
    }
  };

  const cancelAnalysis = () => {
    abortRef.current?.abort();
    stockfishService.cancelCurrent();
    setAnalyzing(false);
  };

  const handleSaveToHistory = () => {
    if (!activeGame) return;
    const record: GameRecord = {
      id: initialGame?.id || `analyzed_${Date.now()}`,
      createdAt: initialGame?.createdAt || Date.now(),
      updatedAt: Date.now(),
      mode: initialGame?.mode || 'imported',
      whiteName: activeGame.headers.White || 'White',
      blackName: activeGame.headers.Black || 'Black',
      userColor: initialGame?.userColor,
      result: activeGame.result,
      termination: activeGame.headers.Termination || activeGame.result,
      timeControl: activeGame.headers.TimeControl || 'Standard',
      pgn: activeGame.pgn,
      initialFen: activeGame.headers.FEN,
      finalFen: activeGame.finalFen,
      moveCount: Math.ceil(activeGame.movesSan.length / 2),
      openingEco: analysis?.openingEco || openingInfo.eco,
      openingName: analysis?.openingName || openingInfo.name,
      isFavorite: initialGame?.isFavorite || false,
      analysis,
    };
    onSaveGame(record);
    setSavedBanner('Saved game & analysis to History.');
    setTimeout(() => setSavedBanner(null), 2500);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setAnalysis(undefined);
    setRawPgnText(text);
    setShowImportPanel(false);
  };

  const handleFetchChessCom = async () => {
    setChessComLoading(true);
    setChessComError(null);
    const res = await fetchChessComPublicGames(chessComUser, 12);
    setChessComLoading(false);
    if (res.error) {
      setChessComError(res.error);
    } else {
      setChessComGames(res.games);
    }
  };

  const lastMoveHighlight = useMemo(() => {
    if (!activeGame || selectedPly === 0) return null;
    const uci = activeGame.movesUci[selectedPly - 1];
    if (!uci || uci.length < 4) return null;
    return { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  }, [activeGame, selectedPly]);

  const bestMoveArrow = useMemo(() => {
    const uci = activeMoveAnalysis?.bestMoveUci || livePositionEval?.bestMove;
    if (!uci || uci.length < 4) return null;
    return { from: uci.slice(0, 2), to: uci.slice(2, 4) };
  }, [activeMoveAnalysis, livePositionEval]);

  const pvLineSan = useMemo(() => {
    const ev = activeMoveAnalysis?.evalBefore || livePositionEval;
    if (!ev || ev.pv.length === 0) return '';
    const fenToUse = activeMoveAnalysis ? activeMoveAnalysis.fenBefore : currentFen;
    const c = new Chess(fenToUse);
    const out: string[] = [];
    for (const uci of ev.pv.slice(0, 5)) {
      const san = uciToSan(c.fen(), uci);
      if (!san) break;
      try {
        c.move(san);
        out.push(san);
      } catch {
        break;
      }
    }
    return out.join(' ');
  }, [activeMoveAnalysis, livePositionEval, currentFen]);

  const exportPgnFile = () => {
    if (!activeGame) return;
    const blob = new Blob([activeGame.pgn], { type: 'application/x-chess-pgn' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `chess-master-game-${Date.now()}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxRewardedReached =
    account.dailyAdRewardedReviews >= 5;

  return (
    <div className="space-y-4 pb-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBackHome}
          className="flex items-center gap-1.5 text-xs font-medium text-[#A1A19A] hover:text-white min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Home
        </button>
        <div className="text-center">
          <h1 className="text-base font-semibold text-[#F4F4F1]">Stockfish Game Analysis</h1>
          <p className="text-[11px] text-[#A1A19A]">
            {openingInfo.eco} · {analysis?.openingName || openingInfo.name}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImportPanel((v) => !v)}
            className="flex items-center gap-1.5 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] border border-[#34342F] px-3 py-2 text-xs font-medium text-[#F4F4F1] min-h-[40px]"
          >
            <FileUp className="w-3.5 h-3.5 text-[#84CC16]" />
            Import
          </button>
          <button
            type="button"
            onClick={handleSaveToHistory}
            className="flex items-center gap-1.5 rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] px-3 py-2 text-xs font-semibold text-white min-h-[40px]"
          >
            <Save className="w-3.5 h-3.5" />
            Save
          </button>
        </div>
      </div>

      {savedBanner && (
        <div className="rounded-lg bg-[#232D22] border border-[#2E7D32] px-3 py-2 text-xs text-[#A3E635]">
          {savedBanner}
        </div>
      )}

      {/* Collapsible Import Panel (PGN + Chess.com public archives) */}
      {showImportPanel && (
        <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#F4F4F1]">Paste or Upload PGN</span>
                <label className="text-xs text-[#84CC16] cursor-pointer hover:underline">
                  Upload .pgn
                  <input type="file" accept=".pgn,.txt" onChange={handleFileUpload} className="sr-only" />
                </label>
              </div>
              <textarea
                value={rawPgnText}
                onChange={(e) => {
                  setAnalysis(undefined);
                  setRawPgnText(e.target.value);
                }}
                rows={5}
                className="w-full rounded-lg bg-[#141413] border border-[#30302C] p-2.5 text-xs font-mono text-[#F4F4F1]"
              />
              {parseErrors.length > 0 && (
                <div className="text-xs text-[#F87171] space-y-0.5">
                  {parseErrors.map((err, idx) => (
                    <p key={idx}>{err}</p>
                  ))}
                </div>
              )}
              {parsedList.length > 1 && (
                <div>
                  <label className="text-xs text-[#A1A19A] block mb-1">
                    Multi-Game PGN ({parsedList.length} games found)
                  </label>
                  <select
                    value={selectedParsedIdx}
                    onChange={(e) => {
                      const idx = Number(e.target.value);
                      setSelectedParsedIdx(idx);
                      setAnalysis(undefined);
                      setSelectedPly(parsedList[idx]?.movesSan.length || 0);
                    }}
                    className="w-full rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[40px]"
                  >
                    {parsedList.map((g, i) => (
                      <option key={i} value={i}>
                        Game {g.index}: {g.headers.White || 'White'} vs {g.headers.Black || 'Black'} ({g.result})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-2 border-t lg:border-t-0 lg:border-l border-[#2B2B27] pt-3 lg:pt-0 lg:pl-4">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#F4F4F1]">
                <Globe className="w-4 h-4 text-[#84CC16]" />
                <span>Import Public Chess.com Games</span>
              </div>
              <p className="text-[11px] text-[#A1A19A]">
                Uses the official Chess.com Published Data API for public games only. Never requires a password.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chessComUser}
                  onChange={(e) => setChessComUser(e.target.value)}
                  placeholder="Chess.com username (e.g. hikaru)"
                  className="flex-1 rounded-lg bg-[#141413] border border-[#30302C] px-3 py-2 text-xs text-white min-h-[40px]"
                />
                <button
                  type="button"
                  onClick={handleFetchChessCom}
                  disabled={chessComLoading}
                  className="rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] px-3.5 py-2 text-xs font-semibold text-white min-h-[40px] whitespace-nowrap"
                >
                  {chessComLoading ? 'Loading...' : 'Fetch'}
                </button>
              </div>
              {chessComError && <p className="text-xs text-[#F87171]">{chessComError}</p>}
              {chessComGames.length > 0 && (
                <div className="max-h-36 overflow-y-auto space-y-1.5">
                  {chessComGames.map((cg) => (
                    <button
                      key={cg.id}
                      type="button"
                      onClick={() => {
                        setAnalysis(undefined);
                        setRawPgnText(cg.pgn);
                        setShowImportPanel(false);
                      }}
                      className="w-full text-left rounded-lg bg-[#161614] hover:bg-[#232320] border border-[#2C2C28] px-3 py-2 text-xs"
                    >
                      <span className="font-medium text-[#F4F4F1]">
                        {cg.whiteName} ({cg.whiteRating}) vs {cg.blackName} ({cg.blackRating})
                      </span>
                      <span className="block text-[11px] text-[#A1A19A]">
                        {cg.result} · {cg.timeControl}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Main Analysis Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: Eval Bar + Chessboard + Transport */}
        <div className="lg:col-span-7 space-y-2.5 max-w-[600px] w-full mx-auto">
          <div className="flex items-stretch gap-2">
            <EvalBar evaluation={livePositionEval} orientation={orientation} />
            <div className="flex-1 min-w-0">
              <Chessboard
                fen={currentFen}
                orientation={orientation}
                interactive={false}
                theme={preferences.boardTheme}
                showCoordinates={preferences.showCoordinates}
                lastMove={lastMoveHighlight}
                bestMoveArrow={bestMoveArrow}
                moveBadge={
                  activeMoveAnalysis
                    ? {
                        square: activeMoveAnalysis.to,
                        classification: activeMoveAnalysis.classification,
                      }
                    : null
                }
                onMove={() => undefined}
              />
            </div>
          </div>

          {/* Navigation Controls */}
          <div className="flex items-center justify-between gap-2 rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setSelectedPly(0)}
                className="px-3 py-2 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] text-xs font-mono text-white min-h-[40px]"
              >
                |&lt;
              </button>
              <button
                type="button"
                onClick={() => setSelectedPly((p) => Math.max(0, p - 1))}
                className="px-3 py-2 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] text-white min-h-[40px]"
                aria-label="Previous move"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSelectedPly((p) =>
                    Math.min(activeGame?.movesSan.length || 0, p + 1)
                  )
                }
                className="px-3 py-2 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] text-white min-h-[40px]"
                aria-label="Next move"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setSelectedPly(activeGame?.movesSan.length || 0)}
                className="px-3 py-2 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] text-xs font-mono text-white min-h-[40px]"
              >
                &gt;|
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                className="flex items-center gap-1 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] px-3 py-2 text-xs text-[#E5E5DF] min-h-[40px]"
              >
                <RotateCw className="w-3.5 h-3.5" />
                Flip
              </button>
              <button
                type="button"
                onClick={() => onContinueVsBot(currentFen)}
                className="flex items-center gap-1 rounded-lg bg-[#252522] hover:bg-[#2F2F2B] px-3 py-2 text-xs text-[#84CC16] font-medium min-h-[40px]"
              >
                <Bot className="w-3.5 h-3.5" />
                vs Bot
              </button>
            </div>
          </div>
        </div>

        {/* Right: Engine Controls + Eval Graph + Review Summary + Move List */}
        <div className="lg:col-span-5 space-y-3">
          {/* Quick vs Deep Analysis Controls */}
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#84CC16]" />
                <span className="text-sm font-semibold text-[#F4F4F1]">Stockfish 19 Review</span>
              </div>
              <button
                type="button"
                onClick={() => setPerspective((p) => (p === 'w' ? 'b' : 'w'))}
                className="text-[11px] text-[#A1A19A] hover:text-white underline"
              >
                Graph: {perspective === 'w' ? 'White view' : 'Black view'}
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('quick')}
                disabled={analyzing}
                className={`p-2.5 rounded-lg border text-left transition-colors ${
                  mode === 'quick'
                    ? 'bg-[#232D22] border-[#84CC16]'
                    : 'bg-[#171715] border-[#2C2C28]'
                }`}
              >
                <span className="block text-xs font-semibold text-[#F4F4F1]">
                  {ANALYSIS_PRESETS.quick.label}
                </span>
                <span className="block text-[11px] text-[#A1A19A]">
                  Depth {ANALYSIS_PRESETS.quick.depth} · Free
                </span>
              </button>

              <button
                type="button"
                onClick={() => setMode('deep')}
                disabled={analyzing}
                className={`p-2.5 rounded-lg border text-left transition-colors ${
                  mode === 'deep'
                    ? 'bg-[#232D22] border-[#84CC16]'
                    : 'bg-[#171715] border-[#2C2C28]'
                }`}
              >
                <span className="block text-xs font-semibold text-[#F4F4F1]">
                  {ANALYSIS_PRESETS.deep.label}
                </span>
                <span className="block text-[11px] text-[#A1A19A]">
                  Depth {ANALYSIS_PRESETS.deep.depth} ·{' '}
                  {account.isPremium
                    ? 'Unlimited'
                    : `${Math.max(0, 3 + account.dailyAdRewardedReviews - account.dailyDeepReviewsUsed)} left today`}
                </span>
              </button>
            </div>

            {reviewLimitMsg && (
              <div className="rounded-lg bg-[#292216] border border-[#D97706]/50 p-3 text-xs text-[#FCD34D] space-y-2">
                <p>{reviewLimitMsg}</p>
                {!maxRewardedReached && (
                  <button
                    type="button"
                    onClick={() => {
                      onGrantAdRewardReview();
                      setReviewLimitMsg(null);
                    }}
                    className="rounded-md bg-[#2E7D32] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Claim +1 Bonus Deep Review ({account.dailyAdRewardedReviews}/5)
                  </button>
                )}
              </div>
            )}

            <div className="flex gap-2">
              {!analyzing ? (
                <button
                  type="button"
                  onClick={() => runAnalysis(mode)}
                  className="flex-1 rounded-lg bg-[#2E7D32] hover:bg-[#388E3C] text-white py-2.5 text-xs font-semibold min-h-[42px]"
                >
                  {analysis ? `Restart ${ANALYSIS_PRESETS[mode].label}` : `Run ${ANALYSIS_PRESETS[mode].label}`}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={cancelAnalysis}
                  className="flex-1 flex items-center justify-center gap-1.5 rounded-lg bg-[#991B1B] hover:bg-[#B91C1C] text-white py-2.5 text-xs font-semibold min-h-[42px]"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  Cancel ({progress.done}/{progress.total})
                </button>
              )}

              <button
                type="button"
                onClick={exportPgnFile}
                className="rounded-lg bg-[#252522] hover:bg-[#2F2F2B] border border-[#34342F] px-3 py-2.5 text-xs text-[#E5E5DF] min-h-[42px] flex items-center gap-1"
                title="Export PGN"
              >
                <Download className="w-3.5 h-3.5" />
                PGN
              </button>
            </div>

            {analyzing && progress.total > 0 && (
              <div className="w-full h-1.5 rounded-full bg-[#2A2A26] overflow-hidden">
                <div
                  style={{ width: `${Math.round((progress.done / progress.total) * 100)}%` }}
                  className="h-full bg-[#84CC16] transition-[width] duration-200"
                />
              </div>
            )}
          </div>

          {/* Evaluation Graph */}
          <EvalGraph
            moves={analysis?.moves || []}
            selectedPly={selectedPly}
            perspective={perspective}
            onSelectPly={(p) => setSelectedPly(p)}
          />

          {/* Accuracy & Summary Insights */}
          {analysis && (
            <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3 text-center">
                <div className="rounded-lg bg-[#161614] border border-[#2B2B27] p-2.5">
                  <span className="text-[11px] text-[#A1A19A] block">
                    {activeGame?.headers.White || 'White'} Accuracy
                  </span>
                  <span className="text-xl font-bold font-mono text-[#F4F4F1] tabular-nums">
                    {analysis.whiteAccuracy}%
                  </span>
                </div>
                <div className="rounded-lg bg-[#161614] border border-[#2B2B27] p-2.5">
                  <span className="text-[11px] text-[#A1A19A] block">
                    {activeGame?.headers.Black || 'Black'} Accuracy
                  </span>
                  <span className="text-xl font-bold font-mono text-[#F4F4F1] tabular-nums">
                    {analysis.blackAccuracy}%
                  </span>
                </div>
              </div>

              <p className="text-[11px] text-[#8E8E86]">
                Accuracy is an engine-based estimate of move precision ({analysis.mode} depth {analysis.depth}), not an official Elo rating.
              </p>

              {/* Classification Breakdown */}
              <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
                {(['brilliant', 'great', 'best', 'inaccuracy', 'mistake', 'blunder', 'miss'] as MoveClassification[]).map(
                  (cls) => {
                    const wCount = analysis.summary.whiteCounts[cls];
                    const bCount = analysis.summary.blackCounts[cls];
                    if (wCount === 0 && bCount === 0) return null;
                    const meta = CLASSIFICATION_META[cls];
                    return (
                      <div key={cls} className="flex items-center justify-between py-0.5 tabular-nums">
                        <span style={{ color: meta.color }} className="font-medium">
                          {meta.symbol} {meta.label}
                        </span>
                        <span className="font-mono text-[#E5E5DF]">
                          {wCount} / {bCount}
                        </span>
                      </div>
                    );
                  }
                )}
              </div>

              {analysis.summary.criticalMoments.length > 0 && (
                <div className="pt-2 border-t border-[#2A2A26]">
                  <span className="text-[11px] text-[#A1A19A] block mb-1.5">Critical Moments</span>
                  <div className="flex flex-wrap gap-1.5">
                    {analysis.summary.criticalMoments.slice(0, 8).map((ply) => {
                      const mv = analysis.moves[ply - 1];
                      if (!mv) return null;
                      return (
                        <button
                          key={ply}
                          type="button"
                          onClick={() => setSelectedPly(ply)}
                          className="px-2.5 py-1 rounded bg-[#252522] hover:bg-[#30302C] text-[11px] font-mono text-[#F4F4F1]"
                        >
                          {mv.moveNumber}
                          {mv.color === 'w' ? '.' : '...'} {mv.san} ({CLASSIFICATION_META[mv.classification].symbol})
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Current Position / Selected Move Details */}
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3.5 space-y-1.5">
            {activeMoveAnalysis ? (
              <>
                <div className="flex items-center justify-between">
                  <span
                    style={{ color: CLASSIFICATION_META[activeMoveAnalysis.classification].color }}
                    className="text-sm font-semibold"
                  >
                    {activeMoveAnalysis.moveNumber}
                    {activeMoveAnalysis.color === 'w' ? '.' : '...'} {activeMoveAnalysis.san} —{' '}
                    {CLASSIFICATION_META[activeMoveAnalysis.classification].label}
                  </span>
                  <span className="text-xs font-mono text-[#F4F4F1]">
                    {formatEvalDisplay(activeMoveAnalysis.evalAfter)}
                  </span>
                </div>
                <p className="text-xs text-[#A1A19A]">{activeMoveAnalysis.comment}</p>
                {activeMoveAnalysis.bestMoveSan &&
                  activeMoveAnalysis.bestMoveSan !== activeMoveAnalysis.san && (
                    <p className="text-xs text-[#84CC16]">
                      Best alternative: <strong className="font-mono">{activeMoveAnalysis.bestMoveSan}</strong>
                    </p>
                  )}
              </>
            ) : (
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#A1A19A]">Position Evaluation</span>
                <span className="font-mono font-semibold text-[#F4F4F1]">
                  {livePositionEval ? formatEvalDisplay(livePositionEval) : '...'}
                </span>
              </div>
            )}
            {pvLineSan && (
              <p className="text-[11px] font-mono text-[#8E8E86] truncate">PV: {pvLineSan}</p>
            )}
          </div>

          {/* Interactive Move List */}
          <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-3">
            <div className="max-h-48 overflow-y-auto grid grid-cols-[36px_1fr_1fr] gap-y-1 text-xs font-mono tabular-nums">
              {activeGame &&
                Array.from({ length: Math.ceil(activeGame.movesSan.length / 2) }).map((_, rowIdx) => {
                  const wIdx = rowIdx * 2;
                  const bIdx = rowIdx * 2 + 1;
                  const wAnalysis = analysis?.moves[wIdx];
                  const bAnalysis = analysis?.moves[bIdx];
                  return (
                    <React.Fragment key={rowIdx}>
                      <span className="text-[#7D7D75] py-1">{rowIdx + 1}.</span>
                      <button
                        type="button"
                        onClick={() => setSelectedPly(wIdx + 1)}
                        className={`text-left px-2 py-1 rounded flex items-center justify-between ${
                          selectedPly === wIdx + 1
                            ? 'bg-[#2E7D32] text-white font-semibold'
                            : 'text-[#E5E5DF] hover:bg-[#262623]'
                        }`}
                      >
                        <span>{activeGame.movesSan[wIdx]}</span>
                        {wAnalysis && (
                          <span
                            style={{ color: CLASSIFICATION_META[wAnalysis.classification].color }}
                            className="text-[10px]"
                          >
                            {CLASSIFICATION_META[wAnalysis.classification].symbol}
                          </span>
                        )}
                      </button>
                      {activeGame.movesSan[bIdx] ? (
                        <button
                          type="button"
                          onClick={() => setSelectedPly(bIdx + 1)}
                          className={`text-left px-2 py-1 rounded flex items-center justify-between ${
                            selectedPly === bIdx + 1
                              ? 'bg-[#2E7D32] text-white font-semibold'
                              : 'text-[#E5E5DF] hover:bg-[#262623]'
                          }`}
                        >
                          <span>{activeGame.movesSan[bIdx]}</span>
                          {bAnalysis && (
                            <span
                              style={{ color: CLASSIFICATION_META[bAnalysis.classification].color }}
                              className="text-[10px]"
                            >
                              {CLASSIFICATION_META[bAnalysis.classification].symbol}
                            </span>
                          )}
                        </button>
                      ) : (
                        <span />
                      )}
                    </React.Fragment>
                  );
                })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
