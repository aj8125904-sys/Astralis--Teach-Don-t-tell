import React, { useState } from 'react';
import { CheckCircle2, Loader2, RefreshCw, Sparkles, XCircle } from 'lucide-react';
import { QUIZ_MODULES, type QuizModule } from '../data/curriculum';
import type { TopicMasteryMap } from '../lib/identity';
import {
  countCompletedByPrefix,
  hasPassedQuiz,
  QUIZ_PASS_PERCENT,
  REWARD_CAPS,
  REWARD_XP,
} from '../lib/rewards';

interface QuizSectionProps {
  completedLessons: string[];
  onQuizCompleted: (result: {
    quizId: string;
    quizTitle: string;
    topicKey: keyof TopicMasteryMap;
    topicLabel: string;
    score: number;
    total: number;
  }) => void;
}

export function QuizSection({ completedLessons, onQuizCompleted }: QuizSectionProps) {
  const [modules, setModules] = useState<QuizModule[]>([...QUIZ_MODULES]);
  const [activeQuizId, setActiveQuizId] = useState<string>(QUIZ_MODULES[0].id);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submissionNote, setSubmissionNote] = useState<string | null>(null);

  // Dynamic AI Quiz generator state
  const [customTopic, setCustomTopic] = useState('Linear Search vs Binary Search & Recursion');
  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);

  const activeQuiz = modules.find((m) => m.id === activeQuizId) || modules[0];
  const activeAlreadyPassed = hasPassedQuiz(completedLessons, activeQuiz.id);
  const answeredCount = activeQuiz.questions.filter(
    (q) => typeof selectedAnswers[q.id] === 'number'
  ).length;
  const score = activeQuiz.questions.reduce(
    (acc, q) => (selectedAnswers[q.id] === q.correctIndex ? acc + 1 : acc),
    0
  );

  const handleSelectQuiz = (id: string) => {
    setActiveQuizId(id);
    setSelectedAnswers({});
    setSubmitted(false);
    setSubmissionNote(null);
  };

  const handleSubmitQuiz = () => {
    if (answeredCount < activeQuiz.questions.length) return;
    const total = activeQuiz.questions.length;
    const pct = Math.round((score / Math.max(1, total)) * 100);
    const alreadyPassedBefore = hasPassedQuiz(completedLessons, activeQuiz.id);
    const passedNow = pct >= QUIZ_PASS_PERCENT;
    const claimedQuizzes = countCompletedByPrefix(completedLessons, 'quiz:');

    if (alreadyPassedBefore) {
      setSubmissionNote(
        `Practice Retry (${pct}%) — You already passed this quiz earlier (+0 XP). Try another module or generate an AI Quiz to earn XP.`
      );
    } else if (!passedNow) {
      setSubmissionNote(
        `Scored ${pct}% — Need ≥${QUIZ_PASS_PERCENT}% to pass and unlock XP (+0 XP). Review explanations below and retry!`
      );
    } else if (claimedQuizzes >= REWARD_CAPS.MAX_QUIZZES) {
      setSubmissionNote(
        `Passed (${pct}%) — Maximum ${REWARD_CAPS.MAX_QUIZZES} unique quiz XP milestones already earned (+0 XP).`
      );
    } else {
      const earned = REWARD_XP.QUIZ_PASS_BASE + score * REWARD_XP.QUIZ_PASS_PER_CORRECT;
      setSubmissionNote(
        `Passed (${pct}%)! +${earned} XP earned once and counted toward Quiz Champion.`
      );
    }

    setSubmitted(true);
    onQuizCompleted({
      quizId: activeQuiz.id,
      quizTitle: activeQuiz.title,
      topicKey: activeQuiz.topicKey,
      topicLabel: activeQuiz.topicLabel,
      score,
      total,
    });
  };

  const handleGenerateAiQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = customTopic.trim();
    if (!clean || generating) return;
    setGenerating(true);
    setGenError(null);
    try {
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: clean, difficulty: 'Intermediate' }),
      });
      const data = await res.json();
      if (!res.ok || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error(data?.error || 'Could not generate a custom quiz.');
      }
      const topicSlug = clean
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 48);
      const deterministicId = `ai-quiz-${topicSlug || 'custom'}`;
      const newMod: QuizModule = {
        id: deterministicId,
        topicKey: 'trees-graphs',
        topicLabel: String(data.topic || clean).slice(0, 40),
        title: String(data.title || `${clean} Challenge`),
        difficulty: 'Intermediate',
        estimatedMinutes: 4,
        questions: data.questions.slice(0, 4).map((q: QuizModule['questions'][number], idx: number) => ({
          id: `${deterministicId}-${idx}`,
          question: String(q.question),
          options: Array.isArray(q.options) ? q.options.map(String).slice(0, 4) : [],
          correctIndex: Number(q.correctIndex) || 0,
          explanation: String(q.explanation || ''),
        })),
      };
      setModules((prev) => [newMod, ...prev.filter((m) => m.id !== deterministicId)]);
      setActiveQuizId(newMod.id);
      setSelectedAnswers({});
      setSubmitted(false);
      setSubmissionNote(null);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Quiz generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  return (
    <section
      id="quizzes"
      className="py-4 md:py-6"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="rounded-2xl bg-[#F5F3E7]/96 text-[#0F2753] border border-[#CFC7AD] shadow-[0_26px_64px_rgba(3,9,26,0.62)] p-5 sm:p-8 space-y-10">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
              Interactive Lesson Quizzes · Verify Understanding
            </p>
            <h2 className="text-4xl md:text-5xl text-[#0F2753] leading-none">
              Prove Mastery After Every Lesson
            </h2>
            <p className="text-sm text-[#394D73] max-w-2xl">
              Test your grasp of Binary Search mechanics, Linear Search trade-offs, Big-O
              recurrences, and Divide-and-Conquer patterns—or synthesize a fresh AI quiz on any CS
              topic.
            </p>
          </div>

          {/* AI Quiz Generator inline form */}
          <form
            onSubmit={handleGenerateAiQuiz}
            className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto"
          >
            <label htmlFor="ai-quiz-topic" className="sr-only">
              Custom AI Quiz Topic
            </label>
            <input
              id="ai-quiz-topic"
              type="text"
              value={customTopic}
              onChange={(e) => setCustomTopic(e.target.value)}
              placeholder="Any CS topic (e.g., Merge Sort)"
              className="bg-[#FFFFFF] border border-[#0F2753] px-3.5 py-2.5 text-xs font-mono text-[#0F2753] sm:w-64 focus:outline-none focus:border-[#246BCE]"
            />
            <button
              type="submit"
              disabled={generating || !customTopic.trim()}
              className="px-4 py-2.5 bg-[#0F2753] hover:bg-[#1B3C82] text-[#F5F3E7] font-mono text-xs uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {generating ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5 text-[#A8E27C]" />
              )}
              <span>{generating ? 'Generating...' : 'Generate AI Quiz'}</span>
            </button>
          </form>
        </div>

        {genError && (
          <p role="alert" className="text-xs font-mono text-[#991B1B] bg-[#FEE2E2] border border-[#F87171] px-4 py-2.5">
            {genError}
          </p>
        )}

        {/* Quiz Selector Tabs */}
        <div
          role="tablist"
          aria-label="Lesson quizzes"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3"
        >
          {modules.map((mod) => {
            const active = mod.id === activeQuiz.id;
            const passed = hasPassedQuiz(completedLessons, mod.id);
            return (
              <button
                key={mod.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleSelectQuiz(mod.id)}
                className={`text-left p-4 border-2 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0B1F4B] text-[#F3F1E2] border-[#0B1F4B] shadow-[4px_4px_0px_rgba(15,39,83,0.28)]'
                    : 'bg-[#EFECE0] text-[#0F2753] border-[#CFC7AD] hover:border-[#0F2753]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p
                    className={`font-mono text-[11px] uppercase tracking-wider ${
                      active ? 'text-[#A8E27C]' : 'text-[#246BCE]'
                    }`}
                  >
                    {mod.topicLabel} · {mod.difficulty}
                  </p>
                  {passed && (
                    <span
                      className={`font-mono text-[10px] uppercase inline-flex items-center gap-1 shrink-0 ${
                        active ? 'text-[#A8E27C]' : 'text-[#15803D] font-semibold'
                      }`}
                    >
                      <CheckCircle2 className="w-3 h-3" />
                      Passed
                    </span>
                  )}
                </div>
                <p className="font-yuga-display text-2xl leading-tight mt-1">{mod.title}</p>
                <p className={`font-mono text-[11px] mt-1.5 ${active ? 'text-[#A7B6D6]' : 'text-[#52658B]'}`}>
                  {mod.questions.length} Questions · {passed ? 'XP Claimed (Practice Retry)' : `Pass ≥${QUIZ_PASS_PERCENT}% for XP`}
                </p>
              </button>
            );
          })}
        </div>

        {/* Active Quiz Stage */}
        <div className="yuga-card-cream p-6 md:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#CFC7AD] pb-4">
            <div>
              <p className="font-mono text-xs uppercase tracking-wider text-[#246BCE]">
                {activeQuiz.topicLabel} · {activeQuiz.difficulty}
              </p>
              <h3 className="text-3xl md:text-4xl text-[#0F2753] mt-0.5">{activeQuiz.title}</h3>
            </div>

            <div className="font-mono text-xs text-[#0F2753] tabular-nums flex flex-col items-end gap-1">
              {submitted ? (
                <span className="bg-[#0B1F4B] text-[#A8E27C] px-4 py-2 font-semibold">
                  Final Score: {score} / {activeQuiz.questions.length} (
                  {Math.round((score / activeQuiz.questions.length) * 100)}%)
                </span>
              ) : (
                <>
                  <span>
                    Answered {answeredCount} of {activeQuiz.questions.length}
                  </span>
                  {activeAlreadyPassed && (
                    <span className="text-[11px] text-[#15803D] font-semibold">
                      Already Passed · Practice Mode (+0 XP)
                    </span>
                  )}
                </>
              )}
            </div>
          </div>

          {submitted && submissionNote && (
            <div
              data-testid="quiz-xp-outcome"
              role="status"
              className="bg-[#0B1F4B] text-[#F3F1E2] border border-[#2B4C8A] px-4 py-3 font-mono text-xs flex items-center justify-between gap-2"
            >
              <span>{submissionNote}</span>
            </div>
          )}

          <div className="space-y-6">
            {activeQuiz.questions.map((q, qIdx) => {
              const chosen = selectedAnswers[q.id];
              return (
                <div
                  key={q.id}
                  className="bg-[#F5F3E7] border border-[#CFC7AD] p-5 space-y-3.5"
                >
                  <p className="font-semibold text-sm md:text-base text-[#0F2753]">
                    <span className="font-mono text-[#246BCE] mr-2">0{qIdx + 1}.</span>
                    {q.question}
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {q.options.map((opt, optIdx) => {
                      const isChosen = chosen === optIdx;
                      const isRight = optIdx === q.correctIndex;
                      let stateStyle =
                        'bg-[#FFFFFF] border-[#CFC7AD] text-[#0F2753] hover:border-[#0F2753]';
                      if (submitted) {
                        if (isRight) {
                          stateStyle = 'bg-[#DCFCE7] border-[#15803D] text-[#14532D] font-semibold';
                        } else if (isChosen && !isRight) {
                          stateStyle = 'bg-[#FEE2E2] border-[#B91C1C] text-[#7F1D1D]';
                        } else {
                          stateStyle = 'bg-[#F5F3E7] border-[#DFD9C4] text-[#64748B]';
                        }
                      } else if (isChosen) {
                        stateStyle = 'bg-[#0B1F4B] border-[#0B1F4B] text-[#F3F1E2] font-semibold';
                      }

                      return (
                        <button
                          key={optIdx}
                          type="button"
                          disabled={submitted}
                          onClick={() =>
                            setSelectedAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                          }
                          className={`text-left px-4 py-3 border text-sm transition-colors flex items-center justify-between gap-2 cursor-pointer disabled:cursor-default ${stateStyle}`}
                        >
                          <span>
                            <span className="font-mono text-xs mr-2 opacity-75">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            {opt}
                          </span>
                          {submitted && isRight && (
                            <CheckCircle2 className="w-4 h-4 text-[#15803D] shrink-0" />
                          )}
                          {submitted && isChosen && !isRight && (
                            <XCircle className="w-4 h-4 text-[#B91C1C] shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {submitted && (
                    <div className="pt-2 border-t border-[#CFC7AD] text-xs text-[#24385E] leading-relaxed">
                      <strong className="font-mono uppercase text-[#0F2753] mr-1.5">
                        {chosen === q.correctIndex ? 'Correct:' : 'Explanation:'}
                      </strong>
                      {q.explanation}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            {submitted ? (
              <button
                type="button"
                onClick={() => {
                  setSelectedAnswers({});
                  setSubmitted(false);
                  setSubmissionNote(null);
                }}
                className="px-5 py-2.5 bg-[#0F2753] hover:bg-[#1B3C82] text-[#F5F3E7] font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#A8E27C]" />
                {activeAlreadyPassed ? 'Practice Retry (+0 XP)' : 'Retry Quiz'}
              </button>
            ) : (
              <p className="text-xs font-mono text-[#52658B]">
                {activeAlreadyPassed
                  ? 'You already earned XP for this quiz — retake anytime for practice (+0 XP).'
                  : `Score ≥${QUIZ_PASS_PERCENT}% across all ${activeQuiz.questions.length} questions to pass and earn one-time XP.`}
              </p>
            )}

            {!submitted && (
              <button
                type="button"
                disabled={answeredCount < activeQuiz.questions.length}
                onClick={handleSubmitQuiz}
                className="yuga-btn-lime px-6 py-3 font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-45"
              >
                Submit &amp; Grade Quiz
              </button>
            )}
          </div>
        </div>
        </div>
      </div>
    </section>
  );
}
