import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { clean } from '../lib/helpers';
import { InstallButton } from './InstallButton';
import { PasswordInput } from './PasswordInput';

const FEATURES = [
  {
    id: 'sealed',
    title: 'Send Sealed Messages',
    desc: 'Share special notes that can only be unsealed by your partner.',
    tag: 'Open when…',
    icon: (
      <svg className="slide-art" viewBox="0 0 96 84" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="envGrad" x1="14" y1="22" x2="78" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f5f3ff" />
            <stop offset="100%" stopColor="#c4b5fd" />
          </linearGradient>
        </defs>
        <rect x="14" y="24" width="64" height="44" rx="8" fill="url(#envGrad)" />
        <path d="M16 27l30 22L76 27" stroke="#8b5cf6" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        <path
          d="M8 52c8 16 42 24 72 6"
          stroke="#e9d5ff"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path d="M75 55l7 2-3 7" stroke="#e9d5ff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="72" cy="24" r="11" fill="#9333ea" />
        <path d="M67 24l10-4-4 10-2-4-4-2z" fill="#ffffff" />
      </svg>
    ),
  },
  {
    id: 'games',
    title: 'Play Games',
    desc: 'Have fun together with Guess me, 2 Truths 1 Lie, and Truth or dare.',
    tag: '3 games',
    icon: (
      <svg className="slide-art" viewBox="0 0 96 84" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="padGrad" x1="12" y1="22" x2="84" y2="66" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f5f3ff" />
            <stop offset="100%" stopColor="#c084fc" />
          </linearGradient>
        </defs>
        <rect x="12" y="24" width="72" height="38" rx="19" fill="url(#padGrad)" />
        <path d="M27 43h12M33 37v12" stroke="#4c1d95" strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="62" cy="39" r="3" fill="#4c1d95" />
        <circle cx="69" cy="46" r="3" fill="#7c3aed" />
        <circle cx="72" cy="20" r="9" fill="#9333ea" />
        <path d="M72 16v8M68 20h8" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'nudge',
    title: 'Nudge Your Partner',
    desc: "Send hearts or quick notes so they know you're thinking of them.",
    tag: '1-tap pings',
    icon: (
      <svg className="slide-art" viewBox="0 0 96 84" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="bellGrad" x1="24" y1="16" x2="72" y2="68" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#f5f3ff" />
            <stop offset="100%" stopColor="#d946ef" />
          </linearGradient>
        </defs>
        <path d="M48 16a18 18 0 0 0-18 18c0 16-7 21-7 21h50s-7-5-7-21a18 18 0 0 0-18-18Z" fill="url(#bellGrad)" />
        <path d="M43 60a5.5 5.5 0 0 0 10 0" stroke="#e9d5ff" strokeWidth="3" strokeLinecap="round" />
        <path
          d="M48 44s-6-3.8-6-7.8a3.4 3.4 0 0 1 6-2.2 3.4 3.4 0 0 1 6 2.2c0 4-6 7.8-6 7.8Z"
          fill="#ffffff"
        />
      </svg>
    ),
  },
  {
    id: 'streaks',
    title: 'Keep Streaks',
    desc: 'Stay consistent every day and build your shared love streak.',
    tag: 'Daily 🔥',
    icon: (
      <svg className="slide-art" viewBox="0 0 96 84" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="flameGrad" x1="48" y1="14" x2="48" y2="70" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="55%" stopColor="#fb7185" />
            <stop offset="100%" stopColor="#9333ea" />
          </linearGradient>
        </defs>
        <path
          d="M50 14c0 12-16 17-16 32a18 18 0 0 0 36 0c0-8-4-14-9-19 0 6-4 9-7 9 3-7 2-15-4-22Z"
          fill="url(#flameGrad)"
        />
        <path
          d="M48 42c0 5-5 8-5 13a6 6 0 0 0 12 0c0-4-3-8-7-13Z"
          fill="#fff7ed"
          fillOpacity="0.85"
        />
      </svg>
    ),
  },
];

export function HomeScreen({
  name,
  setName,
  code,
  setCode,
  error,
  busy,
  cryptoSupported,
  onSubmit,
  onEmailSignIn,
  onResetPassword,
}) {
  const [mode, setMode] = useState(() => (clean(code) ? 'start' : 'landing'));
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [trackIdx, setTrackIdx] = useState(1);
  const [animate, setAnimate] = useState(true);
  const [paused, setPaused] = useState(false);
  const homeRef = useRef(null);
  const touchStartXRef = useRef(null);

  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.gsap-in',
        { y: 16, scale: 0.985 },
        {
          y: 0,
          scale: 1,
          duration: 0.45,
          stagger: 0.06,
          ease: 'power3.out',
          clearProps: 'transform',
        },
      );
      gsap.fromTo(
        '.services-strip .service-item',
        { y: 12, scale: 0.92 },
        {
          y: 0,
          scale: 1,
          duration: 0.38,
          stagger: 0.05,
          delay: 0.16,
          ease: 'back.out(1.4)',
          clearProps: 'transform',
        },
      );
      gsap.to('.offer-thumb', {
        y: -4,
        duration: 2.4,
        repeat: -1,
        yoyo: true,
        ease: 'sine.inOut',
      });
    }, homeRef);
    return () => ctx.revert();
  }, [mode, step]);

  const slides = [FEATURES[FEATURES.length - 1], ...FEATURES, FEATURES[0]];
  const logicalSlide =
    trackIdx === 0
      ? FEATURES.length - 1
      : trackIdx === slides.length - 1
        ? 0
        : trackIdx - 1;

  const stepBy = (delta) => {
    setAnimate(true);
    setTrackIdx((prev) => {
      const next = prev + delta;
      if (next < 0) return 0;
      if (next >= slides.length) return slides.length - 1;
      return next;
    });
  };

  useEffect(() => {
    if (mode !== 'landing' || paused) return;
    const id = setInterval(() => {
      stepBy(1);
    }, 3400);
    return () => clearInterval(id);
  }, [mode, paused]);

  const handleTransitionEnd = () => {
    if (trackIdx === slides.length - 1) {
      setAnimate(false);
      setTrackIdx(1);
    } else if (trackIdx === 0) {
      setAnimate(false);
      setTrackIdx(FEATURES.length);
    }
  };

  const hasCode = Boolean(clean(code));
  const buttonLabel = busy ? 'Finding your game…' : hasCode ? 'Join game' : 'Start a new game';

  const handleSignInSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    await onEmailSignIn(email.trim(), password);
  };

  return (
    <section id="home" ref={homeRef} className="stack home-screen">
      {mode === 'landing' && (
        <div
          className={`onboard-shell onboard-shell--step-${step}`}
          onTouchStart={(e) => {
            touchStartXRef.current = e.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(e) => {
            const startX = touchStartXRef.current;
            const endX = e.changedTouches[0]?.clientX ?? null;
            if (startX !== null && endX !== null) {
              const diff = startX - endX;
              if (diff > 40 && step < 2) setStep((s) => s + 1);
              if (diff < -40 && step > 0) setStep((s) => s - 1);
            }
            touchStartXRef.current = null;
          }}
        >
          {step === 0 && (
            <div className="onboard-pane onboard-pane--spread gsap-in">
              <div className="onboard-brand">
                <img className="onboard-emblem" src="/favicon.png" alt="Same Moon" />
                <h1>
                  Same <span>Moon</span>
                </h1>
                <p className="onboard-sub">Together, Even Miles Apart ❤️</p>
              </div>

              <div className="onboard-spacer" aria-hidden="true" />

              <div className="onboard-bottom">
                <h2>
                  Play. Connect. <span>Love.</span>
                </h2>
                <p>Games, messages and more to keep your bond strong.</p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="onboard-pane onboard-pane--spread gsap-in">
              <div className="onboard-head">
                <h1>
                  Fun Games <span>Together</span>
                </h1>
                <p className="onboard-sub">
                  Challenge each other with exciting games like X &amp; O, 2 Truths, Truth or Dare and more!
                </p>
              </div>

              <div className="onboard-spacer" aria-hidden="true" />

              <div className="onboard-list">
                <div className="onboard-list-row">
                  <span className="onboard-row-icon" aria-hidden="true">🏆</span>
                  <div>
                    <b>Compete &amp; Win</b>
                    <span>Keep the fun alive</span>
                  </div>
                </div>
                <div className="onboard-list-row">
                  <span className="onboard-row-icon" aria-hidden="true">💗</span>
                  <div>
                    <b>Grow Closer</b>
                    <span>Share moments that matter</span>
                  </div>
                </div>
                <div className="onboard-list-row">
                  <span className="onboard-row-icon" aria-hidden="true">🔥</span>
                  <div>
                    <b>Keep Streaks</b>
                    <span>Show your love daily</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="onboard-pane onboard-pane--spread gsap-in">
              <div className="onboard-head">
                <h1>
                  Stay Connected <span>Always</span>
                </h1>
                <p className="onboard-sub">
                  Send sealed messages, nudge your partner and never let the connection fade.
                </p>
              </div>

              <div className="onboard-spacer" aria-hidden="true" />

              <div className="onboard-mini-grid">
                <div className="onboard-mini-item">
                  <span aria-hidden="true">✈️</span>
                  <span>Sealed Messages</span>
                </div>
                <div className="onboard-mini-item">
                  <span aria-hidden="true">🔔</span>
                  <span>Nudge Live</span>
                </div>
                <div className="onboard-mini-item">
                  <span aria-hidden="true">📅</span>
                  <span>Keep Streaks</span>
                </div>
              </div>
            </div>
          )}

          <div className="onboard-controls">
            <div className="onboard-dots" role="tablist" aria-label="Onboarding steps">
              {[0, 1, 2].map((idx) => (
                <button
                  key={idx}
                  type="button"
                  role="tab"
                  aria-selected={step === idx}
                  aria-label={`Step ${idx + 1}`}
                  className={'onboard-dot' + (step === idx ? ' on' : '')}
                  onClick={() => setStep(idx)}
                />
              ))}
            </div>

            {step < 2 ? (
              <div className="onboard-btn-stack">
                <button
                  type="button"
                  className="onboard-next-btn"
                  onClick={() => setStep((s) => s + 1)}
                >
                  Next →
                </button>
                <button
                  type="button"
                  className="onboard-signin-link"
                  onClick={() => setMode('signin')}
                >
                  Sign In
                </button>
              </div>
            ) : (
              <div className="onboard-btn-stack">
                <button
                  type="button"
                  className="primary onboard-start-btn"
                  onClick={() => setMode('start')}
                >
                  Get Started →
                </button>
                <button
                  type="button"
                  className="onboard-signin-link"
                  onClick={() => setMode('signin')}
                >
                  Sign In
                </button>
                <InstallButton />
              </div>
            )}
          </div>
        </div>
      )}

      {mode === 'start' && (
        <div className="home-form-wrap stack">
          <form
            className="card gsap-in"
            onSubmit={(e) => onSubmit(e, { email: email.trim(), password })}
          >
            <h2>{hasCode ? 'Join your partner' : 'Start your space'}</h2>
            <label>
              Your name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={20}
                autoComplete="given-name"
                placeholder="What your partner calls you"
                required
              />
            </label>
            <label>
              Invite code <span className="dim small">Leave empty to start a new game</span>
              <input
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={14}
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                placeholder="e.g. A7K2M-9P4QX"
              />
            </label>
            <div className="account-box">
              <p className="small dim">
                Save an account <span className="dim">(optional — log back in anytime)</span>
              </p>
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </label>
              <label>
                Password
                <PasswordInput
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete="new-password"
                  placeholder="6+ characters"
                />
              </label>
            </div>
            <button className="primary" type="submit" disabled={!cryptoSupported || busy}>
              {buttonLabel}
            </button>
            {error && (
              <p className="small them-t" role="alert">
                {error}
              </p>
            )}
          </form>
          <button type="button" className="link" onClick={() => setMode('landing')}>
            ← Back
          </button>
        </div>
      )}

      {mode === 'signin' && (
        <div className="home-form-wrap stack">
          <form className="card gsap-in" onSubmit={handleSignInSubmit}>
            <h2>Welcome back</h2>
            <p className="small dim">
              Sign in with your email and password to continue right where you left off with your partner.
            </p>
            <label>
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                required
              />
            </label>
            <label>
              Password
              <PasswordInput
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
            </label>
            <button className="primary" type="submit" disabled={busy}>
              {busy ? 'Signing in…' : 'Sign in & restore room'}
            </button>
            {onResetPassword && (
              <button
                type="button"
                className="link"
                disabled={busy}
                onClick={() => onResetPassword(email.trim())}
              >
                Forgot password?
              </button>
            )}
            {error && (
              <p className="small them-t" role="alert">
                {error}
              </p>
            )}
          </form>
          <button type="button" className="link" onClick={() => setMode('landing')}>
            ← Back
          </button>
        </div>
      )}
    </section>
  );
}
