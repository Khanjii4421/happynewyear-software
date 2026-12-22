import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import gsap from 'gsap';
import {
  ArrowRight,
  Check,
  Gift,
  Music2,
  Pencil,
  Sparkles,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { extractApiError, parseJsonSafe } from '../lib/http';
import { formatDisplayName } from '../lib/names';
import { unlockAndCelebrateSound } from '../lib/fireworkAudio';
import type { EmployeePortalPayload } from '../types/database';
import { CelebrationCanvas } from '../components/CelebrationCanvas';
import { LuxuryBackdrop } from '../components/LuxuryBackdrop';
import { GiftBox3D } from '../components/GiftBox3D';

type ScreenStep = 'welcome' | 'celebration' | 'form' | 'success';

const MAX_MESSAGE_LENGTH = 300;

export function EmployeePortal() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<EmployeePortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [screen, setScreen] = useState<ScreenStep>('welcome');
  const [codeRevealed, setCodeRevealed] = useState(false);

  const [burstTrigger, setBurstTrigger] = useState(0);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const [sfxEnabled, setSfxEnabled] = useState(true);
  const [musicPlaying, setMusicPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;

    fetch(`/api/portal/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const parsed = await parseJsonSafe<EmployeePortalPayload & { error?: string }>(res);
        if (!res.ok || !parsed.data) {
          throw new Error(
            extractApiError(parsed.data, `Unable to verify your invitation (HTTP ${res.status})`)
          );
        }
        return parsed.data;
      })
      .then((payload) => {
        if (!active) return;
        setData(payload);
        if (payload.submission) {
          setScreen('success');
          setCodeRevealed(true);
        }
        if (payload.settings) {
          const s = payload.settings;
          document.documentElement.style.setProperty('--color-primary', s.theme_primary);
          document.documentElement.style.setProperty('--color-background', s.theme_background);
          document.documentElement.style.setProperty('--color-accent', s.theme_accent);
          document.documentElement.style.setProperty('--color-surface', s.theme_surface);
          document.documentElement.style.setProperty('--color-sage', s.theme_sage);
          document.documentElement.style.setProperty(
            '--font-heading',
            `'${s.font_heading || 'Poppins'}', -apple-system, BlinkMacSystemFont, sans-serif`
          );
          document.documentElement.style.setProperty(
            '--font-body',
            `'${s.font_body || 'Calibri'}', 'Segoe UI', Arial, sans-serif`
          );
        }
      })
      .catch((err: Error) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [token]);

  useEffect(() => {
    if (!data || !stageRef.current) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!data.settings.enable_animations || prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.stage-stagger',
        { opacity: 0, y: 20 },
        {
          opacity: 1,
          y: 0,
          duration: 0.72,
          stagger: 0.1,
          ease: 'power3.out',
          clearProps: 'transform',
        }
      );
    }, stageRef);

    return () => ctx.revert();
  }, [data, screen]);

  const startMusicIfConfigured = () => {
    if (audioRef.current && data?.settings.enable_music && data.settings.music_url && !musicPlaying) {
      audioRef.current
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => {});
    }
  };

  const handleLetsCelebrate = () => {
    if (sfxEnabled) unlockAndCelebrateSound();
    startMusicIfConfigured();
    setBurstTrigger((prev) => prev + 1);
    setScreen('celebration');
  };

  const handleBoxRevealed = () => {
    setCodeRevealed(true);
    setBurstTrigger((prev) => prev + 1);
    if (sfxEnabled) unlockAndCelebrateSound();
  };

  const handleSubmitMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setSubmitError('');

    const trimmed = message.trim();
    if (!trimmed) {
      setSubmitError('Please write a New Year message before submitting.');
      return;
    }
    if (trimmed.length > MAX_MESSAGE_LENGTH) {
      setSubmitError(`Message must be ${MAX_MESSAGE_LENGTH} characters or fewer.`);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/portal/message', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, message: trimmed }),
      });
      const parsed = await parseJsonSafe<{
        submission?: EmployeePortalPayload['submission'];
        error?: string;
      }>(res);
      if (!res.ok) {
        if (res.status === 409) {
          setScreen('success');
          return;
        }
        throw new Error(
          extractApiError(parsed.data, `Could not submit your message (HTTP ${res.status})`)
        );
      }
      if (sfxEnabled) unlockAndCelebrateSound();
      setScreen('success');
      setBurstTrigger((prev) => prev + 1);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSubmitting(false);
    }
  };

  const toggleMusic = () => {
    if (!audioRef.current) return;
    if (musicPlaying) {
      audioRef.current.pause();
      setMusicPlaying(false);
    } else {
      audioRef.current
        .play()
        .then(() => setMusicPlaying(true))
        .catch(() => {});
    }
  };

  const toggleSfx = () => {
    setSfxEnabled((prev) => {
      const next = !prev;
      if (next) unlockAndCelebrateSound();
      return next;
    });
  };

  if (loading) {
    return (
      <div className="celebration-bg min-h-screen flex flex-col items-center justify-center px-6 text-[#F7F5F0]">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#C6A66B] border-t-transparent" />
        <p className="mt-4 text-xs tracking-[0.28em] uppercase text-[#E8CE94]/80">
          Preparing your invitation...
        </p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="celebration-bg relative min-h-screen flex items-center justify-center px-5">
        <LuxuryBackdrop />
        <div className="midnight-glass relative z-20 max-w-md w-full rounded-3xl p-8 text-center">
          <Sparkles className="mx-auto h-9 w-9 text-[#C6A66B]" />
          <h1 className="mt-4 font-heading text-3xl font-semibold gold-text">
            Invitation Not Found
          </h1>
          <p className="mt-3 text-sm text-[#F7F5F0]/75 leading-relaxed">
            {error || 'This QR invitation link is invalid or no longer active.'}
          </p>
          <Link
            to="/messages"
            className="gold-btn mt-7 inline-flex items-center gap-2 rounded-full px-7 py-3 text-xs font-semibold uppercase tracking-[0.18em]"
          >
            <span>View Message Wall</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  const { employee, settings } = data;
  const animationsEnabled = settings.enable_animations;
  const displayName = formatDisplayName(employee.full_name);
  const pickupCode = employee.pickup_code || 'NY-001';
  const personalGreeting = employee.personalized_greeting || settings.default_greeting;

  const titleUpper = settings.new_year_title.trim();
  const isDefaultTitle = titleUpper.toUpperCase() === 'HAPPY NEW YEAR 2027';

  return (
    <div className="celebration-bg relative min-h-screen flex flex-col justify-between overflow-x-hidden text-[#F7F5F0]">
      <LuxuryBackdrop showSkyline={screen === 'welcome' || screen === 'success'} />
      <CelebrationCanvas
        enabled={animationsEnabled}
        burstTrigger={burstTrigger}
        fireworks={screen === 'welcome' || screen === 'celebration' || screen === 'success'}
        soundEnabled={sfxEnabled && animationsEnabled}
      />

      {/* Sound Controls (Fireworks Sound + Optional Uploaded Music) */}
      <div className="fixed bottom-5 right-5 z-40 flex items-center gap-2">
        {settings.enable_music && settings.music_url && (
          <>
            <audio ref={audioRef} src={settings.music_url} loop preload="none" />
            <button
              type="button"
              onClick={toggleMusic}
              aria-label={musicPlaying ? 'Pause background music' : 'Play background music'}
              title={musicPlaying ? 'Pause music' : 'Play music'}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-[#C6A66B]/55 bg-[#111820]/85 text-[#E8CE94] shadow-lg backdrop-blur transition hover:scale-105 cursor-pointer"
            >
              <Music2 className={`h-4 w-4 ${musicPlaying ? 'text-[#F3DEAA]' : 'opacity-45'}`} />
            </button>
          </>
        )}
        <button
          type="button"
          onClick={toggleSfx}
          aria-label={sfxEnabled ? 'Mute firework sounds' : 'Enable firework sounds'}
          title={sfxEnabled ? 'Mute fireworks sound' : 'Turn on fireworks sound'}
          className="flex h-11 w-11 items-center justify-center rounded-full border border-[#C6A66B]/55 bg-[#111820]/85 text-[#E8CE94] shadow-lg backdrop-blur transition hover:scale-105 cursor-pointer"
        >
          {sfxEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 opacity-55" />}
        </button>
      </div>

      {/* Company Logo Header (borderless, no box) */}
      <header className="relative z-20 mx-auto w-full max-w-2xl px-6 pt-7 pb-2 flex flex-col items-center justify-center text-center">
        {(settings.logo_url || settings.company_name) && (
          <div className="flex items-center gap-3">
            {settings.logo_url && (
              <img
                src={settings.logo_url}
                alt={settings.company_name || 'Company Logo'}
                className="h-10 sm:h-12 w-auto object-contain"
              />
            )}
            {settings.company_name && (
              <span className="font-heading text-lg sm:text-xl font-semibold tracking-[0.14em] uppercase text-[#F7F5F0]">
                {settings.company_name}
              </span>
            )}
          </div>
        )}
      </header>

      <main
        ref={stageRef}
        className="relative z-20 mx-auto flex w-full max-w-lg flex-1 flex-col items-center justify-center px-5 py-6"
      >
        {/* Screen 1 — Welcome */}
        {screen === 'welcome' && (
          <section className="w-full text-center flex flex-col items-center">
            {isDefaultTitle ? (
              <h1 className="stage-stagger font-heading font-semibold leading-[0.95] tracking-[0.04em] gold-text">
                <span className="block text-5xl sm:text-6xl">HAPPY</span>
                <span className="block text-5xl sm:text-6xl mt-1">NEW YEAR</span>
                <span className="block text-7xl sm:text-8xl mt-1 font-bold tracking-[0.08em]">
                  2027
                </span>
              </h1>
            ) : (
              <h1 className="stage-stagger font-heading text-5xl sm:text-6xl font-semibold leading-tight gold-text">
                {titleUpper}
              </h1>
            )}

            <div className="stage-stagger my-5 flex items-center justify-center gap-3 w-52">
              <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#C6A66B]" />
              <span className="text-[#E8CE94] text-sm">★</span>
              <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#C6A66B]" />
            </div>

            <p className="stage-stagger font-heading text-lg sm:text-xl text-[#F7F5F0]/90">
              {settings.welcome_heading}
            </p>
            <p className="stage-stagger mt-1 text-sm sm:text-base text-[#F7F5F0]/75">
              {settings.welcome_description}
            </p>

            {/* Personalized Greeting Card: "Dear" above, "Mr Bilal Yousaf" / "Miss ..." below */}
            <div className="stage-stagger midnight-glass mt-7 w-full rounded-3xl px-6 py-5 sm:px-8">
              <p className="text-xs uppercase tracking-[0.26em] text-[#E8CE94]">Dear</p>
              <p className="mt-0.5 font-heading text-2xl sm:text-3xl font-semibold text-[#F7F5F0]">
                {displayName}
              </p>
              <p className="mt-2.5 text-sm text-[#E8CE94]/90 leading-relaxed">
                {personalGreeting}
              </p>
            </div>

            <button
              type="button"
              onClick={handleLetsCelebrate}
              className="stage-stagger gold-btn mt-7 inline-flex items-center gap-2.5 rounded-full px-9 py-3.5 text-xs sm:text-sm font-semibold uppercase tracking-[0.16em] cursor-pointer"
            >
              <span>Let&apos;s Celebrate</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </section>
        )}

        {/* Screen 2 — Interactive Gift Box (Click → Lid Opens → Flips & Reveals Pickup Code like BY-002) */}
        {screen === 'celebration' && (
          <section className="w-full text-center flex flex-col items-center">
            <div className="stage-stagger w-full flex justify-center">
              <GiftBox3D
                pickupCode={pickupCode}
                animationsEnabled={animationsEnabled}
                alreadyRevealed={codeRevealed}
                onRevealComplete={handleBoxRevealed}
              />
            </div>

            <div className="stage-stagger my-3 flex items-center justify-center gap-3 w-40">
              <span className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-[#C6A66B]" />
              <span className="text-[#E8CE94] text-xs">★</span>
              <span className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-[#C6A66B]" />
            </div>

            <h2 className="stage-stagger font-heading text-2xl sm:text-3xl font-semibold leading-tight gold-text">
              {settings.celebration_heading || 'A Little Celebration, A Big Thank You!'}
            </h2>
            <p className="stage-stagger mt-2 max-w-sm text-sm text-[#F7F5F0]/80 leading-relaxed">
              {settings.celebration_description ||
                'Your presence makes our team special. Share a New Year wish with us!'}
            </p>

            {codeRevealed && (
              <button
                type="button"
                onClick={() => setScreen('form')}
                className="stage-stagger gold-btn mt-7 inline-flex items-center gap-2.5 rounded-full px-9 py-3.5 text-xs sm:text-sm font-semibold uppercase tracking-[0.16em] cursor-pointer"
              >
                <span>Leave Your Message</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            )}
          </section>
        )}

        {/* Screen 3 — New Year Message Form */}
        {screen === 'form' && (
          <section className="w-full pt-6">
            <form
              onSubmit={handleSubmitMessage}
              className="stage-stagger midnight-glass relative w-full rounded-[2rem] px-6 pb-8 pt-12 sm:px-9"
            >
              <div className="absolute -top-7 left-1/2 -translate-x-1/2 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F3DEAA] via-[#C6A66B] to-[#9B7A3E] text-[#111820] shadow-[0_10px_28px_rgba(198,166,107,0.5)] border border-[#FFF5D9]/50">
                <Gift className="h-7 w-7" />
              </div>

              <h2 className="text-center font-heading text-3xl sm:text-4xl font-semibold gold-text">
                {settings.claim_form_heading || 'Leave Your New Year Message'}
              </h2>
              <p className="mt-2 text-center text-xs sm:text-sm text-[#F7F5F0]/75 leading-relaxed">
                Share a wish, a funny thought, or a memorable message for our amazing team!
              </p>

              <div className="mt-7 space-y-4">
                <div className="flex items-start gap-3.5 rounded-2xl bg-[#F7F5F0] px-4 py-3.5 text-[#111820] shadow-inner">
                  <div className="mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E9E2D5] text-[#111820]">
                    <User className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <label
                      htmlFor="employeeNameReadonly"
                      className="block text-[11px] font-semibold uppercase tracking-wider text-[#111820]/55"
                    >
                      Employee Name
                    </label>
                    <input
                      id="employeeNameReadonly"
                      type="text"
                      readOnly
                      aria-readonly="true"
                      value={displayName}
                      className="mt-0.5 w-full bg-transparent text-base font-medium text-[#111820] focus:outline-none cursor-default"
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F7F5F0] px-4 py-3.5 text-[#111820] shadow-inner focus-within:ring-2 focus-within:ring-[#C6A66B]">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="newYearMessage"
                      className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-[#111820]/60"
                    >
                      <Pencil className="h-3.5 w-3.5 text-[#9E7E43]" />
                      <span>Your New Year Message</span>
                    </label>
                    <span className="text-[11px] font-medium text-[#111820]/45">
                      {message.length}/{MAX_MESSAGE_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="newYearMessage"
                    required
                    rows={4}
                    maxLength={MAX_MESSAGE_LENGTH}
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Share a wish, a funny thought or a memorable message for our team..."
                    className="w-full resize-none bg-transparent text-sm sm:text-base leading-relaxed text-[#111820] placeholder:text-[#111820]/40 focus:outline-none"
                  />
                </div>

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-red-400/40 bg-red-950/60 px-4 py-3 text-xs text-red-200"
                  >
                    {submitError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="gold-btn mt-2 w-full inline-flex items-center justify-center gap-2 rounded-full py-4 px-6 text-xs sm:text-sm font-semibold uppercase tracking-[0.18em] disabled:opacity-60 cursor-pointer"
                >
                  <span>
                    {submitting
                      ? 'Submitting...'
                      : settings.claim_button_text || 'SUBMIT MY MESSAGE'}
                  </span>
                  {!submitting && <ArrowRight className="h-4 w-4" />}
                </button>
              </div>
            </form>
          </section>
        )}

        {/* Screen 4 — Success */}
        {screen === 'success' && (
          <section className="w-full text-center flex flex-col items-center">
            <div className="stage-stagger relative flex h-24 w-24 items-center justify-center rounded-full border-[3px] border-[#E8CE94] bg-[#C6A66B]/15 shadow-[0_0_50px_rgba(232,206,148,0.45)]">
              <Check className="h-12 w-12 text-[#F3DEAA]" strokeWidth={2.8} />
            </div>

            <h2 className="stage-stagger mt-7 font-heading text-3xl sm:text-4xl font-semibold leading-tight gold-text">
              YOUR MESSAGE HAS BEEN RECEIVED!
            </h2>

            <div className="stage-stagger midnight-glass mt-5 rounded-2xl px-7 py-4 border border-[#C6A66B]/55">
              <p className="text-[10px] uppercase tracking-[0.26em] text-[#E8CE94]">
                Your Pickup Code
              </p>
              <p className="mt-1 font-heading text-3xl font-bold tracking-[0.14em] gold-text select-all">
                {pickupCode}
              </p>
            </div>

            <p className="stage-stagger mt-5 text-sm sm:text-base text-[#F7F5F0]/85">
              Thank you for being part of our team, {displayName}.
            </p>
            <p className="stage-stagger mt-2 max-w-sm font-heading text-lg italic text-[#E8CE94]">
              {settings.success_screen_message ||
                'May 2027 bring happiness, success and unforgettable memories!'}
            </p>

            <Link
              to="/messages"
              className="stage-stagger gold-btn mt-7 inline-flex items-center gap-2.5 rounded-full px-8 py-3.5 text-xs sm:text-sm font-semibold uppercase tracking-[0.16em]"
            >
              <span>View Message Wall</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </section>
        )}
      </main>

      <footer className="relative z-20 py-5 px-6 text-center text-[11px] tracking-[0.22em] uppercase text-[#E8CE94]/65">
        {settings.footer_text}
      </footer>
    </div>
  );
}
