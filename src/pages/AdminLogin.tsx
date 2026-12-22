import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { supabase } from '../lib/supabase';
import { LuxuryBackdrop } from '../components/LuxuryBackdrop';
import { CelebrationCanvas } from '../components/CelebrationCanvas';

export function AdminLogin() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const { data, error: authError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (authError || !data.session) {
        setError(authError?.message || 'Invalid email or password.');
        return;
      }

      const { data: profile, error: profileError } = await supabase
        .from('admin_profiles')
        .select('id')
        .eq('user_id', data.session.user.id)
        .maybeSingle();

      if (profileError) {
        await supabase.auth.signOut();
        setError(`Database error while verifying admin access: ${profileError.message}`);
        return;
      }

      if (!profile) {
        await supabase.auth.signOut();
        setError(
          'This account does not have administrator privileges. Add its User UID to public.admin_profiles in Supabase.'
        );
        return;
      }

      navigate('/admin');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to sign in. Please check your connection and Supabase configuration.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="celebration-bg relative min-h-screen flex items-center justify-center px-5 overflow-hidden">
      <LuxuryBackdrop />
      <CelebrationCanvas enabled fireworks={false} />

      <div className="midnight-glass relative z-20 w-full max-w-md rounded-[2rem] p-8 sm:p-10">
        <div className="mx-auto flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-[#F3DEAA] via-[#C6A66B] to-[#9B7A3E] text-[#111820] shadow-[0_8px_24px_rgba(198,166,107,0.4)]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-5 text-center font-heading text-3xl sm:text-4xl font-semibold gold-text">
          Admin Console
        </h1>
        <p className="mt-1.5 text-center text-[11px] uppercase tracking-[0.26em] text-[#E8CE94]/70">
          New Year Celebration 2027
        </p>

        <form onSubmit={handleLogin} className="mt-8 space-y-5">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#E8CE94]/85 mb-2">
              Email Address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl border border-[#C6A66B]/30 bg-[#F7F5F0] px-4 py-3 text-sm text-[#111820] placeholder:text-[#111820]/40 focus:border-[#E8CE94] focus:outline-none focus:ring-2 focus:ring-[#C6A66B]/30"
              placeholder="admin@company.com"
            />
          </div>
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wider text-[#E8CE94]/85 mb-2">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-[#C6A66B]/30 bg-[#F7F5F0] px-4 py-3 text-sm text-[#111820] placeholder:text-[#111820]/40 focus:border-[#E8CE94] focus:outline-none focus:ring-2 focus:ring-[#C6A66B]/30"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-950/60 border border-red-400/40 px-4 py-3 text-xs text-red-200"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="gold-btn w-full rounded-full py-3.5 text-xs font-semibold uppercase tracking-[0.2em] disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
