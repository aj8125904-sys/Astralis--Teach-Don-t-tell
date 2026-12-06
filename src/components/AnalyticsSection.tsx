import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  BarChart3,
  CheckCircle2,
  Clock,
  Download,
  Flame,
  ShieldCheck,
  Target,
  TrendingUp,
} from 'lucide-react';
import type { LearnerIdentity, LearnerProgressData } from '../lib/identity';
import { computeStudentAnalytics } from '../lib/analytics';
import { formatStudyDuration } from '../lib/gamification';
import type { WorkspaceTab } from './TopNav';
import type { LearnSubTab } from './ConceptAndFlashcardsSection';

interface AnalyticsSectionProps {
  identity: LearnerIdentity;
  progress: LearnerProgressData;
  onSelectTab: (tab: WorkspaceTab, learnSubTab?: LearnSubTab) => void;
}

export function AnalyticsSection({
  identity,
  progress,
  onSelectTab,
}: AnalyticsSectionProps) {
  const [exportedNote, setExportedNote] = useState<string | null>(null);
  const analytics = useMemo(() => computeStudentAnalytics(progress), [progress]);

  const totalPillarXp = analytics.pillars.reduce((sum, p) => sum + p.earnedXp, 0);

  const handleDownloadReport = () => {
    const report = {
      platform: 'ASTRALIS — The AI Learning Companion',
      exportedAt: new Date().toISOString(),
      learner: {
        name: identity.displayName,
        email: identity.email,
        rank: `Level ${analytics.rankLevel} · ${analytics.rankTitle}`,
      },
      summary: {
        totalVerifiedXp: analytics.totalXp,
        overallMasteryPct: analytics.overallMasteryPct,
        syllabusCompletionPct: analytics.syllabusCompletionPct,
        streakDays: progress.streakDays,
        studyDuration: formatStudyDuration(progress.totalStudySeconds),
        badgesUnlocked: `${analytics.unlockedBadgesCount}/${analytics.totalBadgesCount}`,
        quizPassRatePct: analytics.quizPassRatePct,
      },
      activityBreakdown: analytics.pillars.map((p) => ({
        activity: p.label,
        completed: `${p.completed}/${p.target}`,
        xpEarned: p.earnedXp,
        rule: p.rule,
      })),
      topicMastery: analytics.topics.map((t) => ({
        topic: t.label,
        masteryPct: t.mastery,
        status: t.status,
      })),
    };

    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeSlug = identity.displayName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'scholar';
    link.href = url;
    link.download = `astralis-progress-${safeSlug}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportedNote('Progress report downloaded as JSON.');
    window.setTimeout(() => setExportedNote(null), 3500);
  };

  // SVG circular gauge geometry
  const ringRadius = 46;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset =
    ringCircumference - (analytics.syllabusCompletionPct / 100) * ringCircumference;

  return (
    <section id="analytics" data-testid="analytics-section" className="py-4 md:py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header Bar */}
        <div className="yuga-card-dark p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#A8E27C] inline-flex items-center gap-1.5">
              <BarChart3 className="w-3.5 h-3.5" />
              Student Progress Analytics · Real Verified Data
            </p>
            <h1 className="text-3xl sm:text-4xl text-[#F3F1E2] leading-tight">
              {identity.displayName}&rsquo;s Learning Performance
            </h1>
            <p className="text-xs sm:text-sm text-[#A7B6D6]">
              Live breakdown of one-time verified XP, topic mastery, quiz efficiency, and syllabus
              completion across every Astralis module.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleDownloadReport}
              data-testid="export-analytics-btn"
              className="px-4 py-2.5 rounded-xl bg-[#071535] hover:bg-[#143370] border border-[#3B64B3] hover:border-[#A8E27C] text-[#F3F1E2] font-mono text-xs uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#A8E27C]" />
              <span>Export Report</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onSelectTab(
                  analytics.focusTopic.recommendedTab,
                  analytics.focusTopic.recommendedLearnSub
                )
              }
              className="yuga-btn-lime px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer"
            >
              <span>Practice {analytics.focusTopic.label}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {exportedNote && (
          <p
            role="status"
            className="rounded-xl bg-[#0F2F5E] border border-[#A8E27C] px-4 py-2.5 font-mono text-xs text-[#A8E27C]"
          >
            {exportedNote}
          </p>
        )}

        {/* 4 Structured Top KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="yuga-card-dark p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <TrendingUp className="w-3.5 h-3.5 text-[#A8E27C]" />
              Verified Total XP
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#A8E27C]">
              {analytics.totalXp} XP
            </p>
            <p className="text-xs text-[#A7B6D6]">
              Level {analytics.rankLevel} · {analytics.rankTitle}
            </p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Target className="w-3.5 h-3.5 text-[#5BA4F5]" />
              Syllabus Completion
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#F3F1E2]">
              {analytics.syllabusCompletionPct}%
            </p>
            <p className="text-xs text-[#A7B6D6]">Across 5 core activity pillars</p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 text-[#A8E27C]" />
              Quizzes Passed
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#5BA4F5]">
              {analytics.quizPassedCount} / 6
            </p>
            <p className="text-xs text-[#A7B6D6]">
              {analytics.quizAttemptCount > 0
                ? `${analytics.quizPassRatePct}% pass rate (${analytics.quizAttemptCount} attempts)`
                : 'Score ≥75% to pass & earn XP'}
            </p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#5BA4F5]" />
              Study Time &amp; Streak
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#F3F1E2]">
              {formatStudyDuration(progress.totalStudySeconds)}
            </p>
            <p className="text-xs text-[#A8E27C] inline-flex items-center gap-1">
              <Flame className="w-3 h-3" />
              Day {Math.min(10, progress.streakDays)} of 10 streak
            </p>
          </div>
        </div>

        {/* Main Charts Row: Left = XP Distribution + Syllabus Ring | Right = Topic Mastery + Focus Card */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Verified XP Distribution by Specific Activity */}
          <div className="lg:col-span-7 yuga-card-dark p-6 space-y-5 flex flex-col justify-between">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2B4C8A] pb-4">
              <div>
                <h2 className="text-2xl sm:text-3xl text-[#F3F1E2]">
                  Verified XP Breakdown by Activity
                </h2>
                <p className="text-xs text-[#A7B6D6] mt-0.5">
                  Every pillar awards XP strictly once per unique completion — zero repeat farming.
                </p>
              </div>

              {/* Clean SVG Syllabus Gauge */}
              <div className="flex items-center gap-3 shrink-0 bg-[#071535] border border-[#2B4C8A] rounded-xl px-3.5 py-2">
                <svg width="56" height="56" viewBox="0 0 112 112" aria-label="Syllabus completion chart">
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="#1B3468"
                    strokeWidth="12"
                  />
                  <circle
                    cx="56"
                    cy="56"
                    r={ringRadius}
                    fill="none"
                    stroke="#A8E27C"
                    strokeWidth="12"
                    strokeLinecap="round"
                    strokeDasharray={ringCircumference}
                    strokeDashoffset={ringOffset}
                    transform="rotate(-90 56 56)"
                  />
                  <text
                    x="56"
                    y="62"
                    textAnchor="middle"
                    fill="#F3F1E2"
                    fontSize="22"
                    fontFamily="monospace"
                    fontWeight="bold"
                  >
                    {analytics.syllabusCompletionPct}%
                  </text>
                </svg>
                <div className="font-mono text-[10px] uppercase leading-snug">
                  <span className="text-[#A8E27C] block font-semibold">Syllabus</span>
                  <span className="text-[#A7B6D6] block">
                    {analytics.unlockedBadgesCount}/{analytics.totalBadgesCount} Badges
                  </span>
                </div>
              </div>
            </div>

            {/* Proportional Stacked XP Ribbon */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase text-[#A7B6D6]">
                <span>XP Share Across Activities</span>
                <span className="text-[#A8E27C] tabular-nums">{totalPillarXp} XP tracked</span>
              </div>
              <div className="h-3.5 rounded-md overflow-hidden bg-[#071535] border border-[#2B4C8A] flex">
                {totalPillarXp === 0 ? (
                  <div className="w-full h-full bg-[#132959]" />
                ) : (
                  analytics.pillars
                    .filter((p) => p.earnedXp > 0)
                    .map((p) => (
                      <div
                        key={p.id}
                        title={`${p.label}: +${p.earnedXp} XP`}
                        style={{
                          width: `${Math.max(4, Math.round((p.earnedXp / totalPillarXp) * 100))}%`,
                          backgroundColor: p.accentColor,
                        }}
                        className="h-full border-r border-[#071535]"
                      />
                    ))
                )}
              </div>
            </div>

            {/* Per-Activity Visual Progress Bars */}
            <div className="space-y-3.5">
              {analytics.pillars.map((pillar) => (
                <div key={pillar.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: pillar.accentColor }}
                      />
                      <span className="font-semibold text-[#F3F1E2] truncate">{pillar.label}</span>
                      <span className="font-mono text-[10px] text-[#8DA2CB] hidden sm:inline">
                        · {pillar.rule}
                      </span>
                    </div>
                    <div className="font-mono text-xs tabular-nums shrink-0 flex items-center gap-2.5">
                      <span className="text-[#D7E2FA]">
                        {pillar.completed}/{pillar.target}
                      </span>
                      <span className="text-[#A8E27C] font-semibold w-16 text-right">
                        +{pillar.earnedXp} XP
                      </span>
                    </div>
                  </div>
                  <div className="h-2 bg-[#071535] border border-[#233E76]">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${pillar.pct}%`,
                        backgroundColor: pillar.accentColor,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right: 5-Topic Mastery Chart + Smart Focus Insight */}
          <div className="lg:col-span-5 yuga-card-dark p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="border-b border-[#2B4C8A] pb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-2xl sm:text-3xl text-[#F3F1E2]">Topic Mastery Radar</h2>
                  <p className="text-xs text-[#A7B6D6]">Average: {analytics.overallMasteryPct}%</p>
                </div>
                <Award className="w-6 h-6 text-[#A8E27C]" />
              </div>

              <div className="space-y-3.5">
                {analytics.topics.map((topic) => (
                  <div key={topic.key} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#F3F1E2]">{topic.label}</span>
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span
                          className={`text-[10px] uppercase ${
                            topic.status === 'Mastered'
                              ? 'text-[#A8E27C]'
                              : topic.status === 'In Progress'
                                ? 'text-[#5BA4F5]'
                                : 'text-[#8DA2CB]'
                          }`}
                        >
                          {topic.status}
                        </span>
                        <span className="text-[#F3F1E2] font-semibold w-9 text-right">
                          {topic.mastery}%
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 bg-[#071535] border border-[#2B4C8A]">
                      <div
                        className={`h-full transition-all duration-300 ${
                          topic.status === 'Mastered' ? 'bg-[#A8E27C]' : 'bg-[#5BA4F5]'
                        }`}
                        style={{ width: `${topic.mastery}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Dynamic Strength & Focus Insights */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[#2B4C8A]">
              <div className="rounded-xl bg-[#071535] border border-[#A8E27C]/60 p-3.5 space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#A8E27C]">
                  Strongest Topic
                </p>
                <p className="text-sm font-semibold text-[#F3F1E2]">
                  {analytics.strongestTopic.label}
                </p>
                <p className="font-mono text-xs text-[#A7B6D6]">
                  {analytics.strongestTopic.mastery}% mastery
                </p>
              </div>

              <div className="rounded-xl bg-[#071535] border border-[#5BA4F5]/70 p-3.5 space-y-1">
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5]">
                  Focus Next
                </p>
                <p className="text-sm font-semibold text-[#F3F1E2]">
                  {analytics.focusTopic.label}
                </p>
                <button
                  type="button"
                  onClick={() =>
                    onSelectTab(
                      analytics.focusTopic.recommendedTab,
                      analytics.focusTopic.recommendedLearnSub
                    )
                  }
                  className="font-mono text-[11px] text-[#A8E27C] hover:underline inline-flex items-center gap-1 cursor-pointer"
                >
                  <span>Improve now</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Simplified Structured Activity & One-Time XP Matrix */}
        <div className="yuga-card-dark p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2B4C8A] pb-3">
            <div>
              <h2 className="text-2xl sm:text-3xl text-[#F3F1E2]">
                Activity Completion &amp; Simple XP Rules
              </h2>
              <p className="text-xs text-[#A7B6D6]">
                Each learning activity awards XP strictly once per unique item — click any row to
                continue right where you left off.
              </p>
            </div>
            <span className="font-mono text-[11px] uppercase text-[#A8E27C] inline-flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4" />
              Anti-Farming Protected
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#2B4C8A] font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#8DA2CB]">
                  <th className="py-2.5 pr-4">Activity</th>
                  <th className="py-2.5 px-4">Simple One-Time XP Rule</th>
                  <th className="py-2.5 px-4 text-right">Completed</th>
                  <th className="py-2.5 px-4 text-right">XP Earned</th>
                  <th className="py-2.5 pl-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1E386E]">
                {analytics.pillars.slice(0, 5).map((p) => (
                  <tr key={p.id} className="hover:bg-[#102657]/55 transition-colors">
                    <td className="py-3 pr-4 font-semibold text-[#F3F1E2] whitespace-nowrap">
                      {p.label}
                    </td>
                    <td className="py-3 px-4 text-[#A7B6D6]">{p.rule}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#D7E2FA] whitespace-nowrap">
                      {p.completed} / {p.target} ({p.pct}%)
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#A8E27C] font-semibold whitespace-nowrap">
                      +{p.earnedXp} XP
                    </td>
                    <td className="py-3 pl-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onSelectTab(p.actionTab, p.actionLearnSubTab)}
                        className="px-3 py-1.5 rounded-lg bg-[#071535] hover:bg-[#153575] border border-[#365CA3] hover:border-[#A8E27C] font-mono text-[11px] uppercase text-[#F3F1E2] inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <span>{p.actionLabel}</span>
                        <ArrowRight className="w-3 h-3 text-[#A8E27C]" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </section>
  );
}
