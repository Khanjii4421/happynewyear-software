import { useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { supabase } from '../lib/supabase';
import type { CompanySettings, PublicMessage } from '../types/database';

export function MessageWallPage() {
  const [messages, setMessages] = useState<PublicMessage[]>([]);
  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    const loadInitial = async () => {
      try {
        const [msgRes, setRes] = await Promise.all([
          supabase
            .from('public_messages')
            .select('*')
            .eq('status', 'approved')
            .order('created_at', { ascending: false }),
          supabase.from('company_settings').select('*').eq('id', 1).maybeSingle(),
        ]);

        if (!active) return;

        if (msgRes.error) {
          setError(`Unable to load messages: ${msgRes.error.message}`);
        } else if (msgRes.data) {
          setMessages(msgRes.data as PublicMessage[]);
        }

        if (setRes.data) setSettings(setRes.data as CompanySettings);
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load messages.');
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    loadInitial();

    // Real-time subscription for approved messages
    const channel = supabase
      .channel('public-messages-wall')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'public_messages' },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const updated = payload.new as PublicMessage;
            setMessages((prev) => {
              const filtered = prev.filter((m) => m.id !== updated.id);
              if (updated.status === 'approved') {
                return [updated, ...filtered].sort(
                  (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
                );
              }
              return filtered;
            });
          } else if (payload.eventType === 'DELETE') {
            const deleted = payload.old as { id: string };
            setMessages((prev) => prev.filter((m) => m.id !== deleted.id));
          }
        }
      )
      .subscribe();

    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#F7F5F0] text-[#111820] flex flex-col justify-between">
      <header className="mx-auto w-full max-w-6xl px-6 pt-8 pb-4 flex items-center justify-center">
        <div className="flex items-center gap-3">
          {settings?.logo_url && (
            <img
              src={settings.logo_url}
              alt={settings.company_name || 'Company Logo'}
              className="h-10 sm:h-12 w-auto object-contain"
            />
          )}
          {settings?.company_name && (
            <span className="font-heading text-2xl font-semibold tracking-wide">
              {settings.company_name}
            </span>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-6 py-10 flex-1">
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#C6A66B]">
            {settings?.new_year_title || 'HAPPY NEW YEAR 2027'}
          </p>
          <h1 className="mt-3 font-heading text-4xl sm:text-5xl font-semibold">
            {settings?.message_wall_heading || 'New Year Wishes & Reflections'}
          </h1>
        </div>

        {loading ? (
          <div className="mt-16 text-center text-sm uppercase tracking-widest text-[#111820]/50">
            Loading messages...
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mt-16 mx-auto max-w-md rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700"
          >
            {error}
          </div>
        ) : messages.length === 0 ? (
          <div className="mt-16 mx-auto max-w-md rounded-3xl border border-[#C6A66B]/25 bg-[#E9E2D5]/40 p-10 text-center">
            <Sparkles className="mx-auto h-8 w-8 text-[#C6A66B]" />
            <p className="mt-4 font-heading text-2xl font-medium">No Wishes Yet</p>
            <p className="mt-2 text-sm text-[#111820]/65">
              Approved New Year messages from team members will appear here in real time.
            </p>
          </div>
        ) : (
          <div className="mt-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {messages.map((msg) => (
              <article
                key={msg.id}
                className="luxury-glass rounded-3xl p-7 flex flex-col justify-between transition duration-300 hover:-translate-y-1"
              >
                <p className="text-base leading-relaxed text-[#111820]/85 italic">
                  “{msg.message}”
                </p>
                <div className="mt-6 pt-4 border-t border-[#111820]/10 flex items-center justify-between">
                  <div>
                    <p className="font-heading text-lg font-semibold text-[#111820]">
                      {msg.employee_name}
                    </p>
                    <p className="text-xs uppercase tracking-wider text-[#C6A66B]">
                      {msg.designation}
                    </p>
                  </div>
                  <time className="text-[11px] text-[#111820]/45">
                    {new Date(msg.created_at).toLocaleDateString()}
                  </time>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      <footer className="py-8 text-center text-xs tracking-widest uppercase text-[#111820]/50">
        {settings?.footer_text || 'New Year Celebration 2027'}
      </footer>
    </div>
  );
}
