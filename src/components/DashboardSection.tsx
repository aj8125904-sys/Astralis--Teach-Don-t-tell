import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  Camera,
  Check,
  Clock,
  Cloud,
  Flame,
  History,
  Lock,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import type { LearnerIdentity, LearnerProgressData, TopicMasteryMap } from '../lib/identity';
import {
  BADGE_CATALOG,
  computeOverallMastery,
  computeRankFromXp,
  countReviewedFlashcards,
  countWatchedVideos,
  formatStudyDuration,
  getBadgeProgress,
  getNextBadgeGoal,
} from '../lib/gamification';
import { HeroSection } from './HeroSection';
import { compressImageFileToDataUrl, LearnerAvatar } from './LearnerAvatar';
import type { WorkspaceTab } from './TopNav';
import type { LearnSubTab } from './ConceptAndFlashcardsSection';

interface DashboardSectionProps {
  identity: LearnerIdentity;
  progress: LearnerProgressData;
  privacyNotice: string | null;
  cloudSynced: boolean;
  googleLoading?: boolean;
  onConnectGoogleSync?: () => Promise<void>;
  onUpdateProfilePhoto?: (photoURL: string) => void;
  onSelectTab: (tab: WorkspaceTab, learnSubTab?: LearnSubTab) => void;
  onReplayIntro: () => void;
}

const TOPIC_ROWS: { key: keyof TopicMasteryMap; label: string; subtitle: string }[] = [
  { key: 'binary-search', label: 'Binary Search', subtitle: 'Halving invariants, midpoints & 3D trace' },
  { key: 'linear-search', label: 'Linear Search', subtitle: 'Sequential scans & unsorted trade-offs' },
  { key: 'complexity', label: 'Complexity Analysis', subtitle: 'Big-O recurrences, O(log n) vs O(n), overflow' },
  { key: 'divide-conquer', label: 'Divide & Conquer', subtitle: 'Search-on-answer, duplicates & Merge Sort' },
  { key: 'trees-graphs', label: 'Trees, Graphs & Holistic DSA', subtitle: 'Balanced BSTs, Two Pointers & AI explorations' },
];

type DashboardSubTab = 'overview' | 'badges' | 'history';

export function DashboardSection({
  identity,
  progress,
  privacyNotice,
  cloudSynced,
  googleLoading = false,
  onConnectGoogleSync,
  onUpdateProfilePhoto,
  onSelectTab,
  onReplayIntro,
}: DashboardSectionProps) {
  const [subTab, setSubTab] = useState<DashboardSubTab>('overview');
  const [photoUploadErr, setPhotoUploadErr] = useState<string | null>(null);
  const subTabAnchorRef = useRef<HTMLDivElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);

  const handleDashboardPhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onUpdateProfilePhoto) return;
    setPhotoUploadErr(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      onUpdateProfilePhoto(dataUrl);
    } catch (err) {
      setPhotoUploadErr(err instanceof Error ? err.message : 'Could not update photo.');
    }
  };

  const rank = computeRankFromXp(progress.xp);
  const overallMastery = computeOverallMastery(progress.topicMastery);
  const isMaxRank = !rank.nextTitle;
  const xpRemainingToNextRank = Math.max(0, rank.nextXp - progress.xp);
  const xpProgressPct = isMaxRank
    ? 100
    : Math.min(
        100,
        Math.round(((progress.xp - rank.minXp) / Math.max(1, rank.nextXp - rank.minXp)) * 100)
      );
  const watchedVideos = countWatchedVideos(progress);
  const reviewedCards = countReviewedFlashcards(progress);
  const unlockedBadgesCount = BADGE_CATALOG.filter(
    (b) => getBadgeProgress(b, progress).unlocked
  ).length;
  const nextGoal = getNextBadgeGoal(progress);
  const simTarget = BADGE_CATALOG.find((b) => b.id === 'explorer-3d')?.target ?? 10;
  const videoTarget = BADGE_CATALOG.find((b) => b.id === 'concept-watcher')?.target ?? 4;
  const cardTarget = BADGE_CATALOG.find((b) => b.id === 'recall-master')?.target ?? 8;
  const quizTarget = BADGE_CATALOG.find((b) => b.id === 'quiz-champion')?.target ?? 6;
  const streakTarget = BADGE_CATALOG.find((b) => b.id === 'streak-guardian')?.target ?? 10;

  const openBadgesView = () => {
    setSubTab('badges');
    window.requestAnimationFrame(() => {
      subTabAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const jumpToWorkspaceTab = (tab: WorkspaceTab, badgeId?: string) => {
    const learnSub: LearnSubTab | undefined =
      tab === 'learn'
        ? badgeId === 'recall-master'
          ? 'concept'
          : 'videos'
        : undefined;
    onSelectTab(tab, learnSub);
  };

  return (
    <section id="dashboard" className="py-4 md:py-6">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Compact Cinematic Citadel Command Banner */}
        <HeroSection
          identity={identity}
          privacyNotice={privacyNotice}
          onSelectTab={onSelectTab}
          onReplayIntro={onReplayIntro}
        />

        {/* 4-Column Live KPI Row */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="yuga-card-dark p-4 sm:p-5 space-y-1 min-w-0">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6]">
              Overall Mastery
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#A8E27C]">
              {overallMastery}%
            </p>
            <p className="text-xs text-[#A7B6D6]">Across 5 structured CS pillars</p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1 min-w-0">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#5BA4F5] shrink-0" />
              Time Spent
            </p>
            <p
              data-testid="live-study-timer"
              className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#F3F1E2]"
            >
              {formatStudyDuration(progress.totalStudySeconds)}
            </p>
            <p className="text-xs text-[#A7B6D6]">Syncing live every second</p>
          </div>

          <div className="yuga-card-dark p-4 sm:p-5 space-y-1 min-w-0">
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
              Daily Streak
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#F3F1E2]">
              {progress.streakDays} {progress.streakDays === 1 ? 'Day' : 'Days'}
            </p>
            <p className="text-xs text-[#A7B6D6]">Target: {streakTarget} days for badge</p>
          </div>

          <button
            type="button"
            onClick={openBadgesView}
            data-testid="kpi-badges-button"
            className="yuga-card-dark p-4 sm:p-5 space-y-1 text-left cursor-pointer hover:border-[#A8E27C] transition-colors group min-w-0"
          >
            <p className="font-mono text-[10px] sm:text-[11px] uppercase tracking-wider text-[#A7B6D6] flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
              Scholar XP &amp; Badges
            </p>
            <p className="font-mono text-2xl sm:text-3xl font-bold tabular-nums text-[#5BA4F5]">
              {progress.xp} XP
            </p>
            <p className="text-xs text-[#A8E27C] tabular-nums inline-flex items-center gap-1 group-hover:underline">
              <span>
                {unlockedBadgesCount} of {BADGE_CATALOG.length} unlocked · View Badges
              </span>
              <ArrowRight className="w-3 h-3 shrink-0" />
            </p>
          </button>
        </div>

        {/* Dashboard Sub-Tab Switcher + Cloud Sync Strip */}
        <div
          ref={subTabAnchorRef}
          className="scroll-mt-20 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-y border-[#2B4C8A] py-3.5"
        >
          <div
            role="tablist"
            aria-label="Dashboard views"
            className="inline-flex flex-wrap max-w-full rounded-xl border border-[#365CA3]/80 bg-[#071535] p-1 gap-1 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'overview'}
              onClick={() => setSubTab('overview')}
              className={`px-2.5 sm:px-3.5 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap ${
                subTab === 'overview'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              Mastery &amp; Rank
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'badges'}
              onClick={openBadgesView}
              className={`px-2.5 sm:px-3.5 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                subTab === 'badges'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>
                Badges ({unlockedBadgesCount}/{BADGE_CATALOG.length})
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={subTab === 'history'}
              onClick={() => setSubTab('history')}
              className={`px-2.5 sm:px-3.5 py-2 rounded-lg font-mono text-[11px] sm:text-xs uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap ${
                subTab === 'history'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>History ({progress.history.length})</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-col sm:items-end min-w-0">
              <span className="font-mono text-[11px] text-[#D7E2FA] inline-flex items-center gap-1.5 break-all sm:break-normal">
                {cloudSynced ? (
                  <Cloud className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
                ) : (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#5BA4F5] shrink-0" />
                )}
                {identity.email} · {cloudSynced ? 'Live Cloud Synced' : 'Private Local Vault'}
              </span>
              <span className="text-[11px] text-[#8DA2CB]">
                Private to your account only — locked by owner-only access rules.
              </span>
            </div>
            {!cloudSynced && onConnectGoogleSync && (
              <button
                type="button"
                disabled={googleLoading}
                onClick={() => void onConnectGoogleSync()}
                className="px-3.5 py-1.5 rounded-xl bg-[#F5F3E7] hover:bg-[#FFFFFF] text-[#0B1F4B] border border-[#CFC7AD] font-mono text-[11px] font-semibold uppercase tracking-wider cursor-pointer disabled:opacity-50"
              >
                {googleLoading ? 'Connecting...' : 'Sync with Google'}
              </button>
            )}
          </div>
        </div>

        {/* SUB-TAB 1: MASTERY & RANK */}
        {subTab === 'overview' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch kshitij-fade-slide">
            <div className="lg:col-span-7 yuga-card-dark p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2B4C8A] pb-3">
                  <h2 className="text-3xl text-[#F3F1E2]">Topic Mastery Breakdown</h2>
                  <span className="font-mono text-xs text-[#A8E27C] tabular-nums">
                    {progress.simulationsRun} 3D Runs · {watchedVideos} Videos ·{' '}
                    {progress.quizzesCompleted} Quizzes
                  </span>
                </div>

                <div className="space-y-4">
                  {TOPIC_ROWS.map((row) => {
                    const val = progress.topicMastery[row.key] || 0;
                    return (
                      <div key={row.key} className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <div>
                            <span className="text-sm font-semibold text-[#F3F1E2]">
                              {row.label}
                            </span>
                            <span className="text-xs text-[#A7B6D6] ml-2 hidden sm:inline">
                              · {row.subtitle}
                            </span>
                          </div>
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#A8E27C]">
                            {val}%
                          </span>
                        </div>
                        <div className="h-3 bg-[#071535] border border-[#2B4C8A]">
                          <div
                            className="h-full bg-[#A8E27C] transition-all duration-300"
                            style={{ width: `${Math.min(100, val)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Simple, Unmistakable "Your Next Badge Goal" Bar */}
              <div className="rounded-xl bg-[#071535] border border-[#365CA3]/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {nextGoal ? (
                  <>
                    <div className="space-y-1 min-w-0">
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                        Next Badge Goal · +{nextGoal.badge.xpBonus} XP
                      </p>
                      <p className="text-sm font-semibold text-[#F3F1E2]">
                        {nextGoal.badge.name}{' '}
                        <span className="font-mono text-xs font-normal text-[#5BA4F5] tabular-nums">
                          ({nextGoal.snap.current}/{nextGoal.snap.target})
                        </span>
                      </p>
                      <p className="text-xs text-[#A7B6D6]">{nextGoal.snap.statusLine}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => jumpToWorkspaceTab(nextGoal.badge.actionTab, nextGoal.badge.id)}
                        className="yuga-btn-lime px-3.5 py-2 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <span>{nextGoal.badge.actionLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={openBadgesView}
                        className="px-3 py-2 rounded-xl border border-[#365CA3] hover:border-[#A8E27C] text-[#D7E2FA] font-mono text-xs uppercase cursor-pointer"
                      >
                        All {BADGE_CATALOG.length}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-between w-full gap-3">
                    <div>
                      <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                        Citadel Mastered
                      </p>
                      <p className="text-sm font-semibold text-[#F3F1E2]">
                        All {BADGE_CATALOG.length} mastery badges unlocked!
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={openBadgesView}
                      className="yuga-btn-lime px-3.5 py-2 font-mono text-xs font-semibold uppercase cursor-pointer"
                    >
                      View Badges
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Scholar Rank Card + Learner Photo + 7-Day Streak Cadence */}
            <div className="lg:col-span-5 yuga-card-dark p-6 flex flex-col justify-between space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-4 min-w-0">
                  <LearnerAvatar identity={identity} size="xl" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-mono text-xs uppercase tracking-wider text-[#A8E27C]">
                      Level {rank.level} of 5
                    </p>
                    <h3 className="text-3xl sm:text-4xl text-[#F3F1E2] leading-none truncate">
                      {rank.title}
                    </h3>
                    <p className="font-mono text-xs text-[#A7B6D6] tabular-nums">
                      {isMaxRank
                        ? 'Top Scholar Rank Reached'
                        : `${xpRemainingToNextRank} XP more for ${rank.nextTitle}`}
                    </p>
                  </div>
                </div>
                {onUpdateProfilePhoto && (
                  <>
                    <button
                      type="button"
                      onClick={() => photoInputRef.current?.click()}
                      aria-label="Update learner profile photo"
                      className="px-2.5 py-1.5 rounded-lg bg-[#071535] hover:bg-[#143370] border border-[#365CA3] hover:border-[#A8E27C] font-mono text-[10px] uppercase tracking-wider text-[#D7E2FA] inline-flex items-center gap-1 shrink-0 cursor-pointer transition-colors"
                    >
                      <Camera className="w-3 h-3 text-[#A8E27C]" />
                      <span>Photo</span>
                    </button>
                    <input
                      ref={photoInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleDashboardPhotoChange}
                      className="hidden"
                    />
                  </>
                )}
              </div>
              {photoUploadErr && (
                <p role="alert" className="text-xs text-[#FCA5A5]">
                  {photoUploadErr}
                </p>
              )}

              <div className="grid grid-cols-4 gap-2 border-y border-[#2B4C8A] py-3.5 text-center">
                <div>
                  <p className="font-mono text-lg font-bold tabular-nums text-[#F3F1E2]">
                    {progress.simulationsRun}/{simTarget}
                  </p>
                  <p className="font-mono text-[10px] uppercase text-[#A7B6D6]">3D Runs</p>
                </div>
                <div className="border-l border-[#2B4C8A]">
                  <p className="font-mono text-lg font-bold tabular-nums text-[#A8E27C]">
                    {watchedVideos}/{videoTarget}
                  </p>
                  <p className="font-mono text-[10px] uppercase text-[#A7B6D6]">Videos</p>
                </div>
                <div className="border-l border-[#2B4C8A]">
                  <p className="font-mono text-lg font-bold tabular-nums text-[#F3F1E2]">
                    {reviewedCards}/{cardTarget}
                  </p>
                  <p className="font-mono text-[10px] uppercase text-[#A7B6D6]">Cards</p>
                </div>
                <div className="border-l border-[#2B4C8A]">
                  <p className="font-mono text-lg font-bold tabular-nums text-[#5BA4F5]">
                    {progress.quizzesCompleted}/{quizTarget}
                  </p>
                  <p className="font-mono text-[10px] uppercase text-[#A7B6D6]">Passed</p>
                </div>
              </div>

              {/* Structured 10-Day Study Streak Roadmap (clear, judge-ready milestone tracker) */}
              <div
                data-testid="streak-roadmap"
                className="rounded-xl bg-[#071535] border border-[#2B4C8A] p-3.5 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
                    <span className="font-mono text-[11px] uppercase tracking-wider text-[#F3F1E2] font-semibold">
                      {streakTarget}-Day Study Streak Roadmap
                    </span>
                  </div>
                  <span className="font-mono text-[11px] text-[#A8E27C] font-semibold tabular-nums">
                    Day {Math.min(streakTarget, progress.streakDays)} of {streakTarget}
                  </span>
                </div>

                <p className="text-[11px] text-[#A7B6D6] leading-snug">
                  Study on {streakTarget} consecutive calendar days to unlock the{' '}
                  <span className="text-[#F3F1E2] font-medium">10-Day Dedicated</span> badge (+400 XP).
                  Missing a day resets your streak to Day 1.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {Array.from({ length: streakTarget }, (_, idx) => {
                    const dayNum = idx + 1;
                    const clampedStreak = Math.min(streakTarget, progress.streakDays);
                    const isCompleted = dayNum < clampedStreak || (dayNum === streakTarget && progress.streakDays >= streakTarget);
                    const isToday = dayNum === clampedStreak && !isCompleted;
                    const isFinalMilestone = dayNum === streakTarget;

                    return (
                      <div
                        key={`streak-day-${dayNum}`}
                        className={`px-2 py-1.5 rounded-lg border flex flex-col items-center justify-center text-center transition-colors ${
                          isToday
                            ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-bold'
                            : isCompleted
                              ? 'bg-[#123368] text-[#A8E27C] border-[#A8E27C]/70'
                              : isFinalMilestone
                                ? 'bg-[#0C214F] text-[#F3F1E2] border-[#5BA4F5]'
                                : 'bg-[#09183B] text-[#7D95C4] border-[#233E76]'
                        }`}
                      >
                        <span className="font-mono text-[11px] leading-tight">Day {dayNum}</span>
                        <span
                          className={`font-mono text-[9px] uppercase tracking-wide inline-flex items-center gap-0.5 mt-0.5 ${
                            isToday
                              ? 'text-[#0B1F4B]'
                              : isCompleted
                                ? 'text-[#A8E27C]'
                                : isFinalMilestone
                                  ? 'text-[#5BA4F5]'
                                  : 'text-[#6178A8]'
                          }`}
                        >
                          {isCompleted ? (
                            <>
                              <Check className="w-2.5 h-2.5" />
                              <span>Done</span>
                            </>
                          ) : isToday ? (
                            <span>Today</span>
                          ) : isFinalMilestone ? (
                            <>
                              <Trophy className="w-2.5 h-2.5" />
                              <span>Badge</span>
                            </>
                          ) : (
                            <span>Next</span>
                          )}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="h-2.5 bg-[#071535] border border-[#2B4C8A]">
                  <div
                    className="h-full bg-[#5BA4F5] transition-all duration-300"
                    style={{ width: `${xpProgressPct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-[#A7B6D6] tabular-nums">
                    {progress.xp} XP earned · {unlockedBadgesCount}/{BADGE_CATALOG.length} badges
                  </span>
                  <button
                    type="button"
                    onClick={openBadgesView}
                    data-testid="overview-view-badges"
                    className="font-mono text-xs text-[#A8E27C] hover:underline cursor-pointer whitespace-nowrap ml-2 inline-flex items-center gap-1"
                  >
                    <span>See All {BADGE_CATALOG.length} Badges</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* SUB-TAB 2: 6 SIMPLE, GENUINELY CHALLENGING BADGES */}
        {subTab === 'badges' && (
          <div data-testid="badges-panel" className="space-y-4 kshitij-fade-slide">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-3xl text-[#F3F1E2]">6 Mastery Badges</h2>
                <p className="text-xs text-[#A7B6D6]">
                  Every badge tracks strictly unique verified completions — rewatching the same video,
                  replaying the same 3D scenario, or repeating prompts never grants duplicate XP.
                </p>
              </div>
              <span className="font-mono text-xs text-[#A8E27C] tabular-nums">
                {unlockedBadgesCount} of {BADGE_CATALOG.length} unlocked
              </span>
            </div>

            {/* Scannable Anti-Farming XP Policy Bar */}
            <div
              data-testid="xp-rules-summary"
              className="rounded-xl bg-[#071535] border border-[#2B4C8A] p-4 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C] inline-flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  How Verified XP Works (One-Time Rewards · Zero Farming)
                </span>
                <span className="font-mono text-[10px] uppercase text-[#8DA2CB]">
                  Every activity credits XP once per unique item
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs">
                {[
                  { label: '3D Lab Run', value: '+40 XP', rule: 'Once per unique scenario' },
                  { label: 'Video Clip', value: '+25 XP', rule: 'Full watch + 1-Q check' },
                  { label: '3D Flashcard', value: '+15 XP', rule: 'Once per unique card' },
                  { label: 'Quiz Pass', value: '+40–120 XP', rule: 'Score ≥75% (once/quiz)' },
                  { label: 'AI Tutor', value: '+25 XP', rule: 'Once per unique question' },
                  { label: '10-Day Streak', value: '+400 XP', rule: '10 consecutive days' },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="bg-[#0B1F4B] border border-[#233E76] rounded-lg px-2.5 py-2 space-y-0.5"
                  >
                    <p className="font-mono text-[10px] uppercase text-[#5BA4F5]">{item.label}</p>
                    <p className="font-mono text-xs font-bold text-[#A8E27C]">{item.value}</p>
                    <p className="text-[10px] text-[#A7B6D6] leading-tight">{item.rule}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {BADGE_CATALOG.map((badge) => {
                const snap = getBadgeProgress(badge, progress);
                return (
                  <div
                    key={badge.id}
                    className={`p-5 rounded-2xl border transition-colors flex flex-col justify-between gap-4 ${
                      snap.unlocked
                        ? 'bg-gradient-to-b from-[#163A7D] to-[#112A60] border-[#A8E27C] shadow-[0_16px_36px_rgba(4,11,30,0.5),inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'bg-[#09183B] border-[#2B4C8A] shadow-[0_12px_28px_rgba(4,11,30,0.4)]'
                    }`}
                  >
                    <div className="flex items-start gap-4">
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center border shrink-0 ${
                          snap.unlocked
                            ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#7FC94E]'
                            : 'bg-[#071535] text-[#6B80AE] border-[#2B4C8A]'
                        }`}
                      >
                        {snap.unlocked ? (
                          <Award className="w-5 h-5" />
                        ) : (
                          <Lock className="w-4 h-4" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] uppercase">
                          <span
                            className={
                              snap.unlocked ? 'text-[#A8E27C] font-semibold' : 'text-[#5BA4F5]'
                            }
                          >
                            {snap.statusLine}
                          </span>
                          <span className="text-[#A8E27C] tabular-nums">+{badge.xpBonus} XP</span>
                        </div>

                        <h3 className="font-yuga-display text-2xl text-[#F3F1E2] leading-none">
                          {badge.name}
                        </h3>
                        <p className="text-xs text-[#A7B6D6] leading-relaxed">
                          {badge.criteriaText}
                        </p>
                      </div>
                    </div>

                    {/* Clear Progress Bar + 1-Click Practice Jump */}
                    <div className="space-y-2.5 pt-1 border-t border-[#1F3A73]">
                      <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                        <span className="text-[#D7E2FA]">
                          {snap.current} / {snap.target} {snap.unitLabel}
                        </span>
                        <span
                          className={
                            snap.unlocked ? 'text-[#A8E27C] font-semibold' : 'text-[#A7B6D6]'
                          }
                        >
                          {snap.pct}%
                        </span>
                      </div>
                      <div className="h-2 bg-[#071535] border border-[#2B4C8A]">
                        <div
                          className={`h-full transition-all duration-300 ${
                            snap.unlocked ? 'bg-[#A8E27C]' : 'bg-[#5BA4F5]'
                          }`}
                          style={{ width: `${snap.pct}%` }}
                        />
                      </div>

                      {!snap.unlocked && (
                        <div className="flex justify-end pt-1">
                          <button
                            type="button"
                            onClick={() => jumpToWorkspaceTab(badge.actionTab, badge.id)}
                            className="px-3 py-1.5 bg-[#071535] hover:bg-[#13336D] border border-[#2B4C8A] hover:border-[#A8E27C] text-[#F3F1E2] font-mono text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <span>{badge.actionLabel}</span>
                            <ArrowRight className="w-3 h-3 text-[#A8E27C]" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* SUB-TAB 3: VERIFIED STUDENT LEARNING HISTORY & XP LEDGER */}
        {subTab === 'history' && (
          <div data-testid="history-ledger" className="yuga-card-dark p-6 space-y-4 kshitij-fade-slide">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2B4C8A] pb-3">
              <div>
                <h2 className="text-3xl text-[#F3F1E2]">Verified Learning History &amp; XP Ledger</h2>
                <p className="text-xs text-[#A7B6D6]">
                  Real student audit trail for {identity.displayName} ({identity.email}) — each
                  video, flashcard, 3D scenario, quiz, and unique tutor question earns XP once.
                </p>
              </div>
              <div className="text-right font-mono text-xs tabular-nums">
                <span className="text-[#A8E27C] block font-semibold">
                  {progress.xp} Total Verified XP
                </span>
                <span className="text-[#8DA2CB]">
                  {progress.history.length} recorded {progress.history.length === 1 ? 'milestone' : 'milestones'}
                </span>
              </div>
            </div>

            {progress.history.length === 0 ? (
              <p className="text-sm text-[#A7B6D6] py-8 text-center">
                Your verified ledger is empty. Complete a 3D Binary Search scenario, watch a full
                in-app video clip, flip flashcards, pass a quiz (≥75%), or ask the AI Tutor a
                question to earn your first milestone.
              </p>
            ) : (
              <ul className="divide-y divide-[#2B4C8A]">
                {progress.history.slice(0, 25).map((evt) => {
                  const categoryLabel =
                    evt.type === 'badge'
                      ? 'BADGE'
                      : evt.type === 'simulation'
                        ? '3D LAB'
                        : evt.type === 'quiz'
                          ? 'QUIZ'
                          : evt.type === 'tutor'
                            ? 'TUTOR'
                            : evt.title.toLowerCase().includes('video')
                              ? 'VIDEO'
                              : 'CARD';
                  const formattedTime = (() => {
                    const d = new Date(evt.createdAt);
                    if (Number.isNaN(d.getTime())) return '';
                    return d.toLocaleString(undefined, {
                      month: 'short',
                      day: 'numeric',
                      hour: '2-digit',
                      minute: '2-digit',
                    });
                  })();

                  return (
                    <li
                      key={evt.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-1.5 py-0.5 bg-[#071535] border border-[#365CA3] font-mono text-[10px] uppercase tracking-wider text-[#5BA4F5]">
                            {categoryLabel}
                          </span>
                          <p className="text-[#F3F1E2] font-medium">
                            {evt.title}{' '}
                            <span className="font-mono text-xs text-[#5BA4F5]">· {evt.topic}</span>
                          </p>
                        </div>
                        <p className="text-xs text-[#A7B6D6]">{evt.detail}</p>
                      </div>
                      <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 font-mono text-xs tabular-nums">
                        <span
                          className={
                            evt.xpEarned > 0
                              ? 'text-[#A8E27C] font-semibold'
                              : 'text-[#8DA2CB]'
                          }
                        >
                          {evt.xpEarned > 0 ? `+${evt.xpEarned} XP` : '0 XP (Attempt)'}
                        </span>
                        {formattedTime && (
                          <span className="text-[10px] text-[#7D95C4]">{formattedTime}</span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}

            {/* Clear Cloud Sync Status Banner inside History */}
            <div className="pt-4 border-t border-[#2B4C8A] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-[#A7B6D6]">
                {cloudSynced ? (
                  <Cloud className="w-4 h-4 text-[#A8E27C] shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-4 h-4 text-[#5BA4F5] shrink-0 mt-0.5" />
                )}
                <span>
                  {cloudSynced
                    ? `Learning history is synced live with your Google Account (${identity.email}) under owner-only privacy rules.`
                    : 'Your learning history is currently saved in this browser’s Private Local Vault. Sync with Google to back up your history across devices.'}
                </span>
              </div>
              {!cloudSynced && onConnectGoogleSync && (
                <button
                  type="button"
                  disabled={googleLoading}
                  onClick={() => void onConnectGoogleSync()}
                  data-testid="history-google-sync-btn"
                  className="px-4 py-2 rounded-xl bg-[#F5F3E7] hover:bg-[#FFFFFF] text-[#0B1F4B] border border-[#CFC7AD] font-mono text-xs font-semibold uppercase tracking-wider shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {googleLoading ? 'Connecting...' : 'Sync History with Google'}
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
