import type { LearnerProgressData, TopicMasteryMap } from './identity';
import {
  BADGE_CATALOG,
  computeOverallMastery,
  computeRankFromXp,
  countReviewedFlashcards,
  countVerifiedTutorExchanges,
  countWatchedVideos,
  getBadgeProgress,
} from './gamification';
import { countCompletedByPrefix, REWARD_XP } from './rewards';
import type { WorkspaceTab } from '../components/TopNav';
import type { LearnSubTab } from '../components/ConceptAndFlashcardsSection';

export interface ActivityPillarAnalytics {
  id: 'simulation' | 'videos' | 'flashcards' | 'quizzes' | 'tutor' | 'badges';
  label: string;
  rule: string;
  completed: number;
  target: number;
  pct: number;
  earnedXp: number;
  accentColor: string;
  actionTab: WorkspaceTab;
  actionLearnSubTab?: LearnSubTab;
  actionLabel: string;
}

export interface TopicAnalyticsRow {
  key: keyof TopicMasteryMap;
  label: string;
  mastery: number;
  status: 'Mastered' | 'In Progress' | 'Needs Focus';
  recommendedTab: WorkspaceTab;
  recommendedLearnSub?: LearnSubTab;
}

export interface StudentAnalyticsSummary {
  totalXp: number;
  rankLevel: number;
  rankTitle: string;
  nextRankTitle: string | null;
  xpToNextRank: number;
  overallMasteryPct: number;
  syllabusCompletionPct: number;
  unlockedBadgesCount: number;
  totalBadgesCount: number;
  quizPassedCount: number;
  quizAttemptCount: number;
  quizPassRatePct: number;
  avgXpPerMilestone: number;
  pillars: ActivityPillarAnalytics[];
  topics: TopicAnalyticsRow[];
  strongestTopic: TopicAnalyticsRow;
  focusTopic: TopicAnalyticsRow;
}

const TOPIC_META: {
  key: keyof TopicMasteryMap;
  label: string;
  recommendedTab: WorkspaceTab;
  recommendedLearnSub?: LearnSubTab;
}[] = [
  { key: 'binary-search', label: 'Binary Search', recommendedTab: 'simulation' },
  { key: 'linear-search', label: 'Linear Search', recommendedTab: 'quizzes' },
  { key: 'complexity', label: 'Complexity Analysis', recommendedTab: 'learn', recommendedLearnSub: 'videos' },
  { key: 'divide-conquer', label: 'Divide & Conquer', recommendedTab: 'learn', recommendedLearnSub: 'path' },
  { key: 'trees-graphs', label: 'Trees & Holistic DSA', recommendedTab: 'tutor' },
];

export function computeStudentAnalytics(progress: LearnerProgressData): StudentAnalyticsSummary {
  const rank = computeRankFromXp(progress.xp);
  const overallMasteryPct = computeOverallMastery(progress.topicMastery);

  const uniqueSims = Math.max(
    countCompletedByPrefix(progress.completedLessons, 'sim:'),
    progress.simulationsRun
  );
  const uniqueVideos = countWatchedVideos(progress);
  const uniqueCards = countReviewedFlashcards(progress);
  const uniqueQuizzes = Math.max(
    countCompletedByPrefix(progress.completedLessons, 'quiz:'),
    progress.quizzesCompleted
  );
  const uniqueTutor = countVerifiedTutorExchanges(progress);

  const unlockedBadges = BADGE_CATALOG.filter((b) => getBadgeProgress(b, progress).unlocked);
  const badgeXp = unlockedBadges.reduce((sum, b) => sum + b.xpBonus, 0);

  // Derive actual quiz XP from verified history events when available, or deterministic baseline
  const quizHistoryEvents = (progress.history || []).filter((e) => e.type === 'quiz');
  const quizXpFromHistory = quizHistoryEvents.reduce((sum, e) => sum + Math.max(0, e.xpEarned), 0);
  const quizXp =
    quizXpFromHistory > 0
      ? quizXpFromHistory
      : uniqueQuizzes * (REWARD_XP.QUIZ_PASS_BASE + 3 * REWARD_XP.QUIZ_PASS_PER_CORRECT);

  const simXp = uniqueSims * REWARD_XP.SIMULATION_COMPLETE;
  const videoXp = uniqueVideos * REWARD_XP.VIDEO_COMPLETE;
  const cardXp = uniqueCards * REWARD_XP.FLASHCARD_REVIEW;
  const tutorXp = uniqueTutor * REWARD_XP.TUTOR_INSIGHT;

  const pillars: ActivityPillarAnalytics[] = [
    {
      id: 'simulation',
      label: '3D Citadel Lab',
      rule: '+40 XP once per unique scenario',
      completed: Math.min(10, uniqueSims),
      target: 10,
      pct: Math.min(100, Math.round((Math.min(10, uniqueSims) / 10) * 100)),
      earnedXp: simXp,
      accentColor: '#A8E27C',
      actionTab: 'simulation',
      actionLabel: 'Open 3D Lab',
    },
    {
      id: 'videos',
      label: 'Video Concept Clips',
      rule: '+25 XP once after full watch + 1-Q check',
      completed: uniqueVideos,
      target: 4,
      pct: Math.min(100, Math.round((uniqueVideos / 4) * 100)),
      earnedXp: videoXp,
      accentColor: '#5BA4F5',
      actionTab: 'learn',
      actionLearnSubTab: 'videos',
      actionLabel: 'Watch Videos',
    },
    {
      id: 'flashcards',
      label: '3D Active Flashcards',
      rule: '+15 XP once per unique card flipped',
      completed: uniqueCards,
      target: 8,
      pct: Math.min(100, Math.round((uniqueCards / 8) * 100)),
      earnedXp: cardXp,
      accentColor: '#67E8F9',
      actionTab: 'learn',
      actionLearnSubTab: 'concept',
      actionLabel: 'Review Cards',
    },
    {
      id: 'quizzes',
      label: 'Mastery Quizzes',
      rule: '+40–120 XP once per passed quiz (≥75%)',
      completed: Math.min(6, uniqueQuizzes),
      target: 6,
      pct: Math.min(100, Math.round((Math.min(6, uniqueQuizzes) / 6) * 100)),
      earnedXp: quizXp,
      accentColor: '#C4B5FD',
      actionTab: 'quizzes',
      actionLabel: 'Take Quiz',
    },
    {
      id: 'tutor',
      label: 'AI Tutor Insights',
      rule: '+25 XP once per unique CS question',
      completed: Math.min(12, uniqueTutor),
      target: 12,
      pct: Math.min(100, Math.round((Math.min(12, uniqueTutor) / 12) * 100)),
      earnedXp: tutorXp,
      accentColor: '#FDE68A',
      actionTab: 'tutor',
      actionLabel: 'Ask AI Tutor',
    },
    {
      id: 'badges',
      label: 'Mastery Badges',
      rule: 'One-time bonus XP per unlocked badge',
      completed: unlockedBadges.length,
      target: BADGE_CATALOG.length,
      pct: Math.min(100, Math.round((unlockedBadges.length / BADGE_CATALOG.length) * 100)),
      earnedXp: badgeXp,
      accentColor: '#34D399',
      actionTab: 'dashboard',
      actionLabel: 'View Badges',
    },
  ];

  // Syllabus completion across the 5 core learning activities (excluding bonus badge row)
  const corePillars = pillars.slice(0, 5);
  const syllabusCompletionPct = Math.round(
    corePillars.reduce((sum, p) => sum + p.pct, 0) / corePillars.length
  );

  const topics: TopicAnalyticsRow[] = TOPIC_META.map((t) => {
    const mastery = Math.max(0, Math.min(100, Math.round(progress.topicMastery[t.key] || 0)));
    const status: TopicAnalyticsRow['status'] =
      mastery >= 75 ? 'Mastered' : mastery >= 30 ? 'In Progress' : 'Needs Focus';
    return {
      key: t.key,
      label: t.label,
      mastery,
      status,
      recommendedTab: t.recommendedTab,
      recommendedLearnSub: t.recommendedLearnSub,
    };
  });

  const sortedByMastery = [...topics].sort((a, b) => b.mastery - a.mastery);
  const strongestTopic = sortedByMastery[0];
  const allZero = topics.every((t) => t.mastery === 0);
  const focusTopic = allZero ? topics[0] : sortedByMastery[sortedByMastery.length - 1];

  const quizAttemptCount = Math.max(uniqueQuizzes, quizHistoryEvents.length);
  const quizPassRatePct =
    quizAttemptCount > 0 ? Math.min(100, Math.round((uniqueQuizzes / quizAttemptCount) * 100)) : 0;

  const positiveMilestones = (progress.history || []).filter((e) => e.xpEarned > 0);
  const avgXpPerMilestone =
    positiveMilestones.length > 0
      ? Math.round(
          positiveMilestones.reduce((s, e) => s + e.xpEarned, 0) / positiveMilestones.length
        )
      : 0;

  return {
    totalXp: progress.xp,
    rankLevel: rank.level,
    rankTitle: rank.title,
    nextRankTitle: rank.nextTitle,
    xpToNextRank: Math.max(0, rank.nextXp - progress.xp),
    overallMasteryPct,
    syllabusCompletionPct,
    unlockedBadgesCount: unlockedBadges.length,
    totalBadgesCount: BADGE_CATALOG.length,
    quizPassedCount: uniqueQuizzes,
    quizAttemptCount,
    quizPassRatePct,
    avgXpPerMilestone,
    pillars,
    topics,
    strongestTopic,
    focusTopic,
  };
}
