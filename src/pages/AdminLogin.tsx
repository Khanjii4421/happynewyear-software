import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { supabase } from '../lib/supabase';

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
    <div className="min-h-screen bg-[#F7F5F0] flex items-center justify-center px-5">
      <div className="luxury-glass w-full max-w-md rounded-3xl p-8 sm:p-10">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#111820] text-[#C6A66B]">
          <Lock className="h-5 w-5" />
        </div>
        <h1 className="mt-5 text-center font-heading text-3xl font-semibold text-[#111820]">
          Admin Portal
        </h1>
        <p className="mt-2 text-center text-xs uppercase tracking-widest text-[#111820]/55">
          New Year Gift Management 2027
        </p>

        <form onSubmit={handleLogin} className="mt-8 space-y-5">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#111820]/70 mb-2">
              Email Address
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl border border-[#111820]/15 bg-white/80 px-4 py-3 text-sm focus:border-[#C6A66B] focus:outline-none"
              placeholder="admin@company.com"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#111820]/70 mb-2">
              Password
            </label>
            <input
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-[#111820]/15 bg-white/80 px-4 py-3 text-sm focus:border-[#C6A66B] focus:outline-none"
              placeholder="••••••••"
            />
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-2xl bg-[#111820] py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-[#F7F5F0] transition hover:bg-[#1E2936] disabled:opacity-60 cursor-pointer"
          >
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
