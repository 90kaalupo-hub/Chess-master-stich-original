import React, { useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import { BookOpen, CheckCircle2, Compass, RotateCcw } from 'lucide-react';
import type { LessonItem, PromotionPiece, UserAccount, UserPreferences } from '../chess/types';
import { LESSONS_CATALOG } from '../data/lessons';
import { WATCH_GAMES } from '../data/watchGames';
import { getBookContinuations, identifyOpening } from '../chess/openings/openingBook';
import { playChessSound } from '../audio/soundEffects';
import { Chessboard } from './Chessboard';

interface LearnViewProps {
  account: UserAccount;
  preferences: UserPreferences;
  onCompleteLesson: (lessonId: string) => void;
}

export const LearnView: React.FC<LearnViewProps> = ({
  account,
  preferences,
  onCompleteLesson,
}) => {
  const [subTab, setSubTab] = useState<'lessons' | 'explorer'>('lessons');
  const [activeLesson, setActiveLesson] = useState<LessonItem>(LESSONS_CATALOG[0]);
  const [exerciseIdx, setExerciseIdx] = useState(0);
  const [exerciseSolved, setExerciseSolved] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [showHint, setShowHint] = useState(false);

  // Opening Explorer state
  const [explorerMoves, setExplorerMoves] = useState<string[]>([]);

  const masterMoveLists = useMemo(() => {
    return WATCH_GAMES.map((wg) => {
      try {
        const c = new Chess();
        c.loadPgn(wg.pgn, { strict: false });
        return c.history();
      } catch {
        return [];
      }
    });
  }, []);

  const explorerChess = useMemo(() => {
    const c = new Chess();
    for (const san of explorerMoves) {
      try {
        c.move(san);
      } catch {
        break;
      }
    }
    return c;
  }, [explorerMoves]);

  const currentOpening = useMemo(() => identifyOpening(explorerMoves), [explorerMoves]);
  const explorerContinuations = useMemo(
    () => getBookContinuations(explorerMoves, masterMoveLists),
    [explorerMoves, masterMoveLists]
  );

  const activeExercise = activeLesson.exercises[exerciseIdx];

  const handleLessonSelect = (lesson: LessonItem) => {
    setActiveLesson(lesson);
    setExerciseIdx(0);
    setExerciseSolved(false);
    setFeedback(null);
    setShowHint(false);
  };

  const handleExerciseMove = (mv: { from: string; to: string; promotion?: PromotionPiece }) => {
    if (!activeExercise || exerciseSolved) return;
    const uci = `${mv.from}${mv.to}${mv.promotion || ''}`;
    if (activeExercise.expectedMoveUci.includes(uci)) {
      playChessSound('checkmate', preferences.soundEnabled);
      setExerciseSolved(true);
      setFeedback(activeExercise.successNote);
      if (exerciseIdx === activeLesson.exercises.length - 1) {
        onCompleteLesson(activeLesson.id);
      }
    } else {
      playChessSound('illegal', preferences.soundEnabled);
      setFeedback('Try a different move — review the lesson takeaways or tap Hint.');
    }
  };

  const handleExplorerMove = (mv: { from: string; to: string; promotion?: PromotionPiece }) => {
    const c = new Chess(explorerChess.fen());
    try {
      const played = c.move(mv);
      if (played) {
        playChessSound('move', preferences.soundEnabled);
        setExplorerMoves((prev) => [...prev, played.san]);
      }
    } catch {
      playChessSound('illegal', preferences.soundEnabled);
    }
  };

  const exerciseBoardFen = useMemo(() => {
    if (!activeExercise) return new Chess().fen();
    if (!exerciseSolved) return activeExercise.fen;
    const c = new Chess(activeExercise.fen);
    const uci = activeExercise.expectedMoveUci[0];
    try {
      c.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.length > 4 ? (uci[4] as PromotionPiece) : undefined,
      });
    } catch {
      // ignore
    }
    return c.fen();
  }, [activeExercise, exerciseSolved]);

  return (
    <div className="space-y-4 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-semibold text-[#F4F4F1]">Learn & Opening Explorer</h1>
          <p className="text-xs text-[#A1A19A] tabular-nums">
            {account.completedLessonIds.length} of {LESSONS_CATALOG.length} lessons completed
          </p>
        </div>

        <div className="flex gap-1 p-1 rounded-lg bg-[#1D1D1B] border border-[#2C2C28]">
          <button
            type="button"
            onClick={() => setSubTab('lessons')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium min-h-[36px] ${
              subTab === 'lessons' ? 'bg-[#2E7D32] text-white' : 'text-[#A1A19A] hover:text-white'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Lessons
          </button>
          <button
            type="button"
            onClick={() => setSubTab('explorer')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium min-h-[36px] ${
              subTab === 'explorer' ? 'bg-[#2E7D32] text-white' : 'text-[#A1A19A] hover:text-white'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Openings
          </button>
        </div>
      </div>

      {subTab === 'lessons' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Curriculum List */}
          <div className="lg:col-span-4 space-y-2">
            {LESSONS_CATALOG.map((lesson) => {
              const completed = account.completedLessonIds.includes(lesson.id);
              const selected = activeLesson.id === lesson.id;
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => handleLessonSelect(lesson)}
                  className={`w-full text-left rounded-xl p-3.5 border transition-colors ${
                    selected
                      ? 'bg-[#232D22] border-[#84CC16]'
                      : 'bg-[#1D1D1B] border-[#2C2C28] hover:border-[#3A3A34]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-[#84CC16]">{lesson.track}</span>
                    {completed && <CheckCircle2 className="w-4 h-4 text-[#84CC16] shrink-0" />}
                  </div>
                  <p className="text-sm font-semibold text-[#F4F4F1] mt-1">{lesson.title}</p>
                  <p className="text-[11px] text-[#A1A19A] mt-0.5">
                    {lesson.level} · {lesson.durationMinutes} min
                  </p>
                </button>
              );
            })}
          </div>

          {/* Interactive Lesson Workspace */}
          <div className="lg:col-span-8 grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-6 space-y-3">
              <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
                <h2 className="text-base font-semibold text-[#F4F4F1]">{activeLesson.title}</h2>
                <p className="text-xs text-[#B8BEB4] leading-relaxed">{activeLesson.summary}</p>
                <ul className="space-y-1.5 text-xs text-[#E5E5DF] list-disc pl-4">
                  {activeLesson.keyTakeaways.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>

              {activeExercise && (
                <div className="rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-2.5">
                  <span className="text-[11px] font-medium text-[#84CC16]">
                    Interactive Exercise {exerciseIdx + 1}/{activeLesson.exercises.length}
                  </span>
                  <p className="text-sm font-medium text-[#F4F4F1]">{activeExercise.prompt}</p>

                  {showHint && (
                    <p className="text-xs text-[#FDE68A] bg-[#24241B] rounded-lg p-2.5">
                      Hint: {activeExercise.hint}
                    </p>
                  )}

                  {feedback && (
                    <p
                      className={`text-xs rounded-lg p-2.5 ${
                        exerciseSolved
                          ? 'bg-[#1E2A1D] text-[#A3E635]'
                          : 'bg-[#2E1E1E] text-[#FCA5A5]'
                      }`}
                    >
                      {feedback}
                    </p>
                  )}

                  <div className="flex gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setShowHint(true)}
                      className="rounded-lg bg-[#252522] px-3 py-2 text-xs text-[#E5E5DF] min-h-[38px]"
                    >
                      Hint
                    </button>
                    {exerciseSolved && exerciseIdx < activeLesson.exercises.length - 1 && (
                      <button
                        type="button"
                        onClick={() => {
                          setExerciseIdx((i) => i + 1);
                          setExerciseSolved(false);
                          setFeedback(null);
                          setShowHint(false);
                        }}
                        className="rounded-lg bg-[#2E7D32] px-3 py-2 text-xs font-semibold text-white min-h-[38px]"
                      >
                        Next Exercise
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="md:col-span-6 max-w-[440px] w-full mx-auto">
              <Chessboard
                fen={exerciseBoardFen}
                orientation="w"
                interactive={!exerciseSolved}
                allowedColor="w"
                theme={preferences.boardTheme}
                showCoordinates={preferences.showCoordinates}
                highlightLegalMoves={preferences.highlightLegalMoves}
                autoQueen={preferences.autoQueen}
                onMove={handleExerciseMove}
              />
            </div>
          </div>
        </div>
      ) : (
        /* Opening Explorer */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <div className="lg:col-span-6 max-w-[520px] w-full mx-auto space-y-2">
            <Chessboard
              fen={explorerChess.fen()}
              orientation="w"
              interactive={true}
              allowedColor="both"
              theme={preferences.boardTheme}
              showCoordinates={preferences.showCoordinates}
              highlightLegalMoves={preferences.highlightLegalMoves}
              autoQueen={preferences.autoQueen}
              onMove={handleExplorerMove}
            />
            <div className="flex justify-between items-center">
              <button
                type="button"
                onClick={() => setExplorerMoves((m) => m.slice(0, -1))}
                disabled={explorerMoves.length === 0}
                className="rounded-lg bg-[#252522] disabled:opacity-40 px-3 py-2 text-xs text-white min-h-[38px]"
              >
                Step Back
              </button>
              <button
                type="button"
                onClick={() => setExplorerMoves([])}
                className="flex items-center gap-1 rounded-lg bg-[#252522] px-3 py-2 text-xs text-[#A1A19A] hover:text-white min-h-[38px]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 rounded-xl bg-[#1D1D1B] border border-[#2C2C28] p-4 space-y-3">
            <div>
              <span className="text-xs font-mono text-[#84CC16]">{currentOpening.eco}</span>
              <h2 className="text-base font-semibold text-[#F4F4F1]">{currentOpening.name}</h2>
              <p className="text-xs font-mono text-[#A1A19A] mt-1">
                {explorerMoves.length > 0 ? explorerMoves.join(' ') : 'Starting position — play a move on the board or select below.'}
              </p>
            </div>

            <div className="pt-2 border-t border-[#2B2B27] space-y-2">
              <span className="text-xs font-semibold text-[#F4F4F1] block">
                Known Theory & Master Game Continuations
              </span>
              {explorerContinuations.length === 0 ? (
                <p className="text-xs text-[#7D7D75]">
                  Outside the bundled ECO opening lines. Step back to explore main variations.
                </p>
              ) : (
                <div className="space-y-2">
                  {explorerContinuations.map((opt) => (
                    <button
                      key={opt.san}
                      type="button"
                      onClick={() => setExplorerMoves((prev) => [...prev, opt.san])}
                      className="w-full text-left rounded-lg bg-[#161614] hover:bg-[#232320] border border-[#2C2C28] px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div>
                        <span className="text-sm font-mono font-semibold text-[#F4F4F1]">{opt.san}</span>
                        {opt.matchingOpenings[0] && (
                          <span className="text-xs text-[#A1A19A] ml-2">
                            {opt.matchingOpenings[0].name}
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-[#84CC16] tabular-nums whitespace-nowrap">
                        {opt.matchingOpenings.length} line{opt.matchingOpenings.length === 1 ? '' : 's'}
                        {opt.masterSampleCount > 0 ? ` · ${opt.masterSampleCount} master` : ''}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
