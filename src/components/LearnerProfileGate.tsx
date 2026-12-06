import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  Camera,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  Lock,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import {
  generateStrongPasswordSuggestion,
  PASSWORD_SUGGESTION_EXAMPLE,
  validateAuthCredentials,
} from '../lib/authPolicy';
import { PRESET_SCHOLAR_AVATARS } from '../data/companions';
import { CitadelCore3DCanvas } from './CitadelCore3DCanvas';
import { compressImageFileToDataUrl, LearnerAvatar } from './LearnerAvatar';

type AuthFormMode = 'register' | 'login';

interface LearnerProfileGateProps {
  onSubmitProfile: (
    displayName: string,
    email: string,
    photoURL?: string,
    sessionToken?: string,
    isNewAccount?: boolean
  ) => void;
  onGoogleSignIn: () => Promise<void>;
  googleLoading: boolean;
  authError: string | null;
  lastSignedOutNotice?: string | null;
}

export function LearnerProfileGate({
  onSubmitProfile,
  onGoogleSignIn,
  googleLoading,
  authError,
  lastSignedOutNotice,
}: LearnerProfileGateProps) {
  const [authMode, setAuthMode] = useState<AuthFormMode>('register');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [photoURL, setPhotoURL] = useState<string>(PRESET_SCHOLAR_AVATARS[0].src);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | undefined>();
  const [emailError, setEmailError] = useState<string | undefined>();
  const [passwordError, setPasswordError] = useState<string | undefined>();
  const [serverError, setServerError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [explodedPreview, setExplodedPreview] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    try {
      const dataUrl = await compressImageFileToDataUrl(file);
      setPhotoURL(dataUrl);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'Could not load image.');
    }
  };

  const handleSwitchMode = (nextMode: AuthFormMode) => {
    setAuthMode(nextMode);
    setNameError(undefined);
    setEmailError(undefined);
    setPasswordError(undefined);
    setServerError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setServerError(null);

    const check = validateAuthCredentials({
      mode: authMode,
      displayName,
      email,
      password,
    });
    setNameError(check.nameError);
    setEmailError(check.emailError);
    setPasswordError(check.passwordError);
    if (!check.valid) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/authenticate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: authMode,
          displayName: displayName.trim(),
          email: email.trim(),
          password,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        displayName?: string;
        email?: string;
        token?: string;
        isNewAccount?: boolean;
      };

      if (!res.ok || !data.ok || !data.email || !data.displayName) {
        setServerError(data.error || 'Authentication failed. Please check your email and password.');
        return;
      }

      onSubmitProfile(
        data.displayName,
        data.email,
        authMode === 'register' ? photoURL || undefined : undefined,
        data.token,
        Boolean(data.isNewAccount)
      );
    } catch {
      setServerError('Unable to reach authentication service. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const combinedError = serverError || authError;

  return (
    <div
      className="min-h-screen relative flex items-center justify-center overflow-x-clip bg-[#071535] px-4 py-6 sm:py-8"
      data-testid="learner-profile-gate"
    >
      {/* Live Interactive Pure Organic 3D Citadel Core Stage */}
      <div className="absolute inset-0 z-0">
        <CitadelCore3DCanvas
          progress={explodedPreview ? 0.68 : 0.1}
          subjectOffsetX={-2.25}
          explodeOverride={explodedPreview ? 1 : 0}
          interactiveParallax
        />
      </div>

      <div
        className="absolute inset-0 z-[1] pointer-events-none bg-gradient-to-b lg:bg-gradient-to-r from-[#050E26]/62 via-[#071535]/44 to-[#050E26]/92"
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
        {/* Left: Live 3D Organic Showcase Framing + Editorial Identity */}
        <div className="lg:col-span-6 flex flex-col justify-between p-5 sm:p-7 md:p-8 rounded-2xl border border-[#365CA3]/75 bg-[#071535]/52 shadow-[0_22px_50px_rgba(3,9,26,0.52),inset_0_1px_0_rgba(255,255,255,0.12)]">
          <div className="space-y-4 sm:space-y-5">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <img
                  src="/src/assets/images/yugaantar_badge_emblem_1796494831495.jpg"
                  alt="Astralis crest"
                  referrerPolicy="no-referrer"
                  className="w-11 h-11 rounded-xl object-cover border border-[#A8E27C]"
                />
                <div>
                  <p className="font-mono text-xs tracking-[0.22em] text-[#A8E27C] uppercase">
                    ASTRALIS · 2026
                  </p>
                  <p className="font-yuga-display text-2xl text-[#F3F1E2] leading-none mt-0.5">
                    TEACH, DON’T TELL
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setExplodedPreview((prev) => !prev)}
                data-testid="gate-3d-explode-toggle"
                className={`px-3 py-1.5 rounded-xl font-mono text-[11px] uppercase tracking-wider border inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  explodedPreview
                    ? 'bg-[#A8E27C] text-[#0B1F4B] border-[#A8E27C] font-semibold'
                    : 'bg-[#0B1F4B]/90 text-[#F3F1E2] border-[#5BA4F5] hover:border-[#A8E27C]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{explodedPreview ? 'Assemble 3D Core' : 'Explode 3D Layers'}</span>
              </button>
            </div>

            <div className="space-y-2.5 sm:space-y-3 pt-1">
              <h1 className="text-4xl sm:text-5xl md:text-6xl leading-[0.93] text-[#F3F1E2] [text-wrap:balance] drop-shadow-[0_6px_18px_rgba(3,9,26,0.85)]">
                Enter the Algorithmic Sky Citadel.
              </h1>
              <p className="text-xs sm:text-sm md:text-base text-[#D7E2FA] leading-relaxed max-w-md">
                Sign in securely with your valid Email &amp; Password or Google account to unlock
                the 3D Binary Search Lab, Video Concept Clips, Socratic AI Mentor, and live
                Student Progress Analytics.
              </p>
            </div>
          </div>

          <div className="my-5 lg:my-8 min-h-[72px] lg:min-h-[110px] flex items-end justify-between gap-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-[#A8E27C]">
              {explodedPreview
                ? '4-Layer Exploded View · Socratic · O(log n) · 3D Lab · Analytics'
                : 'Move cursor to orbit 3D core · Click Explode 3D Layers'}
            </div>
          </div>

          <div className="space-y-4">
            <div className="border-t border-[#2B4C8A]/80 pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-[#D7E2FA]">
              <div className="space-y-1">
                <p className="font-mono text-[#A8E27C] tracking-wider uppercase">
                  01. Password-Protected Vault
                </p>
                <p className="leading-relaxed">
                  Protect your valid email with a strong password. Returning logins strictly verify
                  your password before opening your history.
                </p>
              </div>
              <div className="space-y-1">
                <p className="font-mono text-[#5BA4F5] tracking-wider uppercase">
                  02. Zero Cross-User Leak
                </p>
                <p className="leading-relaxed">
                  Each learner account stays strictly isolated — wrong passwords are blocked and
                  never expose another student&rsquo;s data.
                </p>
              </div>
            </div>

            <div className="pt-3 border-t border-[#2B4C8A]/70 flex items-center gap-2 text-xs font-mono text-[#A7B6D6]">
              <ShieldCheck className="w-4 h-4 text-[#A8E27C] shrink-0" />
              <span>Salted server-side password verification · Verified one-time XP ledger</span>
            </div>
          </div>
        </div>

        {/* Right: Password-Protected Account Creation / Sign In + Google Auth */}
        <div className="lg:col-span-6 rounded-2xl bg-gradient-to-b from-[#132E6B]/95 to-[#0A1C44]/97 border border-[#3B64B3]/80 p-6 sm:p-7 md:p-8 flex flex-col justify-between shadow-[0_24px_56px_rgba(3,9,26,0.72),inset_0_1px_0_rgba(255,255,255,0.14)]">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-mono text-xs tracking-[0.2em] text-[#A8E27C] uppercase">
                  Verified Learner Pass
                </p>
                <h2 className="text-3xl sm:text-4xl text-[#F3F1E2] mt-1">
                  {authMode === 'register' ? 'Create Learner Account' : 'Sign In to Astralis'}
                </h2>
              </div>

              {/* Mode Toggle: Create Account vs Sign In */}
              <div
                role="tablist"
                aria-label="Authentication mode"
                className="inline-flex rounded-xl border border-[#365CA3] bg-[#071535] p-1 gap-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'register'}
                  onClick={() => handleSwitchMode('register')}
                  data-testid="auth-tab-register"
                  className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase cursor-pointer transition-colors ${
                    authMode === 'register'
                      ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                      : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                  }`}
                >
                  Create Account
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={authMode === 'login'}
                  onClick={() => handleSwitchMode('login')}
                  data-testid="auth-tab-login"
                  className={`px-3 py-1.5 rounded-lg font-mono text-[11px] uppercase cursor-pointer transition-colors ${
                    authMode === 'login'
                      ? 'bg-[#A8E27C] text-[#0B1F4B] font-semibold'
                      : 'text-[#A7B6D6] hover:text-[#F3F1E2]'
                  }`}
                >
                  Sign In
                </button>
              </div>
            </div>

            {lastSignedOutNotice && (
              <div
                role="status"
                className="rounded-xl bg-[#071535] border border-[#5BA4F5] px-4 py-3 text-xs text-[#F3F1E2] leading-relaxed"
              >
                {lastSignedOutNotice}
              </div>
            )}

            {combinedError && (
              <div
                role="alert"
                data-testid="auth-form-error"
                className="rounded-xl bg-[#3B1221] border border-[#F87171] px-4 py-3 text-xs text-[#FECACA] leading-relaxed font-medium"
              >
                {combinedError}
              </div>
            )}

            {/* Google Authentication button */}
            <button
              type="button"
              onClick={onGoogleSignIn}
              disabled={googleLoading || submitting}
              className="w-full rounded-xl flex items-center justify-center gap-3 px-5 py-3 bg-[#F5F3E7] text-[#0B1F4B] border border-[#D4CEB7] font-semibold text-sm hover:bg-[#FFFFFF] transition-colors cursor-pointer disabled:opacity-60 shadow-[0_10px_22px_rgba(3,9,26,0.38)]"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <span>
                {googleLoading ? 'Connecting Google Account...' : 'Continue with Google (Cloud Sync)'}
              </span>
            </button>

            <div className="flex items-center gap-3 text-xs font-mono text-[#A7B6D6]">
              <span className="h-px flex-1 bg-[#2B4C8A]" />
              <span>
                {authMode === 'register'
                  ? 'OR REGISTER WITH EMAIL & PASSWORD'
                  : 'OR SIGN IN WITH EMAIL & PASSWORD'}
              </span>
              <span className="h-px flex-1 bg-[#2B4C8A]" />
            </div>

            <form onSubmit={handleSubmit} noValidate className="space-y-3.5">
              {authMode === 'register' && (
                <>
                  {/* Learner Profile Photo Picker & Uploader */}
                  <div className="rounded-xl bg-[#071535]/90 border border-[#2B4C8A] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <LearnerAvatar
                          identity={{ displayName: displayName || 'Learner', photoURL }}
                          size="md"
                        />
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] uppercase tracking-wider text-[#F3F1E2]">
                            Learner Profile Photo
                          </p>
                          <p className="text-[11px] text-[#A7B6D6] truncate">
                            Upload photo or choose a 3D avatar
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        data-testid="profile-photo-upload-btn"
                        className="px-3 py-1.5 rounded-lg bg-[#112A60] hover:bg-[#1B3C82] border border-[#3B64B3] hover:border-[#A8E27C] font-mono text-[11px] uppercase tracking-wider text-[#F3F1E2] inline-flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5 text-[#A8E27C]" />
                        <span>Upload</span>
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*"
                        aria-label="Upload learner profile photo"
                        onChange={handlePhotoUpload}
                        className="hidden"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-0.5">
                      {PRESET_SCHOLAR_AVATARS.map((opt) => {
                        const isSelected = photoURL === opt.src;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              setPhotoURL(opt.src);
                              setPhotoError(null);
                            }}
                            aria-label={`Select avatar ${opt.label}`}
                            aria-pressed={isSelected}
                            className={`relative w-9 h-9 rounded-lg overflow-hidden border-2 cursor-pointer transition-transform ${
                              isSelected
                                ? 'border-[#A8E27C] scale-105'
                                : 'border-[#2B4C8A] opacity-75 hover:opacity-100 hover:border-[#5BA4F5]'
                            }`}
                          >
                            <img
                              src={opt.src}
                              alt={opt.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover object-top"
                            />
                          </button>
                        );
                      })}
                      <span className="text-[11px] font-mono text-[#8DA2CB] ml-1 hidden sm:inline">
                        Preset 3D Avatars
                      </span>
                    </div>

                    {photoError && (
                      <p role="alert" className="text-xs text-[#FCA5A5]">
                        {photoError}
                      </p>
                    )}
                  </div>

                  <div>
                    <label
                      htmlFor="learner-name-input"
                      className="block text-xs font-mono uppercase tracking-wider text-[#F3F1E2] mb-1"
                    >
                      Learner Full Name *
                    </label>
                    <input
                      id="learner-name-input"
                      name="displayName"
                      type="text"
                      autoComplete="name"
                      required
                      value={displayName}
                      onChange={(e) => {
                        setDisplayName(e.target.value);
                        if (nameError) setNameError(undefined);
                        if (serverError) setServerError(null);
                      }}
                      placeholder="e.g., Aarav Sharma"
                      className="w-full rounded-xl bg-[#071535] border border-[#2B4C8A] px-4 py-2.5 text-sm text-[#F3F1E2] placeholder:text-[#6B80AE] focus:outline-none focus:border-[#A8E27C]"
                    />
                    {nameError && (
                      <p role="alert" className="mt-1 text-xs text-[#FCA5A5]">
                        {nameError}
                      </p>
                    )}
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="learner-email-input"
                  className="block text-xs font-mono uppercase tracking-wider text-[#F3F1E2] mb-1"
                >
                  Valid Email Address *
                </label>
                <input
                  id="learner-email-input"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(undefined);
                    if (serverError) setServerError(null);
                  }}
                  placeholder="e.g., aarav@gmail.com"
                  className="w-full rounded-xl bg-[#071535] border border-[#2B4C8A] px-4 py-2.5 text-sm text-[#F3F1E2] placeholder:text-[#6B80AE] focus:outline-none focus:border-[#A8E27C]"
                />
                {emailError && (
                  <p role="alert" className="mt-1 text-xs text-[#FCA5A5]">
                    {emailError}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label
                    htmlFor="learner-password-input"
                    className="block text-xs font-mono uppercase tracking-wider text-[#F3F1E2]"
                  >
                    Account Password *
                  </label>
                  {authMode === 'register' && (
                    <button
                      type="button"
                      onClick={() => {
                        setPassword(generateStrongPasswordSuggestion(displayName));
                        setShowPassword(true);
                        if (passwordError) setPasswordError(undefined);
                        if (serverError) setServerError(null);
                      }}
                      data-testid="suggest-password-btn"
                      className="text-[11px] font-mono text-[#A8E27C] hover:text-[#D9F99D] underline underline-offset-2 cursor-pointer transition-colors"
                    >
                      Suggest strong password
                    </button>
                  )}
                </div>
                <div className="relative">
                  <input
                    id="learner-password-input"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={authMode === 'register' ? 'new-password' : 'current-password'}
                    required
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError(undefined);
                      if (serverError) setServerError(null);
                    }}
                    placeholder={
                      authMode === 'register'
                        ? `e.g., ${PASSWORD_SUGGESTION_EXAMPLE}`
                        : 'Enter your account password'
                    }
                    className="w-full rounded-xl bg-[#071535] border border-[#2B4C8A] pl-4 pr-11 py-2.5 text-sm text-[#F3F1E2] placeholder:text-[#6B80AE] focus:outline-none focus:border-[#A8E27C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-[#8DA2CB] hover:text-[#A8E27C] cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {passwordError && (
                  <p role="alert" className="mt-1 text-xs text-[#FCA5A5]">
                    {passwordError}
                  </p>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting}
                data-testid="auth-submit-btn"
                className="w-full yuga-btn-lime px-6 py-3 font-mono text-sm font-semibold tracking-wider uppercase flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                {submitting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying Credentials...</span>
                  </>
                ) : authMode === 'register' ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    <span>Create Account &amp; Start</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Sign In</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>
          </div>

          <div className="mt-4 pt-3.5 border-t border-[#2B4C8A]/70 flex flex-wrap items-center justify-between gap-2 text-xs text-[#A7B6D6]">
            <span className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#A8E27C] shrink-0" />
              3D Lab · Analytics · AI Tutor · Quizzes
            </span>
            <span className="font-mono text-[#A8E27C]">PASSWORD PROTECTED</span>
          </div>
        </div>
      </div>
    </div>
  );
}
