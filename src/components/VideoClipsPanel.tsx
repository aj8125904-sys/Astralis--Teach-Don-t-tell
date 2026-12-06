import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Languages,
  Loader2,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Video,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CONCEPT_VIDEO_CLIPS, type ConceptVideoClip } from '../data/curriculum';
import {
  evaluateReelWatchGate,
  evaluateVideoWatchGate,
  REEL_MIN_SECONDS_PER_BEAT,
} from '../lib/rewards';

type SubtitleLanguage = 'en' | 'hi' | 'dual';

interface TranslationResult {
  hindiTranslation: string;
  hinglishSummary: string;
  keyTerms: string[];
}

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
  const [playerMode, setPlayerMode] = useState<'youtube' | 'explainer'>('youtube');
  const [language, setLanguage] = useState<SubtitleLanguage>('dual');
  const [explainerSlide, setExplainerSlide] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [verifiedWatchSec, setVerifiedWatchSec] = useState(0);
  const [videoEnded, setVideoEnded] = useState(false);
  const [skipWarning, setSkipWarning] = useState<string | null>(null);
  const [beatDwellSeconds, setBeatDwellSeconds] = useState<number[]>(() =>
    CONCEPT_VIDEO_CLIPS[0].captions.map(() => 0)
  );
  const [voiceEnabled, setVoiceEnabled] = useState(false);
  const [selectedCheckOption, setSelectedCheckOption] = useState<number | null>(null);
  const [checkFeedback, setCheckFeedback] = useState<string | null>(null);

  // Live AI English -> Hindi translator state
  const [phraseInput, setPhraseInput] = useState('');
  const [isTranslating, setIsTranslating] = useState(false);
  const [translationError, setTranslationError] = useState<string | null>(null);
  const [translationResult, setTranslationResult] = useState<TranslationResult | null>(null);

  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const ytTimeSyncedRef = useRef(false);
  const ytPlayerStateRef = useRef<number>(-1);
  const lastYtTimeRef = useRef<number>(0);
  const watchedBucketsRef = useRef<Set<number>>(new Set());

  const activeClip =
    CONCEPT_VIDEO_CLIPS.find((clip) => clip.id === selectedClipId) || CONCEPT_VIDEO_CLIPS[0];
  const isWatched = completedLessons.includes(activeClip.id);
  const watchedCount = CONCEPT_VIDEO_CLIPS.filter((c) => completedLessons.includes(c.id)).length;

  const activeCueIndex = useMemo(() => {
    if (playerMode === 'explainer') {
      return Math.min(explainerSlide, activeClip.captions.length - 1);
    }
    const idx = activeClip.captions.findIndex(
      (cue) => currentSec >= cue.startSec && currentSec < cue.endSec
    );
    if (idx !== -1) return idx;
    return currentSec >= activeClip.durationSec ? activeClip.captions.length - 1 : 0;
  }, [activeClip, currentSec, explainerSlide, playerMode]);

  const activeCue = activeClip.captions[activeCueIndex] || activeClip.captions[0];

  // Stop speech synthesis cleanly on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  // Speak active cue in Interactive Reel when voice is toggled on
  useEffect(() => {
    if (!voiceEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (playerMode !== 'explainer') return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(
      language === 'en' ? activeCue.en : activeCue.hi
    );
    utter.lang = language === 'en' ? 'en-IN' : 'hi-IN';
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
  }, [activeCue, language, playerMode, voiceEnabled]);

  const youtubeGate = useMemo(
    () =>
      evaluateVideoWatchGate({
        durationSec: activeClip.durationSec,
        verifiedWatchSeconds: verifiedWatchSec,
        videoEnded,
      }),
    [activeClip.durationSec, verifiedWatchSec, videoEnded]
  );

  const reelGate = useMemo(
    () => evaluateReelWatchGate(beatDwellSeconds, activeClip.captions.length),
    [beatDwellSeconds, activeClip.captions.length]
  );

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
          if (typeof parsed.info.currentTime === 'number' && Number.isFinite(parsed.info.currentTime)) {
            ytTimeSyncedRef.current = true;
            const nowSec = Math.max(0, Math.min(activeClip.durationSec, parsed.info.currentTime));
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
                  if (b >= 0 && b < activeClip.durationSec) {
                    watchedBucketsRef.current.add(b);
                  }
                }
                setVerifiedWatchSec(watchedBucketsRef.current.size);
                setSkipWarning(null);
              } else if (delta > 3 && !isWatched) {
                setSkipWarning(
                  'Skipping ahead does not count toward full-video XP — watch continuously to unlock +25 XP.'
                );
              }
            }
            lastYtTimeRef.current = nowSec;
            setCurrentSec(nowSec);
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
            setVerifiedWatchSec(watchedBucketsRef.current.size);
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

  // Interactive Reel per-beat real study timer (4s minimum per beat prevents rapid-click XP farming)
  useEffect(() => {
    if (playerMode !== 'explainer' || isWatched) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      setBeatDwellSeconds((prev) => {
        const next = [...prev];
        const currentVal = next[explainerSlide] ?? 0;
        if (currentVal >= REEL_MIN_SECONDS_PER_BEAT) return prev;
        next[explainerSlide] = currentVal + 1;
        return next;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [explainerSlide, isWatched, playerMode]);

  const watchGatePassed =
    isWatched ||
    (playerMode === 'youtube' && youtubeGate.isComplete) ||
    (playerMode === 'explainer' && reelGate.isComplete);

  const handleVerifyConceptCheck = () => {
    if (isWatched) return;
    if (!watchGatePassed) {
      setCheckFeedback('Complete the full video watch or all 5 reel beats first to unlock this check.');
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

  const sendYouTubeCommand = (func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
  };

  const handleIframeLoad = () => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(JSON.stringify({ event: 'listening', id: activeClip.id }), '*');
  };

  const handleSelectClip = (clip: ConceptVideoClip) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSelectedClipId(clip.id);
    setExplainerSlide(0);
    setCurrentSec(0);
    setVerifiedWatchSec(0);
    setVideoEnded(false);
    setSkipWarning(null);
    setBeatDwellSeconds(clip.captions.map(() => 0));
    watchedBucketsRef.current = new Set();
    lastYtTimeRef.current = 0;
    ytPlayerStateRef.current = -1;
    ytTimeSyncedRef.current = false;
    setIsPlayingEmbed(false);
    setTranslationResult(null);
    setTranslationError(null);
    setSelectedCheckOption(null);
    setCheckFeedback(null);
  };

  const handlePlayCurrent = () => {
    ytTimeSyncedRef.current = false;
    ytPlayerStateRef.current = 1;
    setSkipWarning(null);
    setIsPlayingEmbed(true);
  };

  const handleSeekCue = (cueIndex: number) => {
    const cue = activeClip.captions[cueIndex];
    if (!cue) return;
    setCurrentSec(cue.startSec);
    if (playerMode === 'explainer') {
      setExplainerSlide(cueIndex);
      return;
    }
    if (!isPlayingEmbed) {
      lastYtTimeRef.current = cue.startSec;
      setIsPlayingEmbed(true);
    } else {
      if (!isWatched && cue.startSec > lastYtTimeRef.current + 3) {
        setSkipWarning(
          'Jumping ahead in the timeline does not skip watch verification — watch full clip to unlock +25 XP.'
        );
      }
      lastYtTimeRef.current = cue.startSec;
      sendYouTubeCommand('seekTo', [cue.startSec, true]);
      sendYouTubeCommand('playVideo');
    }
  };

  const handleReelStep = (nextIdx: number) => {
    const clamped = Math.max(0, Math.min(activeClip.captions.length - 1, nextIdx));
    setExplainerSlide(clamped);
    setCurrentSec(activeClip.captions[clamped].startSec);
  };

  const handleSpeakActiveCue = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (voiceEnabled) {
      window.speechSynthesis.cancel();
      setVoiceEnabled(false);
      return;
    }
    setVoiceEnabled(true);
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(
      language === 'en' ? activeCue.en : activeCue.hi
    );
    utter.lang = language === 'en' ? 'en-IN' : 'hi-IN';
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
  };

  const handleTranslatePhrase = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = phraseInput.trim();
    if (!trimmed || isTranslating) return;
    setIsTranslating(true);
    setTranslationError(null);

    try {
      const res = await fetch('/api/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          clipTitle: activeClip.title,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Could not translate line right now.');
      }
      setTranslationResult(data as TranslationResult);
    } catch (err) {
      setTranslationError(err instanceof Error ? err.message : 'Translation service error.');
    } finally {
      setIsTranslating(false);
    }
  };

  const originParam =
    typeof window !== 'undefined' ? `&origin=${encodeURIComponent(window.location.origin)}` : '';
  const ytCcParams =
    language === 'en'
      ? '&cc_load_policy=1&cc_lang_pref=en&hl=en'
      : '&cc_load_policy=1&cc_lang_pref=hi&hl=hi';

  const watchProgressPct = isWatched
    ? 100
    : playerMode === 'explainer'
      ? reelGate.pct
      : youtubeGate.pct;

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#246BCE]">
            In-App Video Clips · Synced English ↔ हिन्दी Translator
          </p>
          <h2 className="text-4xl md:text-5xl text-[#0F2753] leading-[0.95]">
            {language === 'hi'
              ? 'ट्रेस करने से पहले विज़ुअल समझ बनाएं।'
              : 'Build intuition before you trace.'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Language Sync Switcher */}
          <div
            role="group"
            aria-label="Subtitle translation language"
            className="inline-flex border border-[#0F2753] bg-[#EFECE0] p-0.5"
          >
            {(
              [
                { id: 'en', label: 'English' },
                { id: 'hi', label: 'हिन्दी' },
                { id: 'dual', label: 'Dual EN+HI' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                aria-pressed={language === opt.id}
                onClick={() => setLanguage(opt.id)}
                className={`px-2.5 py-1 font-mono text-[11px] uppercase cursor-pointer transition-colors ${
                  language === opt.id
                    ? 'bg-[#0F2753] text-[#A8E27C] font-semibold'
                    : 'text-[#0F2753] hover:bg-[#DFD9C4]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* Player Mode Switcher */}
          <div className="inline-flex border border-[#0F2753] bg-[#EFECE0] p-0.5">
            <button
              type="button"
              onClick={() => setPlayerMode('youtube')}
              className={`px-2.5 py-1 font-mono text-[11px] uppercase cursor-pointer ${
                playerMode === 'youtube' ? 'bg-[#0F2753] text-[#A8E27C]' : 'text-[#0F2753]'
              }`}
            >
              YouTube Embed
            </button>
            <button
              type="button"
              onClick={() => {
                setPlayerMode('explainer');
                setIsPlayingEmbed(false);
              }}
              className={`px-2.5 py-1 font-mono text-[11px] uppercase cursor-pointer ${
                playerMode === 'explainer' ? 'bg-[#0F2753] text-[#A8E27C]' : 'text-[#0F2753]'
              }`}
            >
              Interactive Reel
            </button>
          </div>
        </div>
      </div>

      {/* Main Split Stage: Embedded In-App Video Player + Synced Translator + Curated Clip Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: In-App Cinema Stage + Synced EN-HI Subtitles */}
        <div className="lg:col-span-8 bg-[#0B1F4B] border-2 border-[#0F2753] shadow-[6px_6px_0px_rgba(15,39,83,0.22)] flex flex-col">
          <div className="relative aspect-video w-full bg-[#071535] border-b border-[#2B4C8A] overflow-hidden">
            {playerMode === 'explainer' ? (
              <div className="w-full h-full p-5 sm:p-8 flex flex-col justify-between bg-[#071535] yuga-starfield">
                <div className="flex items-center justify-between font-mono text-xs gap-2">
                  <span className="text-[#A8E27C] uppercase tracking-wider">
                    SYNCED VISUAL REEL · BEAT 0{activeCueIndex + 1} / 0{activeClip.captions.length}
                  </span>
                  <span className="text-[#5BA4F5]">
                    {formatTime(activeCue.startSec)} – {formatTime(activeCue.endSec)} · {activeClip.creator}
                  </span>
                </div>

                <div className="space-y-4 my-auto">
                  {language !== 'hi' && (
                    <h3 className="text-2xl sm:text-3xl text-[#F3F1E2] leading-snug">
                      {activeCue.en}
                    </h3>
                  )}
                  {language !== 'en' && (
                    <p
                      className={`${
                        language === 'hi'
                          ? 'text-xl sm:text-2xl text-[#F3F1E2] font-semibold'
                          : 'text-base sm:text-lg text-[#A8E27C]'
                      } leading-relaxed`}
                    >
                      {activeCue.hi}
                    </p>
                  )}

                  <div className="grid grid-cols-9 gap-1.5 pt-1">
                    {[3, 8, 12, 17, 23, 31, 38, 42, 56].map((v, i) => {
                      const active =
                        activeCueIndex <= 1
                          ? true
                          : activeCueIndex === 2
                            ? i >= 5
                            : activeCueIndex === 3
                              ? i >= 5 && i <= 6
                              : i === 5;
                      const isMid =
                        (activeCueIndex <= 1 && i === 4) ||
                        (activeCueIndex === 2 && i === 6) ||
                        (activeCueIndex >= 3 && i === 5);
                      return (
                        <div
                          key={v}
                          className={`py-2 text-center font-mono text-xs font-bold border transition-all ${
                            isMid
                              ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#F3F1E2] -translate-y-1'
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

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {activeClip.captions.map((_, idx) => {
                      const dwell = beatDwellSeconds[idx] ?? 0;
                      const beatVerified = isWatched || dwell >= REEL_MIN_SECONDS_PER_BEAT;
                      const remainingBeatSec = Math.max(0, REEL_MIN_SECONDS_PER_BEAT - dwell);
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => handleReelStep(idx)}
                          className={`px-2.5 py-1 font-mono text-xs border cursor-pointer tabular-nums ${
                            activeCueIndex === idx
                              ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-semibold'
                              : beatVerified
                                ? 'bg-[#143370] text-[#A8E27C] border-[#5BA4F5]'
                                : 'bg-[#0B1F4B] text-[#A7B6D6] border-[#2B4C8A]'
                          }`}
                        >
                          0{idx + 1}
                          {beatVerified
                            ? ' ✓'
                            : activeCueIndex === idx
                              ? ` · ${remainingBeatSec}s`
                              : ''}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      handleReelStep((activeCueIndex + 1) % activeClip.captions.length)
                    }
                    className="yuga-btn-lime px-4 py-1.5 font-mono text-xs font-semibold uppercase cursor-pointer"
                  >
                    Next Beat
                  </button>
                </div>
              </div>
            ) : isPlayingEmbed ? (
              <iframe
                ref={iframeRef}
                key={`${activeClip.youtubeId}-${language === 'en' ? 'en' : 'hi'}`}
                onLoad={handleIframeLoad}
                src={`https://www.youtube-nocookie.com/embed/${activeClip.youtubeId}?autoplay=1&rel=0&modestbranding=1&playsinline=1&enablejsapi=1${ytCcParams}${originParam}`}
                title={activeClip.title}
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
                <div className="relative z-10 flex flex-col items-center text-center px-6 space-y-3.5">
                  <div className="w-18 h-18 bg-[#A8E27C] text-[#0B1F4B] border-2 border-[#F3F1E2] flex items-center justify-center shadow-[4px_4px_0px_#050E26] group-hover:scale-105 transition-transform">
                    <Play className="w-8 h-8 fill-current ml-0.5" />
                  </div>
                  <div className="space-y-1">
                    <p className="font-mono text-xs uppercase tracking-[0.18em] text-[#A8E27C]">
                      {activeClip.level} · {activeClip.creator} · {activeClip.duration}
                    </p>
                    <h3 className="text-3xl sm:text-4xl text-[#F3F1E2] leading-tight">
                      {language === 'hi' ? activeClip.titleHi : activeClip.title}
                    </h3>
                    {language === 'dual' && (
                      <p className="text-sm text-[#A8E27C] font-medium">{activeClip.titleHi}</p>
                    )}
                    <p className="font-mono text-xs text-[#A7B6D6]">
                      Plays right inside Astralis with synced English ↔ हिन्दी captions
                    </p>
                  </div>
                </div>
              </button>
            )}
          </div>

          {/* LIVE SYNCED SUBTITLE BAR */}
          <div
            data-testid="synced-subtitle-bar"
            className="bg-[#061330] border-b border-[#2B4C8A] px-5 py-4 space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-wider">
                <Languages className="w-3.5 h-3.5 text-[#A8E27C]" />
                <span className="text-[#A8E27C] font-semibold">
                  Synced Live Caption · {formatTime(activeCue.startSec)} – {formatTime(activeCue.endSec)}
                </span>
                <span className="text-[#5BA4F5] tabular-nums">
                  (Cue 0{activeCueIndex + 1}/0{activeClip.captions.length})
                </span>
              </div>

              <button
                type="button"
                onClick={handleSpeakActiveCue}
                aria-label={voiceEnabled ? 'Stop voice narration' : 'Read subtitle aloud'}
                className={`px-2.5 py-1 font-mono text-[11px] uppercase border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  voiceEnabled
                    ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-semibold'
                    : 'bg-[#0B1F4B] text-[#A7B6D6] border-[#2B4C8A] hover:border-[#A8E27C]'
                }`}
              >
                {voiceEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                <span>{language === 'en' ? 'Read EN' : 'सुनें (HI)'}</span>
              </button>
            </div>

            <div className="space-y-1.5">
              {language !== 'hi' && (
                <p className="text-sm text-[#F3F1E2] leading-relaxed">
                  <span className="font-mono text-[10px] text-[#5BA4F5] uppercase mr-2">EN</span>
                  {activeCue.en}
                </p>
              )}
              {language !== 'en' && (
                <p className="text-sm sm:text-base text-[#A8E27C] leading-relaxed font-medium">
                  <span className="font-mono text-[10px] text-[#0B1F4B] bg-[#A8E27C] px-1.5 py-0.5 uppercase mr-2">
                    हिन्दी
                  </span>
                  {activeCue.hi}
                </p>
              )}
            </div>

            {/* Interactive Timestamped Synced Transcript Rail */}
            <div className="pt-2 border-t border-[#1D3569] grid grid-cols-1 sm:grid-cols-5 gap-1.5">
              {activeClip.captions.map((cue, idx) => {
                const isCurrent = idx === activeCueIndex;
                return (
                  <button
                    key={cue.startSec}
                    type="button"
                    onClick={() => handleSeekCue(idx)}
                    className={`text-left px-2.5 py-1.5 border transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-[#143370] border-[#A8E27C] text-[#F3F1E2]'
                        : 'bg-[#091A3F] border-[#223D77] text-[#A7B6D6] hover:border-[#5BA4F5]'
                    }`}
                  >
                    <span className="font-mono text-[10px] text-[#A8E27C] block tabular-nums">
                      {formatTime(cue.startSec)}
                    </span>
                    <span className="text-[11px] line-clamp-1 block">
                      {language === 'hi' ? cue.hi : cue.en}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Video Details, Real Watch Gate & Bilingual Key Takeaways */}
          <div className="p-5 sm:p-6 text-[#F3F1E2] space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                  {activeClip.level} · {activeClip.creator} · {activeClip.duration}
                </p>
                <h3 className="text-2xl sm:text-3xl text-[#F3F1E2] leading-tight">
                  {language === 'hi' ? activeClip.titleHi : activeClip.title}
                </h3>
                {language === 'dual' && (
                  <p className="text-sm text-[#A8E27C]">{activeClip.titleHi}</p>
                )}
              </div>

              <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                {isWatched ? (
                  <span
                    data-testid="video-xp-claimed-badge"
                    className="font-mono text-xs text-[#A8E27C] inline-flex items-center gap-1.5"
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
                      className="font-mono text-[10px] text-[#A7B6D6] tabular-nums"
                    >
                      Watch {formatTime(youtubeGate.requiredSeconds)} + 1-Q check → +25 XP once
                    </span>
                  </>
                ) : (
                  <span
                    data-testid="video-watch-progress"
                    className="font-mono text-[11px] text-[#5BA4F5] tabular-nums"
                  >
                    {watchGatePassed
                      ? 'Watch verified (100%) — answer the 1-question check below to claim +25 XP once'
                      : playerMode === 'explainer'
                        ? `Study all beats (${REEL_MIN_SECONDS_PER_BEAT}s each): ${reelGate.verifiedBeats}/${reelGate.totalBeats} verified (${reelGate.pct}%)`
                        : `Full watch: ${formatTime(youtubeGate.verifiedSeconds)} / ${formatTime(youtubeGate.requiredSeconds)} (${youtubeGate.pct}%)`}
                  </span>
                )}

                {!isWatched && (isPlayingEmbed || playerMode === 'explainer') && (
                  <div className="w-44 h-1.5 bg-[#071535] border border-[#2B4C8A]">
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
                className="text-xs font-mono text-[#FDE68A] bg-[#2D2310] border border-[#F59E0B]/60 px-3 py-2"
              >
                {skipWarning}
              </p>
            )}

            <div className="space-y-1.5">
              {language !== 'hi' && (
                <p className="text-sm text-[#D7E2FA] leading-relaxed">{activeClip.summary}</p>
              )}
              {language !== 'en' && (
                <p className="text-sm text-[#A8E27C]/95 leading-relaxed">{activeClip.summaryHi}</p>
              )}
            </div>

            <div className="border-t border-[#2B4C8A] pt-3.5 grid grid-cols-1 sm:grid-cols-3 gap-3">
              {activeClip.takeaways.map((point, idx) => (
                <div key={idx} className="bg-[#071535] border border-[#2B4C8A] p-3 text-xs space-y-1">
                  <span className="font-mono text-[11px] text-[#5BA4F5] block">
                    KEY POINT 0{idx + 1}
                  </span>
                  {language !== 'hi' && <p className="text-[#D7E2FA] leading-relaxed">{point}</p>}
                  {language !== 'en' && (
                    <p className="text-[#A8E27C] leading-relaxed">{activeClip.takeawaysHi[idx]}</p>
                  )}
                </div>
              ))}
            </div>

            {/* 2-Step Anti-Farming Video Completion Gate (Full Watch + 1-Question Concept Check) */}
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
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : watchGatePassed ? (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-[#5BA4F5]" />
                  )}
                  <span>
                    {isWatched
                      ? 'Clip Mastered · One-Time +25 XP Claimed'
                      : watchGatePassed
                        ? 'Step 2 Unlocked · 1-Question Concept Check (+25 XP Once)'
                        : 'XP Verification Check · Locked Until Full Watch'}
                  </span>
                </p>
                <span className="font-mono text-[10px] uppercase text-[#8DA2CB] tabular-nums">
                  {isWatched
                    ? 'Rewatch anytime · +0 XP'
                    : `Watch Progress: ${watchProgressPct}%`}
                </span>
              </div>

              {isWatched ? (
                <p className="text-xs text-[#D7E2FA] leading-relaxed">
                  You already verified this clip and earned its one-time <strong className="text-[#A8E27C]">+25 XP</strong>.
                  You can rewatch or review captions anytime (+0 XP) — complete the other unique clips to unlock the{' '}
                  <strong className="text-[#F3F1E2]">Bilingual Concept Scholar</strong> badge.
                </p>
              ) : !watchGatePassed ? (
                <p className="text-xs text-[#A7B6D6] leading-relaxed">
                  To prevent repeat or passive XP farming, finish watching this clip completely (≥90% continuous YouTube playback or all 5 Interactive Reel beats studied ≥{REEL_MIN_SECONDS_PER_BEAT}s each). Then answer 1 quick question here to lock your one-time <strong className="text-[#A8E27C]">+25 XP</strong>.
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

            {/* Live AI English -> Hindi Line Translator */}
            <div className="border-t border-[#2B4C8A] pt-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C] inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  Live AI English → हिन्दी Line Translator
                </p>
                <button
                  type="button"
                  onClick={() => setPhraseInput(activeCue.en)}
                  className="font-mono text-[11px] text-[#5BA4F5] hover:text-[#A8E27C] underline cursor-pointer"
                >
                  Load active subtitle
                </button>
              </div>

              <form onSubmit={handleTranslatePhrase} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={phraseInput}
                  onChange={(e) => setPhraseInput(e.target.value)}
                  placeholder="Paste any English line from the clip to translate into हिन्दी + Hinglish..."
                  className="flex-1 bg-[#071535] border border-[#2B4C8A] px-3 py-2 text-xs text-[#F3F1E2] placeholder:text-[#7F93BC] focus:outline-none focus:border-[#A8E27C]"
                />
                <button
                  type="submit"
                  disabled={isTranslating || !phraseInput.trim()}
                  className="yuga-btn-lime px-4 py-2 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {isTranslating ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Translating</span>
                    </>
                  ) : (
                    <>
                      <Languages className="w-3.5 h-3.5" />
                      <span>Translate to हिन्दी</span>
                    </>
                  )}
                </button>
              </form>

              {translationError && (
                <p className="text-xs text-[#FFB899] font-mono bg-[#2A1631] border border-[#FF8E63]/50 px-3 py-2">
                  {translationError}
                </p>
              )}

              {translationResult && (
                <div className="bg-[#071535] border border-[#A8E27C]/60 p-3.5 space-y-2 text-xs">
                  <p className="text-sm text-[#A8E27C] font-medium leading-relaxed">
                    {translationResult.hindiTranslation}
                  </p>
                  <p className="text-[#D7E2FA] leading-relaxed">
                    <span className="font-mono text-[10px] uppercase text-[#5BA4F5] mr-1.5">
                      Hinglish:
                    </span>
                    {translationResult.hinglishSummary}
                  </p>
                  {translationResult.keyTerms.length > 0 && (
                    <p className="font-mono text-[11px] text-[#A7B6D6]">
                      Terms: {translationResult.keyTerms.join(' · ')}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Clip Selector Column */}
        <div className="lg:col-span-4 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-[#CFC7AD] pb-2">
              <span className="font-mono text-xs uppercase tracking-wider text-[#246BCE] font-semibold inline-flex items-center gap-1.5">
                <Video className="w-3.5 h-3.5" />
                Curated Clips ({watchedCount}/{CONCEPT_VIDEO_CLIPS.length})
              </span>
              <span className="font-mono text-[11px] text-[#52658B]">
                Target: {CONCEPT_VIDEO_CLIPS.length} for badge
              </span>
            </div>

            {CONCEPT_VIDEO_CLIPS.map((clip, idx) => {
              const selected = clip.id === activeClip.id;
              const watched = completedLessons.includes(clip.id);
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
                  <p className="font-yuga-display text-2xl leading-tight">
                    {language === 'hi' ? clip.titleHi : clip.title}
                  </p>
                  {language === 'dual' && (
                    <p className={`text-xs ${selected ? 'text-[#A8E27C]' : 'text-[#246BCE]'}`}>
                      {clip.titleHi}
                    </p>
                  )}
                  <p className={`text-xs ${selected ? 'text-[#A7B6D6]' : 'text-[#394D73]'}`}>
                    {clip.creator} · {clip.level}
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
