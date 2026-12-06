import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LearnerProfileGate } from './components/LearnerProfileGate';
import { LaunchSplashOverlay } from './components/LaunchSplashOverlay';
import { TopNav, type WorkspaceTab } from './components/TopNav';
import { SimulationSection } from './components/SimulationSection';
import {
  ConceptAndFlashcardsSection,
  type LearnSubTab,
} from './components/ConceptAndFlashcardsSection';
import { AiTutorSection } from './components/AiTutorSection';
import { QuizSection } from './components/QuizSection';
import { DashboardSection } from './components/DashboardSection';
import { AnalyticsSection } from './components/AnalyticsSection';
import { CitadelCore3DCanvas } from './components/CitadelCore3DCanvas';
import { WorkspaceColumnNav } from './components/WorkspaceColumnNav';
import { PRESET_SCHOLAR_AVATARS } from './data/companions';
import type { ConceptVideoClip } from './data/curriculum';
import {
  clearActiveSessionOnly,
  computeIdentityKey,
  createEmptyLearnerProgress,
  ensureFreshResetEpoch,
  loadActiveSessionLocal,
  resetLearnerProgressLocal,
  resolveLearnerSignIn,
  saveLearnerProgressLocal,
  updateLearnerPhotoLocal,
  type LearnerIdentity,
  type LearnerProgressData,
  type SavedTutorMessage,
  type TopicMasteryMap,
} from './lib/identity';
import {
  computeUpdatedStreak,
  evaluateEarnedBadges,
} from './lib/gamification';
import {
  applyFlashcardReview,
  applyQuizSubmission,
  applySimulationCompletion,
  applyTutorMessage,
  applyVideoCompletion,
  sanitizeLearnerProgress,
  type RewardOutcome,
} from './lib/rewards';
import {
  auth,
  formatFirebaseAuthError,
  onAuthStateChanged,
  signInWithGooglePopup,
  signOutGoogle,
  subscribeCloudLearnerProfile,
  syncAddCloudHistoryEvent,
  syncAddCloudTutorMessage,
  syncLoadCloudLearnerData,
  syncResetCloudLearnerData,
  syncSaveCloudProfile,
  testFirestoreConnection,
} from './lib/firebase';

function mapDetectedTopicToKey(topicText?: string): keyof TopicMasteryMap {
  const lower = (topicText || '').toLowerCase();
  if (lower.includes('linear')) return 'linear-search';
  if (lower.includes('complex') || lower.includes('big-o') || lower.includes('overflow')) {
    return 'complexity';
  }
  if (lower.includes('divide') || lower.includes('sort') || lower.includes('rotated')) {
    return 'divide-conquer';
  }
  if (lower.includes('tree') || lower.includes('graph') || lower.includes('dp') || lower.includes('pointer')) {
    return 'trees-graphs';
  }
  return 'binary-search';
}

function prefersReducedMotionNow(): boolean {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function mergeProgressSnapshots(
  local: LearnerProgressData,
  remote: Partial<LearnerProgressData>
): LearnerProgressData {
  const mergedCompleted = Array.from(
    new Set([...local.completedLessons, ...(remote.completedLessons || [])])
  );
  const mergedFlashcards = Array.from(
    new Set([...local.flashcardsReviewed, ...(remote.flashcardsReviewed || [])])
  );
  const mergedMastery: TopicMasteryMap = {
    'binary-search': Math.max(
      local.topicMastery['binary-search'],
      remote.topicMastery?.['binary-search'] ?? 0
    ),
    'linear-search': Math.max(
      local.topicMastery['linear-search'],
      remote.topicMastery?.['linear-search'] ?? 0
    ),
    complexity: Math.max(local.topicMastery.complexity, remote.topicMastery?.complexity ?? 0),
    'divide-conquer': Math.max(
      local.topicMastery['divide-conquer'],
      remote.topicMastery?.['divide-conquer'] ?? 0
    ),
    'trees-graphs': Math.max(
      local.topicMastery['trees-graphs'],
      remote.topicMastery?.['trees-graphs'] ?? 0
    ),
  };

  const merged: LearnerProgressData = {
    ...local,
    photoURL: local.photoURL || remote.photoURL,
    xp: Math.max(local.xp, remote.xp ?? 0),
    streakDays: Math.max(local.streakDays, remote.streakDays ?? 1),
    lastStudyDate:
      remote.lastStudyDate && remote.lastStudyDate > local.lastStudyDate
        ? remote.lastStudyDate
        : local.lastStudyDate,
    totalStudySeconds: Math.max(local.totalStudySeconds, remote.totalStudySeconds ?? 0),
    completedLessons: mergedCompleted,
    flashcardsReviewed: mergedFlashcards,
    simulationsRun: Math.max(local.simulationsRun, remote.simulationsRun ?? 0),
    quizzesCompleted: Math.max(local.quizzesCompleted, remote.quizzesCompleted ?? 0),
    topicMastery: mergedMastery,
    earnedBadges: Array.from(new Set([...local.earnedBadges, ...(remote.earnedBadges || [])])),
    history:
      remote.history && remote.history.length > local.history.length ? remote.history : local.history,
    tutorMessages:
      remote.tutorMessages && remote.tutorMessages.length > local.tutorMessages.length
        ? remote.tutorMessages
        : local.tutorMessages,
  };

  return sanitizeLearnerProgress({
    ...merged,
    earnedBadges: evaluateEarnedBadges(merged),
  });
}

function AppShell() {
  const [identity, setIdentity] = useState<LearnerIdentity | null>(null);
  const [progress, setProgress] = useState<LearnerProgressData | null>(null);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('dashboard');
  const [learnSubTab, setLearnSubTab] = useState<LearnSubTab>('videos');
  const [showLaunchSplash, setShowLaunchSplash] = useState(false);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [privacyNotice, setPrivacyNotice] = useState<string | null>(null);
  const [signedOutNotice, setSignedOutNotice] = useState<string | null>(null);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [injectedTutorPrompt, setInjectedTutorPrompt] = useState<string | null>(null);
  // Server-issued signed session token held strictly in memory (never written to localStorage)
  const [, setAuthSessionToken] = useState<string | null>(null);

  const cloudSaveTimerRef = useRef<number | null>(null);
  const lastHandledGoogleUidRef = useRef<string | null>(null);
  // Guarantees Google Sign-In / Sync always opens the 3D landing showcase even when onAuthStateChanged fires first
  const pendingGoogleSplashRef = useRef(false);

  const selectWorkspaceTab = useCallback(
    (tab: WorkspaceTab, nextLearnSub?: LearnSubTab) => {
      if (nextLearnSub) {
        setLearnSubTab(nextLearnSub);
      } else if (tab === 'learn') {
        setLearnSubTab((prev) => prev || 'videos');
      }
      setActiveTab(tab);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  // Startup Firestore connectivity test + one-time fresh reset epoch + restore active session or ?autostart=1
  useEffect(() => {
    void testFirestoreConnection();
    ensureFreshResetEpoch(window.localStorage);

    const params = new URLSearchParams(window.location.search);
    const activeLocal = loadActiveSessionLocal(window.localStorage);
    if (activeLocal) {
      const today = new Date().toISOString().slice(0, 10);
      const updatedStreak = computeUpdatedStreak(
        activeLocal.progress.lastStudyDate,
        activeLocal.progress.streakDays,
        today
      );
      const refreshed = sanitizeLearnerProgress({
        ...activeLocal.progress,
        streakDays: updatedStreak,
        lastStudyDate: today,
      });
      setIdentity({
        ...activeLocal.identity,
        photoURL: activeLocal.identity.photoURL || activeLocal.progress.photoURL,
      });
      setProgress(refreshed);
      saveLearnerProgressLocal(activeLocal.identity, refreshed, window.localStorage);
      if (activeLocal.identity.authMode === 'google' && auth.currentUser?.uid) {
        setCloudSynced(true);
      }
      return;
    }

    if (params.get('autostart') === '1') {
      const demoIdentity: LearnerIdentity = {
        displayName: 'Astralis Scholar',
        email: 'scholar@astralis.edu',
        authMode: 'profile',
        photoURL: PRESET_SCHOLAR_AVATARS[0].src,
      };
      const res = resolveLearnerSignIn(demoIdentity, window.localStorage);
      setIdentity({
        ...demoIdentity,
        photoURL: res.progress.photoURL || demoIdentity.photoURL,
      });
      setProgress(res.progress);
      setActiveTab('dashboard');
      if (params.get('tour') === '1') {
        setShowLaunchSplash(true);
      }
    }
  }, []);

  // Unified Google Auth session synchronization
  const applyGoogleUserSession = useCallback(
    async (
      user: { uid: string; displayName: string | null; email: string | null; photoURL: string | null },
      triggerSplash = false
    ) => {
      if (!user.email) return;

      const shouldShowSplash = triggerSplash || pendingGoogleSplashRef.current;

      // If onAuthStateChanged already processed this UID earlier, still honour an explicit splash request
      if (lastHandledGoogleUidRef.current === user.uid) {
        if (shouldShowSplash) {
          pendingGoogleSplashRef.current = false;
          if (!prefersReducedMotionNow()) {
            setShowLaunchSplash(true);
          }
        }
        return;
      }

      lastHandledGoogleUidRef.current = user.uid;
      pendingGoogleSplashRef.current = false;

      const googleIdentity: LearnerIdentity = {
        displayName: user.displayName || user.email.split('@')[0] || 'Google Scholar',
        email: user.email,
        authMode: 'google',
        uid: user.uid,
        photoURL: user.photoURL || undefined,
      };

      const localTransition = resolveLearnerSignIn(googleIdentity, window.localStorage);
      const hydratedIdentity: LearnerIdentity = {
        ...googleIdentity,
        photoURL: googleIdentity.photoURL || localTransition.progress.photoURL,
      };

      const cleanLocal = sanitizeLearnerProgress(localTransition.progress);
      setIdentity(hydratedIdentity);
      setProgress(cleanLocal);
      setActiveTab('dashboard');
      if (shouldShowSplash && !prefersReducedMotionNow()) {
        setShowLaunchSplash(true);
      }
      setPrivacyNotice(
        localTransition.clearedForPrivacy
          ? 'Switched Google account — previous local history cleared for privacy.'
          : 'Signed in with Google — real-time cloud sync active for your progress and learning history.'
      );

      try {
        const cloudResetKey = `astralis_cloud_fresh_v2::${user.uid}`;
        if (window.localStorage.getItem(cloudResetKey) !== 'done') {
          const freshCloud = await syncResetCloudLearnerData(user.uid, hydratedIdentity);
          window.localStorage.setItem(cloudResetKey, 'done');
          setProgress(freshCloud);
          saveLearnerProgressLocal(hydratedIdentity, freshCloud, window.localStorage);
          setCloudSynced(true);
          setPrivacyNotice(
            'Signed in with Google — previous test history cleared and fresh real-time cloud sync is now active.'
          );
          return;
        }

        const cloudData = await syncLoadCloudLearnerData(user.uid, hydratedIdentity);
        if (cloudData) {
          const merged = mergeProgressSnapshots(cleanLocal, {
            ...cloudData,
            photoURL: hydratedIdentity.photoURL || cloudData.photoURL,
          });
          setProgress(merged);
          saveLearnerProgressLocal(hydratedIdentity, merged, window.localStorage);
          setCloudSynced(true);
        }
      } catch (err) {
        console.warn('Cloud profile sync fell back to isolated local vault:', err);
      }
    },
    []
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      if (!user) {
        lastHandledGoogleUidRef.current = null;
        setCloudSynced(false);
        return;
      }
      void applyGoogleUserSession(user, pendingGoogleSplashRef.current);
    });
    return unsub;
  }, [applyGoogleUserSession]);

  const persistProgress = useCallback(
    (nextIdentity: LearnerIdentity, nextProgress: LearnerProgressData, immediate = false) => {
      saveLearnerProgressLocal(nextIdentity, nextProgress, window.localStorage);
      if (
        nextIdentity.authMode === 'google' &&
        nextIdentity.uid &&
        auth.currentUser?.uid === nextIdentity.uid
      ) {
        if (cloudSaveTimerRef.current) {
          window.clearTimeout(cloudSaveTimerRef.current);
          cloudSaveTimerRef.current = null;
        }
        if (immediate) {
          void syncSaveCloudProfile(nextIdentity.uid, nextProgress).catch(() => {});
        } else {
          cloudSaveTimerRef.current = window.setTimeout(() => {
            void syncSaveCloudProfile(nextIdentity.uid!, nextProgress).catch(() => {});
          }, 1800);
        }
      }
    },
    []
  );

  // Real-time Firestore listener when signed in with Google
  useEffect(() => {
    if (!identity || identity.authMode !== 'google' || !identity.uid || !cloudSynced) return;
    const unsubscribe = subscribeCloudLearnerProfile(identity.uid, identity, (remotePatch) => {
      setProgress((prev) => {
        if (!prev) return prev;
        const merged = mergeProgressSnapshots(prev, remotePatch);
        saveLearnerProgressLocal(identity, merged, window.localStorage);
        return merged;
      });
    });
    return unsubscribe;
  }, [identity, cloudSynced]);

  // Real-time cross-tab sync when the same learner profile is open in multiple browser tabs
  useEffect(() => {
    if (!identity) return;
    const expectedVaultKey = `kshitij_teach_vault_v1::${computeIdentityKey(
      identity.displayName,
      identity.email
    )}`;
    const onStorageChange = (event: StorageEvent) => {
      if (event.key !== expectedVaultKey || !event.newValue) return;
      try {
        const incoming = JSON.parse(event.newValue) as LearnerProgressData;
        if (!incoming || incoming.identityKey !== computeIdentityKey(identity.displayName, identity.email)) {
          return;
        }
        setProgress((prev) => (prev ? mergeProgressSnapshots(prev, incoming) : incoming));
      } catch {
        // Ignore malformed storage writes
      }
    };
    window.addEventListener('storage', onStorageChange);
    return () => window.removeEventListener('storage', onStorageChange);
  }, [identity]);

  // Live 1-second Study Time Tracker with throttled local (5s) + cloud (15s) persistence
  const progressLatestRef = useRef<LearnerProgressData | null>(null);
  progressLatestRef.current = progress;

  useEffect(() => {
    if (!identity || !progress) return;
    let tickCount = 0;

    const flushCurrentProgress = (alsoSyncCloud: boolean) => {
      const latest = progressLatestRef.current;
      if (!latest) return;
      saveLearnerProgressLocal(identity, latest, window.localStorage);
      if (
        alsoSyncCloud &&
        identity.authMode === 'google' &&
        identity.uid &&
        auth.currentUser?.uid === identity.uid
      ) {
        void syncSaveCloudProfile(identity.uid, latest).catch(() => {});
      }
    };

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      tickCount += 1;
      setProgress((prev) => {
        if (!prev) return prev;
        const next: LearnerProgressData = {
          ...prev,
          totalStudySeconds: prev.totalStudySeconds + 1,
        };
        if (tickCount % 5 === 0) {
          saveLearnerProgressLocal(identity, next, window.localStorage);
        }
        if (
          tickCount % 15 === 0 &&
          identity.authMode === 'google' &&
          identity.uid &&
          auth.currentUser?.uid === identity.uid
        ) {
          void syncSaveCloudProfile(identity.uid, next).catch(() => {});
        }
        return next;
      });
    }, 1000);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushCurrentProgress(true);
      }
    };
    const handleBeforeUnload = () => {
      flushCurrentProgress(false);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
      flushCurrentProgress(false);
    };
  }, [identity, Boolean(progress)]);

  const commitRewardOutcome = useCallback(
    (
      compute: (base: LearnerProgressData) => RewardOutcome,
      newTutorMessage?: SavedTutorMessage
    ) => {
      if (!identity) return;
      setProgress((prev) => {
        const base = prev || {
          ...createEmptyLearnerProgress(identity.displayName, identity.email),
          ...(identity.photoURL ? { photoURL: identity.photoURL } : {}),
        };
        const outcome = compute(base);
        if (outcome.next === base) {
          return prev;
        }

        const reconciledNext = sanitizeLearnerProgress(outcome.next);
        persistProgress(identity, reconciledNext, true);

        if (
          identity.authMode === 'google' &&
          identity.uid &&
          auth.currentUser?.uid === identity.uid
        ) {
          for (const ev of outcome.createdEvents) {
            void syncAddCloudHistoryEvent(identity.uid, ev).catch(() => {});
          }
          if (newTutorMessage) {
            void syncAddCloudTutorMessage(identity.uid, newTutorMessage).catch(() => {});
          }
        }
        return reconciledNext;
      });
    },
    [identity, persistProgress]
  );

  const handleResetProgress = useCallback(async () => {
    if (!identity) return;
    const freshLocal = resetLearnerProgressLocal(identity, window.localStorage);
    setProgress(freshLocal);
    if (
      identity.authMode === 'google' &&
      identity.uid &&
      auth.currentUser?.uid === identity.uid
    ) {
      await syncResetCloudLearnerData(identity.uid, identity);
    }
    setPrivacyNotice(
      `Fresh start complete for ${identity.displayName} — all XP, badges, and activity history have been cleared.`
    );
  }, [identity]);

  // Password-verified Profile Submit Handler -> Plays 3D AI Companion Landing Showcase -> Opens Workspace
  const handleProfileSubmit = (
    displayName: string,
    email: string,
    photoURL?: string,
    sessionToken?: string,
    isNewAccount?: boolean
  ) => {
    setAuthError(null);
    setSignedOutNotice(null);
    setAuthSessionToken(sessionToken || null);
    const nextIdentity: LearnerIdentity = {
      displayName,
      email,
      authMode: 'profile',
      photoURL: photoURL || undefined,
    };
    const transition = resolveLearnerSignIn(nextIdentity, window.localStorage);
    const resolvedPhoto = photoURL || transition.progress.photoURL;
    const cleanProgress = sanitizeLearnerProgress({
      ...transition.progress,
      photoURL: resolvedPhoto,
    });
    setIdentity({ ...nextIdentity, photoURL: resolvedPhoto });
    setProgress(cleanProgress);
    saveLearnerProgressLocal({ ...nextIdentity, photoURL: resolvedPhoto }, cleanProgress, window.localStorage);
    setCloudSynced(false);
    setActiveTab('dashboard');
    if (!prefersReducedMotionNow()) {
      setShowLaunchSplash(true);
    }
    window.scrollTo({ top: 0, behavior: 'auto' });

    if (transition.restoredPreviousHistory) {
      setPrivacyNotice(
        `Welcome back, ${displayName} — password verified and your saved learning history was restored.`
      );
    } else if (transition.clearedForPrivacy) {
      setPrivacyNotice(
        'Switched verified learner account — previous session data was cleared to protect privacy.'
      );
    } else {
      setPrivacyNotice(
        isNewAccount
          ? `Account created for ${displayName} (${email}). Your password-protected progress vault is active.`
          : `Signed in as ${displayName} (${email}). Your progress is now being tracked.`
      );
    }
  };

  const handleUpdateProfilePhoto = useCallback(
    (newPhotoURL: string) => {
      if (!identity) return;
      const baseProgress =
        progressLatestRef.current || createEmptyLearnerProgress(identity.displayName, identity.email);
      const updated = updateLearnerPhotoLocal(identity, newPhotoURL, baseProgress, window.localStorage);
      setIdentity(updated.identity);
      setProgress(updated.progress);
      persistProgress(updated.identity, updated.progress);
    },
    [identity, persistProgress]
  );

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSignedOutNotice(null);
    setGoogleLoading(true);
    // Set ref BEFORE popup resolves so onAuthStateChanged never swallows the 3D landing showcase
    pendingGoogleSplashRef.current = true;
    try {
      const user = await signInWithGooglePopup();
      await applyGoogleUserSession(user, true);
      window.scrollTo({ top: 0, behavior: 'auto' });
    } catch (err) {
      pendingGoogleSplashRef.current = false;
      setAuthError(formatFirebaseAuthError(err));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSignOut = async () => {
    const prevName = identity?.displayName;
    if (cloudSaveTimerRef.current) {
      window.clearTimeout(cloudSaveTimerRef.current);
      cloudSaveTimerRef.current = null;
    }
    lastHandledGoogleUidRef.current = null;
    pendingGoogleSplashRef.current = false;
    clearActiveSessionOnly(window.localStorage);
    try {
      await signOutGoogle();
    } catch {
      // Ignore if not signed into Firebase Auth
    }
    setIdentity(null);
    setProgress(null);
    setAuthSessionToken(null);
    setCloudSynced(false);
    setShowLaunchSplash(false);
    setActiveTab('dashboard');
    setLearnSubTab('videos');
    setInjectedTutorPrompt(null);
    setPrivacyNotice(null);
    setSignedOutNotice(
      `Signed out${prevName ? ` (${prevName})` : ''}. Sign back in with your registered Email and Password to restore your history, or register a new learner account.`
    );
  };

  const handleSimulationCompleted = useCallback(
    (summary: { array: number[]; target: number; inspections: number }) => {
      commitRewardOutcome((prev) => applySimulationCompletion(prev, summary));
    },
    [commitRewardOutcome]
  );

  const handleVideoWatched = useCallback(
    (clip: ConceptVideoClip) => {
      commitRewardOutcome((prev) => applyVideoCompletion(prev, clip));
    },
    [commitRewardOutcome]
  );

  const handleFlashcardReviewed = useCallback(
    (cardId: string) => {
      commitRewardOutcome((prev) => applyFlashcardReview(prev, cardId));
    },
    [commitRewardOutcome]
  );

  const handleAppendTutorMessage = useCallback(
    (msg: SavedTutorMessage, topicBoost?: string, sourceUserPrompt?: string) => {
      const topicKey = mapDetectedTopicToKey(topicBoost || msg.topic);
      commitRewardOutcome(
        (prev) =>
          applyTutorMessage(prev, {
            message: msg,
            topicKey,
            sourceUserPrompt,
          }),
        msg
      );
    },
    [commitRewardOutcome]
  );

  const handleResetGuidedMessages = useCallback(() => {
    if (!identity) return;
    setProgress((prev) => {
      if (!prev) return prev;
      const next: LearnerProgressData = {
        ...prev,
        tutorMessages: prev.tutorMessages.filter((m) => m.mode !== 'guided'),
      };
      persistProgress(identity, next);
      return next;
    });
  }, [identity, persistProgress]);

  const handleResetHolisticMessages = useCallback(() => {
    if (!identity) return;
    setProgress((prev) => {
      if (!prev) return prev;
      const next: LearnerProgressData = {
        ...prev,
        tutorMessages: prev.tutorMessages.filter((m) => m.mode !== 'holistic'),
      };
      persistProgress(identity, next);
      return next;
    });
  }, [identity, persistProgress]);

  const handleQuizCompleted = useCallback(
    (result: {
      quizId: string;
      quizTitle: string;
      topicKey: keyof TopicMasteryMap;
      topicLabel: string;
      score: number;
      total: number;
    }) => {
      commitRewardOutcome((prev) => applyQuizSubmission(prev, result));
    },
    [commitRewardOutcome]
  );

  const handleJumpToTopicInTutor = useCallback(
    (prompt: string) => {
      setInjectedTutorPrompt(prompt);
      selectWorkspaceTab('tutor');
    },
    [selectWorkspaceTab]
  );

  const handleLaunchComplete = useCallback(
    (targetTab?: WorkspaceTab) => {
      setShowLaunchSplash(false);
      if (targetTab) {
        selectWorkspaceTab(targetTab);
      }
    },
    [selectWorkspaceTab]
  );

  if (!identity || !progress) {
    return (
      <LearnerProfileGate
        onSubmitProfile={handleProfileSubmit}
        onGoogleSignIn={handleGoogleSignIn}
        googleLoading={googleLoading}
        authError={authError}
        lastSignedOutNotice={signedOutNotice}
      />
    );
  }

  return (
    <div className="relative min-h-screen bg-[#071535] text-[#F3F1E2] flex flex-col overflow-x-clip">
      {/* Subtle live 3D Citadel twilight backdrop synced to the active workspace tab */}
      <div
        aria-hidden="true"
        className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
      >
        <CitadelCore3DCanvas
          progress={0}
          paused={showLaunchSplash || activeTab === 'simulation'}
          subtleAtmosphere
          workspaceCinematics
          activeStage={activeTab === 'analytics' ? 'dashboard' : activeTab}
          interactiveParallax
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(circle at 50% 24%, rgba(7, 21, 53, 0.68) 0%, rgba(5, 14, 38, 0.86) 66%, rgba(4, 10, 28, 0.94) 100%)',
          }}
        />
      </div>

      {showLaunchSplash && (
        <LaunchSplashOverlay
          learnerName={identity.displayName}
          learnerPhotoURL={identity.photoURL}
          onComplete={handleLaunchComplete}
        />
      )}

      <TopNav
        identity={identity}
        activeTab={activeTab}
        onSelectTab={(tab) => {
          selectWorkspaceTab(tab, tab === 'learn' ? 'videos' : undefined);
        }}
        onSignOut={handleSignOut}
      />

      {/* Column-wise Workspace Layout: Persistent Left Column Tab Rail + Dedicated Active Tab Panel */}
      <div className="relative z-10 flex-1 flex">
        <WorkspaceColumnNav
          activeTab={activeTab}
          progress={progress}
          onSelectTab={(tab) => {
            selectWorkspaceTab(tab, tab === 'learn' ? 'videos' : undefined);
          }}
          onReplayIntro={() => setShowLaunchSplash(true)}
        />

        <main className="flex-1 min-w-0 py-2 md:py-4">
          {activeTab === 'dashboard' && (
            <div key="tab-dashboard" className="kshitij-fade-slide">
              <DashboardSection
                identity={identity}
                progress={progress}
                privacyNotice={privacyNotice}
                cloudSynced={cloudSynced}
                googleLoading={googleLoading}
                onConnectGoogleSync={handleGoogleSignIn}
                onUpdateProfilePhoto={handleUpdateProfilePhoto}
                onResetProgress={handleResetProgress}
                onSelectTab={(tab, nextLearnSub) => selectWorkspaceTab(tab, nextLearnSub)}
                onReplayIntro={() => setShowLaunchSplash(true)}
              />
            </div>
          )}

          {activeTab === 'analytics' && (
            <div key="tab-analytics" className="kshitij-fade-slide">
              <AnalyticsSection
                identity={identity}
                progress={progress}
                cloudSynced={cloudSynced}
                onSelectTab={(tab, nextLearnSub) => selectWorkspaceTab(tab, nextLearnSub)}
              />
            </div>
          )}

          {activeTab === 'simulation' && (
            <div key="tab-simulation" className="kshitij-fade-slide">
              <SimulationSection
                completedLessons={progress.completedLessons}
                onSimulationCompleted={handleSimulationCompleted}
              />
            </div>
          )}

          {activeTab === 'learn' && (
            <div key="tab-learn" className="kshitij-fade-slide">
              <ConceptAndFlashcardsSection
                topicMastery={progress.topicMastery}
                reviewedFlashcards={progress.flashcardsReviewed}
                completedLessons={progress.completedLessons}
                initialSubTab={learnSubTab}
                onFlashcardReviewed={handleFlashcardReviewed}
                onVideoWatched={handleVideoWatched}
                onJumpToTopicInTutor={handleJumpToTopicInTutor}
                onSwitchMainTab={(tab) => selectWorkspaceTab(tab)}
              />
            </div>
          )}

          {activeTab === 'tutor' && (
            <div key="tab-tutor" className="kshitij-fade-slide">
              <AiTutorSection
                learnerName={identity.displayName}
                savedMessages={progress.tutorMessages}
                injectedPrompt={injectedTutorPrompt}
                onClearInjectedPrompt={() => setInjectedTutorPrompt(null)}
                onAppendTutorMessage={handleAppendTutorMessage}
                onResetGuidedMessages={handleResetGuidedMessages}
                onResetHolisticMessages={handleResetHolisticMessages}
              />
            </div>
          )}

          {activeTab === 'quizzes' && (
            <div key="tab-quizzes" className="kshitij-fade-slide">
              <QuizSection
                completedLessons={progress.completedLessons}
                onQuizCompleted={handleQuizCompleted}
              />
            </div>
          )}
        </main>
      </div>

      <footer className="relative z-10 bg-[#071535]/95 border-t border-[#2B4C8A] py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono text-[#A7B6D6] text-center sm:text-left">
          <p className="text-[#F3F1E2]">
            ASTRALIS — The AI Learning Companion · Teach, Don’t Tell
          </p>
          <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-4 gap-y-2 sm:gap-5">
            {(
              [
                ['dashboard', 'Dashboard'],
                ['analytics', 'Analytics'],
                ['simulation', '3D Lab'],
                ['learn', 'Learn'],
                ['tutor', 'AI Tutor'],
                ['quizzes', 'Quizzes'],
              ] as [WorkspaceTab, string][]
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => selectWorkspaceTab(tabId, tabId === 'learn' ? 'videos' : undefined)}
                className={`cursor-pointer transition-colors ${
                  activeTab === tabId ? 'text-[#A8E27C]' : 'hover:text-[#F3F1E2]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
