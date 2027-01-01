import { useEffect, useMemo, useRef, useState } from 'react';
import { LayoutGrid, List, Sparkles, Square } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { formatDisplayName } from '../lib/names';
import type { CompanySettings, PublicMessage } from '../types/database';
import { CelebrationCanvas } from '../components/CelebrationCanvas';
import { LuxuryBackdrop } from '../components/LuxuryBackdrop';

type WallViewMode = 'grid' | 'list' | 'square';

function getDesignationPriority(designation: string | null | undefined): number {
  const norm = (designation || '').trim().toLowerCase();
  if (!norm) return 99;
  if (/\bceo\b/.test(norm) || norm.includes('chief executive')) return 1;
  if (/\bgm\b/.test(norm) || norm.includes('general manager')) return 2;
  if (
    norm.includes('admin & operation') ||
    norm.includes('admin and operation') ||
    norm.includes('admin & opration') ||
    (norm.includes('admin') && norm.includes('operat'))
  ) {
    return 3;
  }
  return 99;
}

function sortMessages(list: PublicMessage[]): PublicMessage[] {
  return [...list].sort((a, b) => {
    const prioDiff =
      getDesignationPriority(a.designation) - getDesignationPriority(b.designation);
    if (prioDiff !== 0) return prioDiff;
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });
}

interface MessageCardProps {
  msg: PublicMessage;
  viewMode: WallViewMode;
  logoUrl?: string | null;
  companyName?: string | null;
}

function MessageCard({ msg, viewMode, logoUrl, companyName }: MessageCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [isClamped, setIsClamped] = useState(false);
  const textRef = useRef<HTMLParagraphElement | null>(null);

  useEffect(() => {
    const checkOverflow = () => {
      const el = textRef.current;
      if (!el || expanded) return;
      setIsClamped(el.scrollHeight > el.clientHeight + 1);
    };

    checkOverflow();
    window.addEventListener('resize', checkOverflow);
    return () => window.removeEventListener('resize', checkOverflow);
  }, [msg.message, viewMode, expanded]);

  const clampClass = !expanded
    ? viewMode === 'square'
      ? 'line-clamp-5'
      : 'line-clamp-6'
    : '';

  return (
    <article
      className={`ivory-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between transition duration-300 hover:-translate-y-1.5 hover:border-[#C6A66B]/70 ${
        viewMode === 'square' && !expanded ? 'sm:aspect-square' : ''
      }`}
    >
      <div className="flex items-center gap-3">
        {logoUrl && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#111820] p-1.5 border border-[#C6A66B]/40">
            <img
              src={logoUrl}
              alt={companyName || 'Logo'}
              className="h-full w-full object-contain"
            />
          </div>
        )}
        <div className="min-w-0">
          <p className="font-heading text-xl font-semibold leading-tight text-[#111820] truncate">
            {formatDisplayName(msg.employee_name)}
          </p>
          {msg.designation && (
            <p className="text-[11px] font-medium uppercase tracking-wider text-[#9E7E43] truncate">
              {msg.designation}
            </p>
          )}
        </div>
      </div>

      <div className="mt-5 flex-1">
        <p
          ref={textRef}
          className={`text-sm sm:text-base leading-relaxed text-[#111820]/85 italic break-words ${clampClass}`}
        >
          “{msg.message}”
        </p>
        {(isClamped || expanded) && (
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="mt-2 inline-flex items-center text-xs font-semibold text-[#9E7E43] hover:text-[#111820] transition cursor-pointer"
          >
            {expanded ? 'Show less' : 'Read more'}
          </button>
        )}
      </div>

      <div className="mt-5 pt-3.5 border-t border-[#111820]/10 flex items-center justify-between text-[11px] text-[#111820]/50">
        <time>
          {new Date(msg.created_at).toLocaleDateString('en-US', {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </time>
        <span className="text-[#C6A66B]">★</span>
      </div>
    </article>
  );
}

export function MessageWallPage() {
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [settings, setSettings] = useState<Partial<CompanySettings> | null>(null);
  const [viewMode, setViewMode] = useState<WallViewMode>('grid');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const [msgRes, setRes] = await Promise.all([
          supabase
            .from('public_messages')
            .select('id, employee_name, designation, message, status, created_at')
            .eq('status', 'approved')
            .order('created_at', { ascending: false }),
          supabase.from('company_settings').select('*').eq('id', 1).maybeSingle(),
        ]);

        if (!active) return;

        if (msgRes.error) {
          setError(`Unable to load messages: ${msgRes.error.message}`);
        } else if (msgRes.data) {
          setMessages(sortMessages(msgRes.data as PublicMessage[]));
        }

        if (setRes.data) {
          const s = setRes.data as CompanySettings;
          setSettings(s);
          document.documentElement.style.setProperty(
            '--font-heading',
            `'${s.font_heading || 'Poppins'}', -apple-system, BlinkMacSystemFont, sans-serif`
          );
          document.documentElement.style.setProperty(
            '--font-body',
            `'${s.font_body || s.font_heading || 'Poppins'}', -apple-system, BlinkMacSystemFont, sans-serif`
          );
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load messages.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadInitial();

    const channel = supabase
      .channel('public-messages-wall')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'public_messages' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const raw = payload.new as PublicMessage;
            const safeMsg: PublicMessage = {
              id: raw.id,
              employee_name: raw.employee_name,
              designation: raw.designation,
              message: raw.message,
              status: raw.status,
              created_at: raw.created_at,
            };
            setMessages((prev) => {
              const filtered = prev.filter((m) => m.id !== safeMsg.id);
              if (safeMsg.status === 'approved') {
                return sortMessages([safeMsg, ...filtered]);
              }
              return sortMessages(filtered);
            });
          } else if (payload.eventType === 'DELETE') {
            const deleted = payload.old as { id: string };
            setMessages((prev) => sortMessages(prev.filter((m) => m.id !== deleted.id)));
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  const sortedMessages = useMemo(() => sortMessages(messages), [messages]);
  const animationsEnabled = settings?.enable_animations ?? true;

  const containerClass =
    viewMode === 'list'
      ? 'mt-10 flex flex-col gap-4 max-w-3xl mx-auto'
      : 'mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6';

  return (
    <div className="celebration-bg relative min-h-screen text-[#F7F5F0] flex flex-col justify-between overflow-x-hidden">
      <LuxuryBackdrop />
      <CelebrationCanvas enabled={animationsEnabled} fireworks />

      <header className="relative z-20 mx-auto w-full max-w-6xl px-6 pt-8 pb-2 flex items-center justify-center">
        {(settings?.logo_url || settings?.company_name) && (
          <div className="flex items-center gap-3">
            {settings?.logo_url && (
              <img
                src={settings.logo_url}
                alt={settings.company_name || 'Company Logo'}
                className="h-10 sm:h-12 w-auto object-contain"
              />
            )}
            {settings?.company_name && (
              <span className="font-heading text-xl sm:text-2xl font-semibold tracking-[0.12em] uppercase text-[#F7F5F0]">
                {settings.company_name}
              </span>
            )}
          </div>
        )}
      </header>

      <main className="relative z-20 mx-auto w-full max-w-6xl px-5 sm:px-8 py-8 sm:py-12 flex-1">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#C6A66B]">
            {settings?.new_year_title || 'HAPPY NEW YEAR 2027'}
          </p>
          <h1 className="mt-3 font-heading text-4xl sm:text-6xl font-semibold gold-text">
            {settings?.message_wall_heading || 'Our New Year Messages'}
          </h1>
          <p className="mt-3 text-sm sm:text-base font-medium tracking-[0.18em] uppercase text-[#E8CE94]/90">
            LOGO | WELCOME 2027
          </p>

          {/* View Mode Switcher: Grid, List, Square */}
          {!loading && !error && sortedMessages.length > 0 && (
            <div className="mt-6 inline-flex items-center gap-1 rounded-full border border-[#C6A66B]/30 bg-[#111820]/70 p-1 backdrop-blur-md">
              {(
                [
                  { id: 'grid', label: 'Grid', icon: LayoutGrid },
                  { id: 'list', label: 'List', icon: List },
                  { id: 'square', label: 'Square', icon: Square },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = viewMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setViewMode(id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-gradient-to-r from-[#EED69B] to-[#C6A66B] text-[#111820] shadow-sm'
                        : 'text-[#E8CE94]/75 hover:text-[#F3DEAA]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {loading ? (
          <div className="mt-16 flex flex-col items-center gap-3 text-xs uppercase tracking-[0.25em] text-[#E8CE94]/70">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#C6A66B] border-t-transparent" />
            <span>Loading wishes...</span>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-14 mx-auto max-w-md rounded-2xl border border-red-400/40 bg-red-950/60 p-6 text-center text-sm text-red-200"
          >
            {error}
          </div>
        ) : sortedMessages.length === 0 ? (
          <div className="midnight-glass mt-14 mx-auto max-w-md rounded-3xl p-10 text-center">
            <Sparkles className="mx-auto h-9 w-9 text-[#E8CE94]" />
            <p className="mt-4 font-heading text-2xl font-medium text-[#F7F5F0]">
              No Wishes Yet
            </p>
            <p className="mt-2 text-sm text-[#F7F5F0]/70">
              Approved New Year messages from our team will appear here in real time.
            </p>
          </div>
        ) : (
          <div className={containerClass}>
            {sortedMessages.map((msg) => (
              <MessageCard
                key={`${msg.id}-${viewMode}`}
                msg={msg}
                viewMode={viewMode}
                logoUrl={settings?.logo_url}
                companyName={settings?.company_name}
              />
            ))}
          </div>
        )}
      </main>

      <footer className="relative z-20 py-7 text-center text-[11px] tracking-[0.25em] uppercase text-[#E8CE94]/65">
        {settings?.footer_text || 'New Year Celebration 2027'}
      </footer>
    </div>
  );
}
