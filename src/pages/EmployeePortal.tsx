import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import gsap from 'gsap';
import { CheckCircle2, MessageSquareHeart, Volume2, VolumeX, ArrowRight } from 'lucide-react';
import { extractApiError, parseJsonSafe } from '../lib/http';
import type { PortalPayload } from '../types/database';
import { CelebrationCanvas } from '../components/CelebrationCanvas';
import { GiftBox3D } from '../components/GiftBox3D';

export function EmployeePortal() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PortalPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [burstTrigger, setBurstTrigger] = useState(0);
  const [giftRevealed, setGiftRevealed] = useState(false);

  const [employeeName, setEmployeeName] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [claimError, setClaimError] = useState('');
  const [claimed, setClaimed] = useState(false);

  const [musicPlaying, setMusicPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const heroRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!token) return;
    setLoading(true);
    fetch(`/api/portal/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const parsed = await parseJsonSafe<PortalPayload & { error?: string }>(res);
        if (!res.ok || !parsed.data) {
          throw new Error(
            extractApiError(parsed.data, `Unable to load your celebration portal (HTTP ${res.status})`)
          );
        }
        return parsed.data;
      })
      .then((payload) => {
        setData(payload);
        if (payload.qr_token.gift_revealed_at) {
          setGiftRevealed(true);
        }
        if (payload.claim) {
          setClaimed(true);
          setGiftRevealed(true);
        }
        if (payload.settings) {
          const s = payload.settings;
          document.documentElement.style.setProperty('--color-primary', s.theme_primary);
          document.documentElement.style.setProperty('--color-background', s.theme_background);
          document.documentElement.style.setProperty('--color-accent', s.theme_accent);
          document.documentElement.style.setProperty('--color-surface', s.theme_surface);
          document.documentElement.style.setProperty('--color-sage', s.theme_sage);
        }
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  useEffect(() => {
    if (!data || !heroRef.current) return;
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!data.settings?.enable_animations || prefersReduced) return;

    const ctx = gsap.context(() => {
      gsap.from('.hero-stagger', {
        opacity: 0,
        y: 22,
        duration: 0.85,
        stagger: 0.12,
        ease: 'power3.out',
      });
    }, heroRef);

    return () => ctx.revert();
  }, [data]);

  const handleRevealComplete = () => {
    setGiftRevealed(true);
    setBurstTrigger((prev) => prev + 1);
    if (token) {
      fetch('/api/portal/reveal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token }),
      }).catch(() => {});
    }
  };

  const handleClaimSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token) return;
    setClaimError('');

    if (!employeeName.trim()) {
      setClaimError('Please enter your full name.');
      return;
    }
    if (!message.trim()) {
      setClaimError('Please write a short New Year message for the team.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/portal/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          employeeName: employeeName.trim(),
          message: message.trim(),
        }),
      });
      const parsed = await parseJsonSafe<{ error?: string }>(res);
      if (!res.ok) {
        throw new Error(extractApiError(parsed.data, `Could not claim gift (HTTP ${res.status})`));
      }
      setClaimed(true);
      setBurstTrigger((prev) => prev + 1);
    } catch (err: unknown) {
      setClaimError(err instanceof Error ? err.message : 'Something went wrong');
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
      audioRef.current.play().then(() => setMusicPlaying(true)).catch(() => {});
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5F0] px-6">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-2 border-[#C6A66B] border-t-transparent" />
          <p className="mt-4 text-sm tracking-widest uppercase text-[#111820]/60">
            Preparing your celebration...
          </p>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F7F5F0] px-6">
        <div className="luxury-glass max-w-md w-full rounded-3xl p-8 text-center">
          <h1 className="font-heading text-3xl font-semibold text-[#111820]">
            Invitation Not Found
          </h1>
          <p className="mt-3 text-sm text-[#111820]/70">
            {error || 'This QR code is invalid or no longer active.'}
          </p>
          <Link
            to="/wall"
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#111820] px-6 py-3 text-xs font-medium uppercase tracking-widest text-[#F7F5F0]"
          >
            View New Year Message Wall
          </Link>
        </div>
      </div>
    );
  }

  const { employee, gift, settings } = data;
  const animationsEnabled = settings?.enable_animations ?? true;
  const personalGreeting = employee.personalized_greeting || settings.default_greeting;

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-x-hidden">
      <CelebrationCanvas enabled={animationsEnabled} burstTrigger={burstTrigger} />

      {settings.enable_music && settings.music_url && (
        <>
          <audio ref={audioRef} src={settings.music_url} loop preload="none" />
          <button
            type="button"
            onClick={toggleMusic}
            aria-label={musicPlaying ? 'Mute background music' : 'Play background music'}
            className="fixed bottom-5 right-5 z-40 flex h-11 w-11 items-center justify-center rounded-full bg-[#111820] text-[#C6A66B] shadow-lg transition hover:scale-105"
          >
            {musicPlaying ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
          </button>
        </>
      )}

      {/* Header with Company Logo & Name */}
      <header className="relative z-20 mx-auto w-full max-w-4xl px-6 pt-8 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          {settings.logo_url && (
            <img
              src={settings.logo_url}
              alt={settings.company_name || 'Company Logo'}
              className="h-11 sm:h-14 w-auto object-contain"
            />
          )}
          {settings.company_name && (
            <span className="font-heading text-xl sm:text-2xl font-semibold tracking-wide text-[#111820]">
              {settings.company_name}
            </span>
          )}
        </div>
        <Link
          to="/wall"
          className="inline-flex items-center gap-2 rounded-full border border-[#C6A66B]/40 bg-[#F7F5F0]/80 px-4 py-2 text-xs font-medium tracking-wider uppercase text-[#111820] transition hover:border-[#C6A66B]"
        >
          <MessageSquareHeart className="h-3.5 w-3.5 text-[#C6A66B]" />
          <span>Message Wall</span>
        </Link>
      </header>

      <main ref={heroRef} className="relative z-20 mx-auto w-full max-w-3xl px-5 py-6 sm:py-10">
        {/* Screen 1: Animated New Year Welcome */}
        <section className="text-center">
          <p className="hero-stagger text-xs sm:text-sm font-semibold uppercase tracking-[0.28em] text-[#C6A66B]">
            {settings.new_year_title}
          </p>
          <h1 className="hero-stagger mt-3 font-heading text-4xl sm:text-6xl font-semibold leading-tight text-[#111820]">
            {settings.welcome_heading}
          </h1>
          <p className="hero-stagger mt-3 text-base sm:text-lg text-[#111820]/70">
            {settings.welcome_description}
          </p>

          <div className="hero-stagger mt-8 mx-auto max-w-xl rounded-3xl border border-[#C6A66B]/25 bg-[#E9E2D5]/45 px-6 py-6 sm:px-8">
            <p className="text-xs uppercase tracking-[0.2em] text-[#111820]/55">
              Prepared Exclusively For
            </p>
            <h2 className="mt-1 font-heading text-2xl sm:text-3xl font-semibold text-[#111820]">
              {employee.full_name}
            </h2>
            <p className="text-xs uppercase tracking-widest text-[#C6A66B] mt-0.5">
              {employee.designation}
            </p>
            {personalGreeting && (
              <p className="mt-4 text-sm sm:text-base italic leading-relaxed text-[#111820]/80">
                “{personalGreeting}”
              </p>
            )}
          </div>
        </section>

        {/* Screen 2: Personalized Gift Experience */}
        <section className="mt-10 sm:mt-14">
          <div className="text-center mb-2">
            <h2 className="font-heading text-2xl sm:text-3xl font-medium text-[#111820]">
              {settings.gift_section_heading}
            </h2>
          </div>

          <GiftBox3D
            giftName={gift.gift_name}
            giftDescription={gift.gift_description}
            giftImageUrl={gift.gift_image_url}
            alreadyRevealed={giftRevealed}
            animationsEnabled={animationsEnabled}
            onRevealComplete={handleRevealComplete}
          />
        </section>

        {/* Screen 3: Claim Your Gift OR Screen 4: Gift Claimed Successfully */}
        {giftRevealed && (
          <section className="mt-8 sm:mt-12">
            {!claimed ? (
              <form
                onSubmit={handleClaimSubmit}
                className="luxury-glass mx-auto max-w-lg rounded-3xl p-6 sm:p-9"
              >
                <h3 className="font-heading text-2xl sm:text-3xl font-semibold text-center text-[#111820]">
                  {settings.claim_form_heading}
                </h3>
                <p className="mt-2 text-center text-xs sm:text-sm text-[#111820]/65">
                  Confirm your name and share a New Year wish with the team.
                </p>

                <div className="mt-6 space-y-5">
                  <div>
                    <label
                      htmlFor="employeeName"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#111820]/70 mb-2"
                    >
                      Employee Name
                    </label>
                    <input
                      id="employeeName"
                      type="text"
                      required
                      value={employeeName}
                      onChange={(e) => setEmployeeName(e.target.value)}
                      placeholder="Enter your full name"
                      className="w-full rounded-2xl border border-[#111820]/15 bg-white/80 px-4 py-3.5 text-sm text-[#111820] placeholder:text-[#111820]/35 focus:border-[#C6A66B] focus:outline-none focus:ring-2 focus:ring-[#C6A66B]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="newYearMessage"
                      className="block text-xs font-semibold uppercase tracking-wider text-[#111820]/70 mb-2"
                    >
                      New Year Message
                    </label>
                    <textarea
                      id="newYearMessage"
                      required
                      rows={3}
                      maxLength={500}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="May our bugs disappear before our deadlines!"
                      className="w-full rounded-2xl border border-[#111820]/15 bg-white/80 px-4 py-3.5 text-sm text-[#111820] placeholder:text-[#111820]/35 focus:border-[#C6A66B] focus:outline-none focus:ring-2 focus:ring-[#C6A66B]/20"
                    />
                  </div>

                  {claimError && (
                    <div
                      role="alert"
                      className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-red-700"
                    >
                      {claimError}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-2xl bg-[#111820] py-4 px-6 text-xs sm:text-sm font-semibold uppercase tracking-[0.2em] text-[#F7F5F0] shadow-lg transition hover:bg-[#1E2936] disabled:opacity-60 cursor-pointer"
                  >
                    {submitting ? 'Processing...' : settings.claim_button_text}
                  </button>
                </div>
              </form>
            ) : (
              <div className="luxury-glass mx-auto max-w-lg rounded-3xl p-8 sm:p-10 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#A6B1A0]/25 text-[#111820]">
                  <CheckCircle2 className="h-8 w-8 text-[#C6A66B]" />
                </div>
                <h3 className="mt-5 font-heading text-3xl sm:text-4xl font-semibold text-[#111820]">
                  YOUR GIFT HAS BEEN CLAIMED!
                </h3>
                <p className="mt-4 text-sm sm:text-base leading-relaxed text-[#111820]/75">
                  {settings.success_screen_message}
                </p>
                <Link
                  to="/wall"
                  className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#111820] px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.18em] text-[#F7F5F0] transition hover:bg-[#1E2936]"
                >
                  <span>Visit Message Wall</span>
                  <ArrowRight className="h-4 w-4 text-[#C6A66B]" />
                </Link>
              </div>
            )}
          </section>
        )}
      </main>

      <footer className="relative z-20 py-8 text-center text-xs tracking-widest uppercase text-[#111820]/50">
        {settings.footer_text}
      </footer>
    </div>
  );
}
