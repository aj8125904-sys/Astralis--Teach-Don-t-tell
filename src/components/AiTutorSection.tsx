import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Eye,
  Languages,
  Loader2,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { DEFAULT_PRACTICE_ARRAY, DEFAULT_PRACTICE_TARGET } from '../lib/binarySearch';
import { HOLISTIC_STARTER_PROMPTS } from '../data/curriculum';
import type { SavedTutorMessage } from '../lib/identity';

interface AiTutorSectionProps {
  learnerName: string;
  savedMessages: SavedTutorMessage[];
  injectedPrompt: string | null;
  onClearInjectedPrompt: () => void;
  onAppendTutorMessage: (
    msg: SavedTutorMessage,
    topicBoost?: string,
    sourceUserPrompt?: string
  ) => void;
  onResetGuidedMessages: () => void;
  onResetHolisticMessages?: () => void;
}

const TOPIC_FILTERS = [
  'All CS & Coding',
  'Binary vs Linear Search',
  'Sorting & Divide-Conquer',
  'Complexity & Big-O',
  'Trees, Graphs & DP',
  'Debug / Any Code',
] as const;

export function AiTutorSection({
  learnerName,
  savedMessages,
  injectedPrompt,
  onClearInjectedPrompt,
  onAppendTutorMessage,
  onResetGuidedMessages,
  onResetHolisticMessages,
}: AiTutorSectionProps) {
  const [mode, setMode] = useState<'holistic' | 'guided'>('holistic');
  const [preferredLanguage, setPreferredLanguage] = useState<'auto' | 'hi'>('auto');
  const [selectedTopic, setSelectedTopic] = useState<string>(TOPIC_FILTERS[0]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Server-authoritative Guided Socratic run state (3-turn, 2-hint, 1-clarification)
  const [guidedRunId, setGuidedRunId] = useState<string | null>(null);
  const [guidedTurn, setGuidedTurn] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [clarificationUsed, setClarificationUsed] = useState(false);
  const [guidedStatus, setGuidedStatus] = useState<'active' | 'completed' | 'exhausted' | 'solution_shown'>('active');

  const chatContainerRef = useRef<HTMLDivElement | null>(null);
  const prevMsgCountRef = useRef(0);

  const visibleMessages = savedMessages.filter((m) => m.mode === mode);
  const guidedDone = guidedStatus !== 'active' || guidedTurn >= 3;

  const ensureServerGuidedRun = useCallback(async (): Promise<string | null> => {
    try {
      const res = await fetch('/api/tutor/run/start', { method: 'POST' });
      if (!res.ok) return null;
      const data = await res.json();
      if (typeof data.runId === 'string') {
        setGuidedRunId(data.runId);
        return data.runId;
      }
      return null;
    } catch {
      return null;
    }
  }, []);

  // Mint an initial guided run ID when entering guided mode
  useEffect(() => {
    if (mode === 'guided' && !guidedRunId) {
      void ensureServerGuidedRun();
    }
  }, [mode, guidedRunId, ensureServerGuidedRun]);

  useEffect(() => {
    if (injectedPrompt) {
      setMode('holistic');
      setInput(injectedPrompt);
      setValidationError(null);
      onClearInjectedPrompt();
    }
  }, [injectedPrompt, onClearInjectedPrompt]);

  useEffect(() => {
    if (visibleMessages.length > prevMsgCountRef.current && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
    prevMsgCountRef.current = visibleMessages.length;
  }, [visibleMessages.length, sending]);

  const sendMessage = async (overrideText?: string, overrideMode?: 'holistic' | 'guided') => {
    const activeMode = overrideMode || mode;
    const rawText = overrideText ?? input;
    const text = rawText.trim();

    if (sending) return;
    if (!text) {
      setValidationError(
        activeMode === 'guided'
          ? 'Enter your Binary Search trace explanation before submitting.'
          : 'Enter a programming or algorithm question before asking the mentor.'
      );
      return;
    }
    if (activeMode === 'guided' && guidedDone) {
      setValidationError('This 3-turn run is complete. Click Start New Run to trace again.');
      return;
    }

    setValidationError(null);
    setApiError(null);
    if (!overrideText) setInput('');

    let activeRunId = guidedRunId;
    if (activeMode === 'guided' && !activeRunId) {
      activeRunId = await ensureServerGuidedRun();
    }

    const userMsg: SavedTutorMessage = {
      id: `usr_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      mode: activeMode,
      role: 'user',
      topic: activeMode === 'guided' ? 'Binary Search' : selectedTopic,
      content: text,
      createdAt: new Date().toISOString(),
    };
    onAppendTutorMessage(userMsg);

    setSending(true);
    try {
      const historyPayload = savedMessages
        .filter((m) => m.mode === activeMode)
        .slice(-8)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await fetch('/api/tutor/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: activeMode,
          runId: activeMode === 'guided' ? activeRunId : undefined,
          message: text,
          history: historyPayload,
          topic: activeMode === 'guided' ? 'Binary Search' : selectedTopic,
          learnerName,
          preferredLanguage,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        if (data?.runState && activeMode === 'guided') {
          setGuidedTurn(Number(data.runState.turnsUsed ?? guidedTurn));
          setHintsUsed(Number(data.runState.hintsUsed ?? hintsUsed));
          setClarificationUsed(Boolean(data.runState.clarificationUsed));
          setGuidedStatus(data.runState.status || 'exhausted');
        }
        throw new Error(data?.error || 'AI Tutor request failed.');
      }

      if (activeMode === 'guided') {
        if (typeof data.runId === 'string') setGuidedRunId(data.runId);
        if (data.runState) {
          setGuidedTurn(Number(data.runState.turnsUsed ?? 0));
          setHintsUsed(Number(data.runState.hintsUsed ?? 0));
          setClarificationUsed(Boolean(data.runState.clarificationUsed));
          setGuidedStatus(data.runState.status || 'active');
        }
      }

      const assistantMsg: SavedTutorMessage = {
        id: `ast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        mode: activeMode,
        role: 'assistant',
        topic: String(data.detectedTopic || selectedTopic),
        content: String(data.reply || ''),
        codeSnippet:
          typeof data.codeSnippet === 'string' && data.codeSnippet.trim()
            ? data.codeSnippet
            : undefined,
        verdict: typeof data.verdict === 'string' ? data.verdict : undefined,
        nextStep:
          typeof data.nextStep === 'string' && data.nextStep.trim() ? data.nextStep : undefined,
        followUps: Array.isArray(data.followUpQuestions)
          ? data.followUpQuestions.filter((q: unknown) => typeof q === 'string').slice(0, 3)
          : [],
        createdAt: new Date().toISOString(),
      };
      onAppendTutorMessage(assistantMsg, assistantMsg.topic, text);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Unable to reach AI Tutor right now.');
    } finally {
      setSending(false);
    }
  };

  const handleShowSolution = async () => {
    if (sending) return;
    setValidationError(null);
    setApiError(null);
    setSending(true);
    try {
      const res = await fetch('/api/tutor/run/solution', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId: guidedRunId }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not load official solution.');
      }
      if (typeof data.runId === 'string') setGuidedRunId(data.runId);
      if (data.runState) {
        setGuidedTurn(Number(data.runState.turnsUsed ?? guidedTurn));
        setHintsUsed(Number(data.runState.hintsUsed ?? hintsUsed));
        setClarificationUsed(Boolean(data.runState.clarificationUsed));
        setGuidedStatus(data.runState.status || 'solution_shown');
      } else {
        setGuidedStatus('solution_shown');
      }

      const solMsg: SavedTutorMessage = {
        id: `sol_${Date.now()}`,
        mode: 'guided',
        role: 'assistant',
        topic: 'Binary Search',
        content: String(data.reply || ''),
        codeSnippet:
          typeof data.codeSnippet === 'string' && data.codeSnippet.trim()
            ? data.codeSnippet
            : undefined,
        verdict: String(data.verdict || 'Solution Reviewed'),
        nextStep: typeof data.nextStep === 'string' ? data.nextStep : undefined,
        followUps: Array.isArray(data.followUpQuestions) ? data.followUpQuestions : [],
        createdAt: new Date().toISOString(),
      };
      onAppendTutorMessage(solMsg, 'Binary Search');
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to load official solution.');
    } finally {
      setSending(false);
    }
  };

  const handleResetGuidedRun = async () => {
    setGuidedTurn(0);
    setHintsUsed(0);
    setClarificationUsed(false);
    setGuidedStatus('active');
    setApiError(null);
    setValidationError(null);
    setInput('');
    onResetGuidedMessages();
    const freshId = await ensureServerGuidedRun();
    if (freshId) setGuidedRunId(freshId);
  };

  const handleFollowUpClick = (question: string) => {
    setMode('holistic');
    void sendMessage(question, 'holistic');
  };

  return (
    <section
      id="tutor-workspace"
      className="py-4 md:py-6"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Header + Mode Switch */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2">
            <p className="font-mono text-xs uppercase tracking-[0.2em] text-[#A8E27C]">
              Holistic AI CS Mentor &amp; Socratic Coach · Guided by Aria
            </p>
            <h2 className="text-4xl md:text-5xl text-[#F3F1E2] leading-none">
              Teach, Don’t Tell — Plus Deep Follow-Ups
            </h2>
            <p className="text-sm text-[#A7B6D6] max-w-2xl">
              Master Binary Search through guided 3-turn Socratic tracing, or switch to Holistic CS
              Mentor to connect Linear Search, Sorting, Recursion, Complexity, Trees, and any
              programming concept with dynamic follow-up questions.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="AI Tutor mode"
            className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto border border-[#2B4C8A] bg-[#071535] p-1 self-start"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'holistic'}
              onClick={() => {
                setMode('holistic');
                setValidationError(null);
                setApiError(null);
              }}
              className={`px-2.5 sm:px-4 py-2 font-mono text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 sm:gap-2 ${
                mode === 'holistic'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Holistic CS Mentor</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'guided'}
              onClick={() => {
                setMode('guided');
                setValidationError(null);
                setApiError(null);
              }}
              className={`px-2.5 sm:px-4 py-2 font-mono text-[11px] sm:text-xs uppercase tracking-wider cursor-pointer transition-colors inline-flex items-center justify-center gap-1.5 sm:gap-2 ${
                mode === 'guided'
                  ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                  : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Guided 3-Turn</span>
            </button>
          </div>
        </div>

        {/* Workspace 2-Column Split */}
        <div
          key={mode}
          className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch kshitij-fade-slide"
        >
          {/* Left Context & Starter Prompts Column */}
          <aside className="lg:col-span-4 yuga-card-dark p-6 flex flex-col justify-between space-y-6">
            {mode === 'guided' ? (
              <div className="space-y-5">
                <div className="flex items-center justify-between border-b border-[#2B4C8A] pb-3">
                  <h3 className="text-3xl text-[#F3F1E2]">Practice Problem</h3>
                  <span className="font-mono text-xs text-[#A8E27C]">
                    Target: {DEFAULT_PRACTICE_TARGET}
                  </span>
                </div>

                <div>
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#A7B6D6] mb-2">
                    Sorted Array (Zero-Based Indices)
                  </p>
                  <div className="grid grid-cols-9 gap-1">
                    {DEFAULT_PRACTICE_ARRAY.map((val, i) => (
                      <div
                        key={i}
                        className={`py-2 text-center border font-mono ${
                          val === DEFAULT_PRACTICE_TARGET
                            ? 'bg-[#143D28] border-[#A8E27C] text-[#A8E27C]'
                            : 'bg-[#071535] border-[#2B4C8A] text-[#F3F1E2]'
                        }`}
                      >
                        <div className="text-xs font-bold tabular-nums">{val}</div>
                        <div className="text-[10px] text-[#A7B6D6]">{i}</div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5 text-xs text-[#D7E2FA]">
                  <p className="font-semibold text-[#F3F1E2]">
                    Include all five trace details in your explanation:
                  </p>
                  <ol className="space-y-1.5 text-[#A7B6D6]">
                    <li>1. Initial values of low and high.</li>
                    <li>2. Every mid index and Array[mid] value checked.</li>
                    <li>3. How low or high updates after each comparison.</li>
                    <li>4. Final index where target 31 is found.</li>
                    <li>5. Total number of middle elements inspected.</li>
                  </ol>
                </div>

                <div className="border-t border-[#2B4C8A] pt-4 flex items-center justify-between gap-2">
                  <span className="font-mono text-xs text-[#A7B6D6] tabular-nums">
                    Turn {guidedTurn}/3 · Hints {hintsUsed}/2 · Clarif {clarificationUsed ? 1 : 0}/1
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleResetGuidedRun()}
                    className="font-mono text-xs uppercase text-[#A8E27C] hover:underline inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Start New Run
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="border-b border-[#2B4C8A] pb-3">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                    Holistic Programming Scope
                  </p>
                  <h3 className="text-3xl text-[#F3F1E2] mt-1">Explore Any CS Concept</h3>
                  <p className="text-xs text-[#A7B6D6] mt-1 leading-relaxed">
                    Go far beyond Binary Search—compare Linear Search, master Big-O recurrences,
                    debug Recursion, or map DSA patterns with live follow-up prompts.
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#A7B6D6]">
                    Focus Domain
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {TOPIC_FILTERS.map((topic) => (
                      <button
                        key={topic}
                        type="button"
                        onClick={() => setSelectedTopic(topic)}
                        className={`px-2.5 py-1.5 font-mono text-[11px] border cursor-pointer transition-colors ${
                          selectedTopic === topic
                            ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-semibold'
                            : 'bg-[#071535] text-[#A7B6D6] border-[#2B4C8A] hover:text-[#F3F1E2]'
                        }`}
                      >
                        {topic}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pt-1">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-[#A7B6D6]">
                    Quick Launch Questions
                  </p>
                  <div className="space-y-2">
                    {HOLISTIC_STARTER_PROMPTS.map((q, idx) => (
                      <button
                        key={idx}
                        type="button"
                        disabled={sending}
                        onClick={() => void sendMessage(q, 'holistic')}
                        className="w-full text-left px-3 py-2.5 bg-[#071535] hover:bg-[#173678] border border-[#2B4C8A] text-xs text-[#D7E2FA] hover:text-[#F3F1E2] transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </aside>

          {/* Right Live Conversation & Follow-Up Stage */}
          <div className="lg:col-span-8 yuga-card-dark flex flex-col min-h-[540px] max-h-[680px]">
            {/* Top Status Strip */}
            <div className="px-5 py-3 border-b border-[#2B4C8A] bg-[#071535] flex flex-wrap items-center justify-between gap-2 font-mono text-xs">
              <span className="text-[#A8E27C] uppercase tracking-wider">
                {mode === 'guided'
                  ? `Guided Binary Search · Turn ${guidedTurn} of 3`
                  : `Holistic CS Mentor · ${selectedTopic}`}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {mode === 'holistic' && (
                  <>
                    <div
                      role="group"
                      aria-label="Tutor reply language"
                      data-testid="tutor-language-toggle"
                      className="inline-flex border border-[#2B4C8A] bg-[#0B1F4B] p-0.5"
                    >
                      <button
                        type="button"
                        aria-pressed={preferredLanguage === 'auto'}
                        onClick={() => setPreferredLanguage('auto')}
                        className={`px-2 py-0.5 text-[10px] uppercase cursor-pointer ${
                          preferredLanguage === 'auto'
                            ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                            : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                        }`}
                      >
                        English
                      </button>
                      <button
                        type="button"
                        aria-pressed={preferredLanguage === 'hi'}
                        onClick={() => setPreferredLanguage('hi')}
                        className={`px-2 py-0.5 text-[10px] inline-flex items-center gap-1 cursor-pointer ${
                          preferredLanguage === 'hi'
                            ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                            : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                        }`}
                      >
                        <Languages className="w-3 h-3" />
                        Hinglish
                      </button>
                    </div>
                    {visibleMessages.length > 0 && onResetHolisticMessages && (
                      <button
                        type="button"
                        onClick={() => {
                          setApiError(null);
                          setValidationError(null);
                          onResetHolisticMessages();
                        }}
                        className="px-2 py-1 border border-[#2B4C8A] text-[10px] uppercase text-[#A7B6D6] hover:text-[#FCA5A5] hover:border-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        Clear
                      </button>
                    )}
                  </>
                )}
                <span className="text-[#A7B6D6]">
                  {mode === 'guided'
                    ? `Hints ${hintsUsed}/2 · Clarification ${clarificationUsed ? '1/1 used' : '0/1 available'}`
                    : `${visibleMessages.length} saved`}
                </span>
              </div>
            </div>

            {/* Message History Feed */}
            <div ref={chatContainerRef} className="flex-1 overflow-y-auto p-5 space-y-5">
              {visibleMessages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center py-10 space-y-3">
                  <Sparkles className="w-8 h-8 text-[#A8E27C]" />
                  <h4 className="font-yuga-display text-3xl text-[#F3F1E2]">
                    {mode === 'guided'
                      ? 'Write your Binary Search trace below'
                      : 'Ask any algorithm or programming question'}
                  </h4>
                  <p className="text-sm text-[#A7B6D6] max-w-md leading-relaxed">
                    {mode === 'guided'
                      ? 'Explain how Binary Search locates 31 in [3, 8, 12, 17, 23, 31, 38, 42, 56]. I will guide any missing steps without spoiling the answer.'
                      : 'Ask about Linear Search vs Binary Search, recursion call stacks, sorting trade-offs, two pointers, or click any Quick Launch Question on the left.'}
                  </p>
                </div>
              ) : (
                visibleMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`max-w-[92%] p-4 border ${
                        msg.role === 'user'
                          ? 'bg-[#1D4894] border-[#5BA4F5] text-[#F3F1E2]'
                          : 'bg-[#071535] border-[#2B4C8A] text-[#F3F1E2]'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3 font-mono text-[11px] mb-2">
                        <span className={msg.role === 'user' ? 'text-[#A8E27C]' : 'text-[#5BA4F5]'}>
                          {msg.role === 'user' ? learnerName : `AI Tutor · ${msg.topic}`}
                        </span>
                        <div className="flex items-center gap-2">
                          {msg.role === 'assistant' && typeof msg.xpAwarded === 'boolean' && (
                            <span
                              className={
                                msg.xpAwarded ? 'text-[#A8E27C]' : 'text-[#8DA2CB]'
                              }
                            >
                              {msg.xpAwarded ? '+25 XP' : 'Review (+0 XP)'}
                            </span>
                          )}
                          {msg.verdict && (
                            <span className="text-[#A8E27C] uppercase tracking-wider">
                              {msg.verdict}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="text-sm leading-relaxed whitespace-pre-wrap">
                        {msg.content}
                      </div>

                      {msg.codeSnippet && (
                        <pre className="mt-3 p-3.5 bg-[#040D22] border border-[#2B4C8A] font-mono text-xs text-[#A8E27C] overflow-x-auto leading-relaxed">
                          <code>{msg.codeSnippet}</code>
                        </pre>
                      )}

                      {msg.nextStep && (
                        <p className="mt-3 pt-2.5 border-t border-[#2B4C8A] text-xs font-mono text-[#A7B6D6]">
                          Next step: <span className="text-[#F3F1E2]">{msg.nextStep}</span>
                        </p>
                      )}

                      {/* Powerful Clickable Follow-Up Questions */}
                      {msg.role === 'assistant' && msg.followUps && msg.followUps.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-[#2B4C8A] space-y-2">
                          <p className="font-mono text-[11px] uppercase tracking-wider text-[#A8E27C]">
                            Suggested Follow-Up Questions
                          </p>
                          <div className="flex flex-col gap-1.5">
                            {msg.followUps.map((fq, idx) => (
                              <button
                                key={idx}
                                type="button"
                                disabled={sending}
                                onClick={() => handleFollowUpClick(fq)}
                                className="text-left px-3 py-2 bg-[#0B1F4B] hover:bg-[#1A3B7C] border border-[#2B4C8A] text-xs text-[#D7E2FA] hover:text-[#A8E27C] transition-colors cursor-pointer disabled:opacity-50"
                              >
                                &rarr; {fq}
                              </button>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {sending && (
                <div className="flex items-center gap-2.5 text-xs font-mono text-[#A8E27C] bg-[#071535] border border-[#2B4C8A] px-4 py-3 w-fit">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Analyzing concept &amp; crafting follow-up questions...</span>
                </div>
              )}

              {apiError && (
                <div
                  role="alert"
                  className="bg-[#3B1221] border border-[#F87171] px-4 py-3 text-xs text-[#FECACA]"
                >
                  {apiError}
                </div>
              )}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessage();
              }}
              noValidate
              className="p-4 border-t border-[#2B4C8A] bg-[#071535] space-y-3"
            >
              <label htmlFor="tutor-composer" className="sr-only">
                {mode === 'guided'
                  ? 'Write your Binary Search trace explanation'
                  : 'Ask the AI CS Mentor any programming question'}
              </label>
              <textarea
                id="tutor-composer"
                rows={3}
                value={input}
                disabled={sending || (mode === 'guided' && guidedDone)}
                onChange={(e) => {
                  setInput(e.target.value);
                  if (validationError) setValidationError(null);
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={
                  mode === 'guided'
                    ? guidedDone
                      ? 'This 3-turn run has finished. Click Start New Run on the left to trace again.'
                      : 'Example: low = 0, high = 8. Iteration 1: mid = 4, Array[4] = 23 < 31 so low = 5...'
                    : 'Ask about Binary Search, Linear Search, Recursion, Big-O, Two Pointers, Sorting, Trees, or paste code to debug...'
                }
                className="w-full bg-[#0B1F4B] border border-[#2B4C8A] p-3 text-sm text-[#F3F1E2] placeholder:text-[#6B80AE] focus:outline-none focus:border-[#A8E27C] resize-none disabled:opacity-50"
              />

              {validationError && (
                <p role="alert" className="text-xs font-mono text-[#FCA5A5]">
                  {validationError}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  {mode === 'guided' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleShowSolution()}
                        disabled={sending}
                        className="px-3.5 py-2 bg-[#112A60] hover:bg-[#1B3C82] border border-[#2B4C8A] text-xs font-mono uppercase tracking-wider text-[#F3F1E2] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Eye className="w-3.5 h-3.5 text-[#A8E27C]" />
                        Show Solution
                      </button>
                      {guidedDone && (
                        <button
                          type="button"
                          onClick={() => void handleResetGuidedRun()}
                          disabled={sending}
                          className="px-3.5 py-2 bg-[#143D28] hover:bg-[#1C5438] border border-[#A8E27C] text-xs font-mono uppercase tracking-wider text-[#A8E27C] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Start New Run
                        </button>
                      )}
                    </>
                  )}
                  <span className="font-mono text-[11px] text-[#A7B6D6] hidden sm:inline">
                    Ctrl/Cmd + Enter to send
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={sending || (mode === 'guided' && guidedDone)}
                  className="yuga-btn-lime px-5 py-2 font-mono text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{mode === 'guided' ? 'Submit Attempt' : 'Ask Mentor'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </section>
  );
}
