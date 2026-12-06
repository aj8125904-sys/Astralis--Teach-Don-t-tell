import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Globe,
  Lock,
  Play,
  ShieldCheck,
  Video,
} from 'lucide-react';
import { CONCEPT_VIDEO_CLIPS, type ConceptVideoClip } from '../data/curriculum';
import {
  evaluateReelWatchGate,
  evaluateVideoWatchGate,
  REEL_MIN_SECONDS_PER_BEAT,
} from '../lib/rewards';

type VideoAudioLanguage = 'en' | 'hi';

interface VideoClipsPanelProps {
  completedLessons: string[];
  onVideoWatched: (clip: ConceptVideoClip) => void;
  onOpenSimulation: () => void;
}

function formatTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

export function VideoClipsPanel({
  completedLessons,
  onVideoWatched,
  onOpenSimulation,
}: VideoClipsPanelProps) {
  const [selectedClipId, setSelectedClipId] = useState<string>(CONCEPT_VIDEO_CLIPS[0].id);
  const [isPlayingEmbed, setIsPlayingEmbed] = useState(false);
  const [playerMode, setPlayerMode] = useState<'youtube' | 'summary'>('youtube');
  const [audioLang, setAudioLang] = useState<VideoAudioLanguage>('en');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [summaryStep, setSummaryStep] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [verifiedWatchSec, setVerifiedWatchSec] = useState(0);
  const [videoEnded, setVideoEnded] = useState(false);
  const [skipWarning, setSkipWarning] = useState<string | null>(null);
  const [stepDwellSeconds, setStepDwellSeconds] = useState<number[]>(() =>
    CONCEPT_VIDEO_CLIPS[0].captions.map(() => 0)
  );
  const [selectedCheckOption, setSelectedCheckOption] = useState<number | null>(null);
  const [checkFeedback, setCheckFeedback] = useState<string | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const langMenuRef = useRef<HTMLDivElement | null>(null);
  const ytTimeSyncedRef = useRef(false);
  const ytPlayerStateRef = useRef<number>(-1);
  const lastYtTimeRef = useRef<number>(0);
  const watchedBucketsRef = useRef<Set<number>>(new Set());

  const activeClip =
    CONCEPT_VIDEO_CLIPS.find((clip) => clip.id === selectedClipId) || CONCEPT_VIDEO_CLIPS[0];
  const isWatched = completedLessons.includes(activeClip.id);
  const watchedCount = CONCEPT_VIDEO_CLIPS.filter((c) => completedLessons.includes(c.id)).length;

  const activeYouTubeId = audioLang === 'hi' ? activeClip.youtubeIdHi : activeClip.youtubeId;
  const activeCreator = audioLang === 'hi' ? activeClip.creatorHi : activeClip.creator;

  const activeStepIndex = useMemo(() => {
    if (playerMode === 'summary') {
      return Math.min(summaryStep, activeClip.captions.length - 1);
    }
    const idx = activeClip.captions.findIndex(
      (cue) => currentSec >= cue.startSec && currentSec < cue.endSec
    );
    if (idx !== -1) return idx;
    return currentSec >= activeClip.durationSec ? activeClip.captions.length - 1 : 0;
  }, [activeClip, currentSec, summaryStep, playerMode]);

  const activeStepCue = activeClip.captions[activeStepIndex] || activeClip.captions[0];

  const youtubeGate = useMemo(
    () =>
      evaluateVideoWatchGate({
        durationSec: activeClip.durationSec,
        verifiedWatchSeconds: verifiedWatchSec,
        videoEnded,
      }),
    [activeClip.durationSec, verifiedWatchSec, videoEnded]
  );

  const summaryGate = useMemo(
    () => evaluateReelWatchGate(stepDwellSeconds, activeClip.captions.length),
    [stepDwellSeconds, activeClip.captions.length]
  );

  // Close in-player audio language dropdown on outside click
  useEffect(() => {
    if (!langMenuOpen) return;
    const handleOutsideClick = (event: MouseEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(event.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [langMenuOpen]);

  // Listen for YouTube IFrame API playback time + playerState updates (`infoDelivery`)
  useEffect(() => {
    if (!isPlayingEmbed || playerMode !== 'youtube') return;

    const handleMessage = (event: MessageEvent) => {
      if (
        typeof event.origin === 'string' &&
        !event.origin.includes('youtube.com') &&
        !event.origin.includes('youtube-nocookie.com')
      ) {
        return;
      }
      if (typeof event.data !== 'string') return;
      try {
        const parsed = JSON.parse(event.data);
        if (parsed?.event === 'infoDelivery' && parsed?.info) {
          if (typeof parsed.info.playerState === 'number') {
            ytPlayerStateRef.current = parsed.info.playerState;
            if (parsed.info.playerState === 0) {
              setVideoEnded(true);
            }
          }
          if (
            typeof parsed.info.currentTime === 'number' &&
            Number.isFinite(parsed.info.currentTime)
          ) {
            ytTimeSyncedRef.current = true;
            const nowSec = Math.max(0, parsed.info.currentTime);
            const prevSec = lastYtTimeRef.current;
            const delta = nowSec - prevSec;

            // Count ONLY genuine sequential playback while video is actively playing & tab visible
            if (
              document.visibilityState !== 'hidden' &&
              (ytPlayerStateRef.current === 1 || ytPlayerStateRef.current === -1)
            ) {
              if (delta > 0 && delta <= 3) {
                const startBucket = Math.floor(prevSec);
                const endBucket = Math.floor(nowSec);
                for (let b = startBucket; b <= endBucket; b += 1) {
                  if (b >= 0) {
                    watchedBucketsRef.current.add(b);
                  }
                }
                setVerifiedWatchSec(Math.min(activeClip.durationSec, watchedBucketsRef.current.size));
                setSkipWarning(null);
              } else if (delta > 3 && !isWatched) {
                setSkipWarning(
                  'Skipping ahead does not count toward full-video XP — watch continuously to unlock +25 XP.'
                );
              }
            }
            lastYtTimeRef.current = nowSec;
            setCurrentSec(Math.min(activeClip.durationSec, nowSec));
          }
        }
      } catch {
        // Ignore non-JSON postMessage frames
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [activeClip.durationSec, isPlayingEmbed, isWatched, playerMode]);

  // Fallback sequential watch timer (only ticks while actively playing & tab visible; pauses if YT paused/ended)
  useEffect(() => {
    if (!isPlayingEmbed || playerMode !== 'youtube') return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      if (ytPlayerStateRef.current === 2 || ytPlayerStateRef.current === 0) return;

      if (!ytTimeSyncedRef.current) {
        setCurrentSec((prev) => {
          const next = Math.min(activeClip.durationSec, prev + 1);
          const bucket = Math.floor(prev);
          if (bucket >= 0 && bucket < activeClip.durationSec) {
            watchedBucketsRef.current.add(bucket);
            setVerifiedWatchSec(Math.min(activeClip.durationSec, watchedBucketsRef.current.size));
          }
          if (next >= activeClip.durationSec) {
            setVideoEnded(true);
          }
          return next;
        });
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeClip.durationSec, isPlayingEmbed, playerMode]);

  // Quick Visual Summary per-step study timer (4s minimum per step prevents rapid-click XP farming)
  useEffect(() => {
    if (playerMode !== 'summary' || isWatched) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setStepDwellSeconds((prev) => {
        const next = [...prev];
        const currentVal = next[summaryStep] ?? 0;
        if (currentVal >= REEL_MIN_SECONDS_PER_BEAT) return prev;
        next[summaryStep] = currentVal + 1;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [summaryStep, isWatched, playerMode]);

  const watchGatePassed =
    isWatched ||
    (playerMode === 'youtube' && youtubeGate.isComplete) ||
    (playerMode === 'summary' && summaryGate.isComplete);

  const handleVerifyConceptCheck = () => {
    if (isWatched) return;
    if (!watchGatePassed) {
      setCheckFeedback(
        'Finish watching the video or study all 5 visual summary steps first to unlock this check.'
      );
      return;
    }
    if (selectedCheckOption === null) {
      setCheckFeedback('Select an option above to verify your understanding.');
      return;
    }
    if (selectedCheckOption !== activeClip.checkCorrectIndex) {
      setCheckFeedback('Not quite right — review the key points above and try another option.');
      return;
    }
    setCheckFeedback(null);
    onVideoWatched(activeClip);
  };

  const handleIframeLoad = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'listening', id: activeYouTubeId }), '*');
  };

  const handleSwitchAudioLanguage = (nextLang: VideoAudioLanguage) => {
    setLangMenuOpen(false);
    if (nextLang === audioLang) return;
    // Preserve watch progress while swapping the real English vs Hindi spoken video stream
    lastYtTimeRef.current = 0;
    ytTimeSyncedRef.current = false;
    ytPlayerStateRef.current = isPlayingEmbed ? 1 : -1;
    setSkipWarning(null);
    setAudioLang(nextLang);
  };

  const handleSelectClip = (clip: ConceptVideoClip) => {
    setSelectedClipId(clip.id);
    setSummaryStep(0);
    setCurrentSec(0);
    setVerifiedWatchSec(0);
    setVideoEnded(false);
    setSkipWarning(null);
    setStepDwellSeconds(clip.captions.map(() => 0));
    watchedBucketsRef.current = new Set();
    lastYtTimeRef.current = 0;
    ytPlayerStateRef.current = -1;
    ytTimeSyncedRef.current = false;
    setIsPlayingEmbed(false);
    setLangMenuOpen(false);
    setSelectedCheckOption(null);
    setCheckFeedback(null);
  };

  const handlePlayCurrent = () => {
    ytTimeSyncedRef.current = false;
    ytPlayerStateRef.current = 1;
    setSkipWarning(null);
    setLangMenuOpen(false);
    setIsPlayingEmbed(true);
  };

  const handleSummaryStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(activeClip.captions.length - 1, nextIdx));
    setSummaryStep(clamped);
    setCurrentSec(activeClip.captions[clamped].startSec);
  };

  const originParam =
    typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
  const ytLangParams = audioLang === 'hi' ? '&hl=hi&cc_lang_pref=hi' : '&hl=en&cc_lang_pref=en';

  const watchProgressPct = isWatched
    ? 100
    : playerMode === 'summary'
      ? summaryGate.pct
      : youtubeGate.pct;

  const currentStepDwell = stepDwellSeconds[activeStepIndex] ?? 0;
  const currentStepRemaining = Math.max(0, REEL_MIN_SECONDS_PER_BEAT - currentStepDwell);
  const currentStepVerified = isWatched || currentStepDwell >= REEL_MIN_SECONDS_PER_BEAT;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5 min-w-0">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
            In-App Video Clips · Concept Walkthroughs
          </p>
          <h2 className="text-3xl sm:text-4xl md:text-5xl text-[#0F2753] leading-[0.95]">
            Build intuition before you trace.
          </h2>
        </div>

        {/* Clean 2-Mode Switcher: Full Video vs Fast 5-Step Visual Summary */}
        <div
          role="tablist"
          aria-label="Lesson format"
          className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto border border-[#0F2753] bg-[#EFECE0] p-0.5 shrink-0"
        >
          <button
            type="button"
            role="tab"
            aria-selected={playerMode === 'youtube'}
            onClick={() => setPlayerMode('youtube')}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors ${
              playerMode === 'youtube'
                ? 'bg-[#0F2753] text-[#A8E27C] font-semibold'
                : 'text-[#0F2753] hover:bg-[#DFD9C4]'
            }`}
          >
            <Video className="w-3.5 h-3.5 shrink-0" />
            <span>Watch Video</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={playerMode === 'summary'}
            data-testid="visual-summary-mode-btn"
            onClick={() => {
              setPlayerMode('summary');
              setIsPlayingEmbed(false);
              setLangMenuOpen(false);
            }}
            className={`px-3 py-1.5 font-mono text-[11px] uppercase cursor-pointer inline-flex items-center justify-center gap-1.5 transition-colors ${
              playerMode === 'summary'
                ? 'bg-[#0F2753] text-[#A8E27C] font-semibold'
                : 'text-[#0F2753] hover:bg-[#DFD9C4]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 shrink-0" />
            <span>5-Step Summary</span>
          </button>
        </div>
      </div>

      {/* Main Split Stage: In-App Video Player or Responsive 5-Step Summary + Curated Clip Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Video / Visual Summary Stage */}
        <div className="lg:col-span-8 bg-[#0B1F4B] border-2 border-[#0F2753] shadow-[6px_6px_0px_rgba(15,39,83,0.22)] flex flex-col min-w-0 overflow-hidden">
          {playerMode === 'summary' ? (
            /* Auto-height, zero-clipping 5-Step Visual Summary (Mobile & Desktop Safe) */
            <div
              data-testid="visual-summary-stage"
              className="w-full p-4 sm:p-7 flex flex-col justify-between gap-5 bg-[#071535] border-b border-[#2B4C8A] yuga-starfield"
            >
              {/* Clear Purpose Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#1D3569]">
                <div className="space-y-0.5 min-w-0">
                  <p className="font-mono text-[11px] text-[#A8E27C] uppercase tracking-wider font-semibold">
                    Quick Visual Summary · Step {activeStepIndex + 1} of {activeClip.captions.length}
                  </p>
                  <p className="text-xs text-[#A7B6D6]">
                    Fast offline-friendly review — study all 5 steps ({REEL_MIN_SECONDS_PER_BEAT}s
                    each) to unlock the Concept Check.
                  </p>
                </div>
                <span className="font-mono text-[11px] px-2.5 py-1 bg-[#0B1F4B] border border-[#2B4C8A] text-[#5BA4F5] tabular-nums shrink-0">
                  {currentStepVerified
                    ? 'Step Verified ✓'
                    : `Reading · ${currentStepRemaining}s left`}
                </span>
              </div>

              {/* Main Step Explanation (Never Truncated) */}
              <div className="space-y-4">
                <p className="text-lg sm:text-2xl font-semibold text-[#F3F1E2] leading-snug break-words">
                  {activeStepCue.en}
                </p>

                {/* Synchronized Halving Array Diagram */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-wider text-[#A7B6D6]">
                    <span>Sorted Array Halving Trace (Target: 31)</span>
                    <span className="text-[#A8E27C]">
                      {activeStepIndex <= 1
                        ? 'Mid = 23 (Index 4)'
                        : activeStepIndex === 2
                          ? 'Right Half Active · Mid = 38'
                          : activeStepIndex === 3
                            ? 'Narrowed to [31, 38] · Mid = 31'
                            : 'Found 31 in 3 Checks · O(log n)'}
                    </span>
                  </div>
                  <div className="grid grid-cols-9 gap-1 sm:gap-1.5">
                    {[3, 8, 12, 17, 23, 31, 38, 42, 56].map((v, i) => {
                      const active =
                        activeStepIndex <= 1
                          ? true
                          : activeStepIndex === 2
                            ? i >= 5
                            : activeStepIndex === 3
                              ? i >= 5 && i <= 6
                              : i === 5;
                      const isMid =
                        (activeStepIndex <= 1 && i === 4) ||
                        (activeStepIndex === 2 && i === 6) ||
                        (activeStepIndex >= 3 && i === 5);
                      return (
                        <div
                          key={v}
                          className={`py-1.5 sm:py-2 text-center font-mono text-[11px] sm:text-xs font-bold border transition-all tabular-nums ${
                            isMid
                              ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#F3F1E2]'
                              : active
                                ? 'bg-[#112A60] text-[#F3F1E2] border-[#5BA4F5]'
                                : 'bg-[#050E26] text-[#4E618D] border-[#1A2E5A] opacity-45'
                          }`}
                        >
                          {v}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Clean Responsive Step Navigation Footer */}
              <div className="pt-3 border-t border-[#1D3569] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {activeClip.captions.map((_, idx) => {
                    const dwell = stepDwellSeconds[idx] ?? 0;
                    const stepVerified = isWatched || dwell >= REEL_MIN_SECONDS_PER_BEAT;
                    const remainingSec = Math.max(0, REEL_MIN_SECONDS_PER_BEAT - dwell);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => handleSummaryStep(idx)}
                        className={`px-2.5 py-1.5 font-mono text-xs border cursor-pointer tabular-nums transition-colors ${
                          activeStepIndex === idx
                            ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-semibold'
                            : stepVerified
                              ? 'bg-[#143370] text-[#A8E27C] border-[#5BA4F5]'
                              : 'bg-[#0B1F4B] text-[#A7B6D6] border-[#2B4C8A] hover:border-[#5BA4F5]'
                        }`}
                      >
                        0{idx + 1}
                        {stepVerified
                          ? ' ✓'
                          : activeStepIndex === idx
                            ? ` · ${remainingSec}s`
                            : ''}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={activeStepIndex === 0}
                    onClick={() => handleSummaryStep(activeStepIndex - 1)}
                    className="px-3 py-1.5 bg-[#0B1F4B] hover:bg-[#143370] border border-[#2B4C8A] text-[#F3F1E2] font-mono text-xs uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>Prev</span>
                  </button>
                  <button
                    type="button"
                    disabled={activeStepIndex >= activeClip.captions.length - 1}
                    onClick={() => handleSummaryStep(activeStepIndex + 1)}
                    className="yuga-btn-lime px-4 py-1.5 font-mono text-xs font-semibold uppercase inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                  >
                    <span>Next Step</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            /* 16:9 YouTube Video Frame with In-Player Audio Language Icon */
            <div className="relative aspect-video w-full bg-[#071535] border-b border-[#2B4C8A] overflow-hidden">
              {/* In-Player Audio Language Selector Icon (Top-Right of Video Frame) */}
              <div
                ref={langMenuRef}
                data-testid="player-audio-language-control"
                className="absolute top-3 right-3 z-30 flex flex-col items-end"
              >
                <button
                  type="button"
                  data-testid="player-audio-lang-btn"
                  aria-haspopup="menu"
                  aria-expanded={langMenuOpen}
                  aria-label="Change video audio language between English and Hindi"
                  onClick={(e) => {
                    e.stopPropagation();
                    setLangMenuOpen((prev) => !prev);
                  }}
                  className="px-2.5 sm:px-3 py-1.5 bg-[#071535]/95 hover:bg-[#0F2753] text-[#F3F1E2] border border-[#A8E27C] shadow-[0_6px_18px_rgba(3,9,26,0.75)] font-mono text-[10px] sm:text-[11px] uppercase tracking-wider inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Globe className="w-3.5 h-3.5 text-[#A8E27C]" />
                  <span>{audioLang === 'hi' ? 'Hindi Audio' : 'English Audio'}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-[#A8E27C] transition-transform ${
                      langMenuOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {langMenuOpen && (
                  <div
                    role="menu"
                    aria-label="Select video spoken audio track"
                    data-testid="player-audio-lang-menu"
                    className="mt-1.5 w-56 sm:w-60 bg-[#071535]/98 border border-[#5BA4F5] shadow-[0_14px_30px_rgba(3,9,26,0.88)] p-1.5 space-y-1"
                  >
                    <p className="px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-[#8DA2CB]">
                      Spoken Audio Track
                    </p>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={audioLang === 'en'}
                      data-testid="audio-option-en"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSwitchAudioLanguage('en');
                      }}
                      className={`w-full text-left px-2.5 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                        audioLang === 'en'
                          ? 'bg-[#143370] text-[#A8E27C] font-semibold'
                          : 'text-[#F3F1E2] hover:bg-[#0F2753]'
                      }`}
                    >
                      <div>
                        <span className="block">English Audio</span>
                        <span className="font-mono text-[10px] text-[#A7B6D6]">
                          {activeClip.creator}
                        </span>
                      </div>
                      {audioLang === 'en' && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>

                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={audioLang === 'hi'}
                      data-testid="audio-option-hi"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSwitchAudioLanguage('hi');
                      }}
                      className={`w-full text-left px-2.5 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition-colors ${
                        audioLang === 'hi'
                          ? 'bg-[#143370] text-[#A8E27C] font-semibold'
                          : 'text-[#F3F1E2] hover:bg-[#0F2753]'
                      }`}
                    >
                      <div>
                        <span className="block">Hindi Audio (Spoken)</span>
                        <span className="font-mono text-[10px] text-[#A7B6D6]">
                          {activeClip.creatorHi}
                        </span>
                      </div>
                      {audioLang === 'hi' && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  </div>
                )}
              </div>

              {isPlayingEmbed ? (
                <iframe
                  ref={iframeRef}
                  key={`${activeYouTubeId}-${audioLang}`}
                  onLoad={handleIframeLoad}
                  src={`https://www.youtube-nocookie.com/embed/${activeYouTubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1${ytLangParams}${originParam}`}
                  title={`${activeClip.title} (${audioLang === 'hi' ? 'Hindi Audio' : 'English Audio'})`}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="w-full h-full border-0"
                />
              ) : (
                <button
                  type="button"
                  onClick={handlePlayCurrent}
                  aria-label={`Play ${activeClip.title} inside app`}
                  className="group relative w-full h-full flex flex-col items-center justify-center text-left cursor-pointer overflow-hidden"
                >
                  <img
                    src="/src/assets/images/yugaantar_hero_citadel_1796494831556.jpg"
                    alt=""
                    aria-hidden="true"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover opacity-35 group-hover:scale-105 transition-transform duration-300"
                  />
                  <div
                    className="absolute inset-0 bg-gradient-to-t from-[#050E26]/95 via-[#0B1F4B]/72 to-[#071535]/78"
                    aria-hidden="true"
                  />
                  <div className="relative z-10 flex flex-col items-center text-center px-4 sm:px-6 space-y-2.5 sm:space-y-3.5 pt-6 sm:pt-0">
                    <div className="w-14 h-14 sm:w-18 sm:h-18 bg-[#A8E27C] text-[#0B1F4B] border-2 border-[#F3F1E2] flex items-center justify-center shadow-[4px_4px_0px_#050E26] group-hover:scale-105 transition-transform">
                      <Play className="w-6 h-6 sm:w-8 sm:h-8 fill-current ml-0.5" />
                    </div>
                    <div className="space-y-1">
                      <p className="font-mono text-[10px] sm:text-xs uppercase tracking-[0.16em] text-[#A8E27C]">
                        {activeClip.level} · {activeCreator} · {activeClip.duration}
                      </p>
                      <h3 className="text-xl sm:text-3xl md:text-4xl text-[#F3F1E2] leading-tight">
                        {activeClip.title}
                      </h3>
                      <p className="font-mono text-[10px] sm:text-xs text-[#A7B6D6]">
                        Spoken Audio: {audioLang === 'hi' ? 'Hindi' : 'English'} · Switch audio
                        top-right
                      </p>
                    </div>
                  </div>
                </button>
              )}
            </div>
          )}

          {/* Compact Audio Track Bar Directly Below YouTube Player */}
          {playerMode === 'youtube' && (
            <div
              data-testid="video-audio-track-bar"
              className="bg-[#061330] border-b border-[#2B4C8A] px-4 sm:px-5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <span className="font-mono text-[11px] text-[#D7E2FA] inline-flex items-center gap-2 min-w-0 break-words">
                <Globe className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
                <span>
                  Audio:{' '}
                  <strong className="text-[#A8E27C]">
                    {audioLang === 'hi' ? 'Hindi (Spoken)' : 'English (Spoken)'}
                  </strong>{' '}
                  · {activeCreator}
                </span>
              </span>

              <div
                role="group"
                aria-label="Quick audio language switch"
                className="inline-flex border border-[#2B4C8A] bg-[#0B1F4B] p-0.5 shrink-0"
              >
                <button
                  type="button"
                  aria-pressed={audioLang === 'en'}
                  onClick={() => handleSwitchAudioLanguage('en')}
                  className={`px-2.5 py-0.5 font-mono text-[10px] uppercase cursor-pointer transition-colors ${
                    audioLang === 'en'
                      ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                      : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  aria-pressed={audioLang === 'hi'}
                  onClick={() => handleSwitchAudioLanguage('hi')}
                  className={`px-2.5 py-0.5 font-mono text-[10px] uppercase cursor-pointer transition-colors ${
                    audioLang === 'hi'
                      ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                      : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                  }`}
                >
                  Hindi
                </button>
              </div>
            </div>
          )}

          {/* Active Video Details, Real Watch Gate & Key Takeaways (Pure English, Mobile-Safe) */}
          <div className="p-4 sm:p-6 text-[#F3F1E2] space-y-4 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 min-w-0">
              <div className="space-y-1 min-w-0">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                  {activeClip.level} · {activeCreator} · {activeClip.duration}
                </p>
                <h3 className="text-2xl sm:text-3xl text-[#F3F1E2] leading-tight break-words">
                  {activeClip.title}
                </h3>
              </div>

              <div className="flex flex-col sm:items-end gap-1.5 w-full sm:w-auto sm:max-w-[260px] min-w-0">
                {isWatched ? (
                  <span
                    data-testid="video-xp-claimed-badge"
                    className="font-mono text-xs text-[#A8E27C] inline-flex items-center gap-1.5 break-words"
                  >
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    Completed · +25 XP Claimed (Rewatch · +0 XP)
                  </span>
                ) : !isPlayingEmbed && playerMode === 'youtube' ? (
                  <>
                    <button
                      type="button"
                      onClick={handlePlayCurrent}
                      className="yuga-btn-lime px-4 py-1.5 font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer self-start sm:self-end"
                    >
                      Play In-App
                    </button>
                    <span
                      data-testid="video-watch-requirement"
                      className="font-mono text-[10px] text-[#A7B6D6] tabular-nums break-words"
                    >
                      Watch {formatTime(youtubeGate.requiredSeconds)} + 1-Q check → +25 XP once
                    </span>
                  </>
                ) : (
                  <span
                    data-testid="video-watch-progress"
                    className="font-mono text-[11px] text-[#5BA4F5] tabular-nums break-words leading-relaxed sm:text-right"
                  >
                    {watchGatePassed
                      ? 'Verified (100%) — answer the 1-question check below to claim +25 XP'
                      : playerMode === 'summary'
                        ? `Summary progress: ${summaryGate.verifiedBeats}/${summaryGate.totalBeats} steps (${summaryGate.pct}%)`
                        : `Full watch: ${formatTime(youtubeGate.verifiedSeconds)} / ${formatTime(youtubeGate.requiredSeconds)} (${youtubeGate.pct}%)`}
                  </span>
                )}

                {!isWatched && (isPlayingEmbed || playerMode === 'summary') && (
                  <div className="w-full sm:w-44 h-1.5 bg-[#071535] border border-[#2B4C8A]">
                    <div
                      className="h-full bg-[#A8E27C] transition-all duration-300"
                      style={{ width: `${watchProgressPct}%` }}
                    />
                  </div>
                )}
              </div>
            </div>

            {skipWarning && !isWatched && (
              <p
                role="status"
                className="text-xs font-mono text-[#FDE68A] bg-[#2D2310] border border-[#F59E0B]/60 px-3 py-2 break-words"
              >
                {skipWarning}
              </p>
            )}

            <p className="text-sm text-[#D7E2FA] leading-relaxed">{activeClip.summary}</p>

            <div className="border-t border-[#2B4C8A] pt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {activeClip.takeaways.map((point, idx) => (
                <div key={idx} className="bg-[#071535] border border-[#2B4C8A] p-3 text-xs space-y-1">
                  <span className="font-mono text-[11px] text-[#5BA4F5] block">
                    KEY POINT 0{idx + 1}
                  </span>
                  <p className="text-[#D7E2FA] leading-relaxed">{point}</p>
                </div>
              ))}
            </div>

            {/* 2-Step Anti-Farming Video Completion Gate (Full Watch/Summary + 1-Question Concept Check) */}
            <div
              data-testid="video-concept-check"
              className={`border p-4 space-y-3 ${
                isWatched
                  ? 'bg-[#09213B] border-[#A8E27C]/70'
                  : watchGatePassed
                    ? 'bg-[#0B2352] border-[#A8E27C]'
                    : 'bg-[#071535] border-[#2B4C8A]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C] inline-flex items-center gap-1.5 font-semibold">
                  {isWatched ? (
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  ) : watchGatePassed ? (
                    <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#5BA4F5] shrink-0" />
                  )}
                  <span>
                    {isWatched
                      ? 'Clip Mastered · One-Time +25 XP Claimed'
                      : watchGatePassed
                        ? 'Step 2 Unlocked · 1-Question Concept Check (+25 XP Once)'
                        : 'XP Verification Check · Locked Until Complete'}
                  </span>
                </p>
                <span className="font-mono text-[10px] uppercase text-[#8DA2CB] tabular-nums">
                  {isWatched
                    ? 'Rewatch anytime · +0 XP'
                    : `Progress: ${watchProgressPct}%`}
                </span>
              </div>

              {isWatched ? (
                <p className="text-xs text-[#D7E2FA] leading-relaxed">
                  You already verified this clip and earned its one-time{' '}
                  <strong className="text-[#A8E27C]">+25 XP</strong>. You can rewatch anytime (+0
                  XP) — complete the other unique clips to unlock the{' '}
                  <strong className="text-[#F3F1E2]">Concept Video Scholar</strong> badge.
                </p>
              ) : !watchGatePassed ? (
                <p className="text-xs text-[#A7B6D6] leading-relaxed">
                  Finish watching this video (≥90% continuous playback) or study all 5 steps in{' '}
                  <strong className="text-[#F3F1E2]">5-Step Summary</strong> (
                  {REEL_MIN_SECONDS_PER_BEAT}s each). Then answer 1 quick check question here to
                  claim your one-time <strong className="text-[#A8E27C]">+25 XP</strong>.
                </p>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-[#F3F1E2]">{activeClip.checkQuestion}</p>
                  <div className="space-y-2">
                    {activeClip.checkOptions.map((option, optIdx) => {
                      const chosen = selectedCheckOption === optIdx;
                      return (
                        <button
                          key={option}
                          type="button"
                          onClick={() => {
                            setSelectedCheckOption(optIdx);
                            setCheckFeedback(null);
                          }}
                          className={`w-full text-left px-3 py-2 text-xs border cursor-pointer transition-colors ${
                            chosen
                              ? 'bg-[#143370] border-[#A8E27C] text-[#F3F1E2] font-medium'
                              : 'bg-[#071535] border-[#2B4C8A] text-[#D7E2FA] hover:border-[#5BA4F5]'
                          }`}
                        >
                          <span className="font-mono text-[#A8E27C] mr-2">
                            {String.fromCharCode(65 + optIdx)}.
                          </span>
                          {option}
                        </button>
                      );
                    })}
                  </div>

                  {checkFeedback && (
                    <p role="status" className="text-xs font-mono text-[#FDE68A]">
                      {checkFeedback}
                    </p>
                  )}

                  <button
                    type="button"
                    onClick={handleVerifyConceptCheck}
                    className="yuga-btn-lime px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider cursor-pointer"
                  >
                    Verify Answer &amp; Claim +25 XP (Once)
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Clip Selector Column */}
        <div className="lg:col-span-4 flex flex-col justify-between space-y-4 min-w-0">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#CFC7AD] pb-2 gap-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[#246BCE] font-semibold inline-flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5 shrink-0" />
                Curated Clips ({watchedCount}/{CONCEPT_VIDEO_CLIPS.length})
              </span>
              <span className="font-mono text-[11px] text-[#52658B]">
                Target: {CONCEPT_VIDEO_CLIPS.length} for badge
              </span>
            </div>

            {CONCEPT_VIDEO_CLIPS.map((clip, idx) => {
              const selected = clip.id === activeClip.id;
              const watched = completedLessons.includes(clip.id);
              const clipCreator = audioLang === 'hi' ? clip.creatorHi : clip.creator;
              return (
                <button
                  key={clip.id}
                  type="button"
                  onClick={() => handleSelectClip(clip)}
                  className={`w-full text-left p-4 border transition-colors cursor-pointer space-y-1.5 ${
                    selected
                      ? 'bg-[#0B1F4B] text-[#F3F1E2] border-[#0F2753] shadow-[4px_4px_0px_rgba(15,39,83,0.22)]'
                      : 'bg-[#EFECE0] text-[#0F2753] border-[#CFC7AD] hover:border-[#246BCE]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 font-mono text-[11px] uppercase tracking-wider">
                    <span className={selected ? 'text-[#A8E27C]' : 'text-[#246BCE]'}>
                      CLIP 0{idx + 1} · {clip.duration}
                    </span>
                    {watched ? (
                      <span className="inline-flex items-center gap-1 text-[#A8E27C] text-[10px]">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        XP Claimed (0 XP)
                      </span>
                    ) : (
                      <span
                        className={`text-[10px] font-semibold ${
                          selected ? 'text-[#5BA4F5]' : 'text-[#246BCE]'
                        }`}
                      >
                        +25 XP Once
                      </span>
                    )}
                  </div>
                  <p className="font-yuga-display text-2xl leading-tight">{clip.title}</p>
                  <p className={`text-xs ${selected ? 'text-[#A7B6D6]' : 'text-[#394D73]'}`}>
                    {clipCreator} · {clip.level}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="yuga-card-cream p-5 space-y-3">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#246BCE] font-semibold">
              Next Recommended Step
            </p>
            <p className="text-xs text-[#24385E] leading-relaxed">
              Ready to see halving in action? Switch to the 3D Citadel Lab to control every pointer
              and compare Binary vs Linear Search live.
            </p>
            <button
              type="button"
              onClick={onOpenSimulation}
              className="w-full py-2.5 px-4 bg-[#0F2753] hover:bg-[#1A3B7C] text-[#F5F3E7] font-mono text-xs uppercase tracking-wider inline-flex items-center justify-between cursor-pointer transition-colors"
            >
              <span>Open 3D Citadel Lab</span>
              <ArrowRight className="w-4 h-4 text-[#A8E27C]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
