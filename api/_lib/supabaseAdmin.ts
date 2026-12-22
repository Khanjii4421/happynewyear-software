import { createClient } from '@supabase/supabase-js';
import type { VercelRequest } from '@vercel/node';
import crypto from 'crypto';

const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

export const supabaseAdmin = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

export function sanitizeText(input: string): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function generateSecureToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export async function requireAdmin(req: VercelRequest): Promise<{ userId: string; email: string } | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const { data: userData, error: userError } = await supabaseAdmin.auth.getUser(token);
  if (userError || !userData?.user) {
    return null;
  }

  const { data: adminProfile, error: profileError } = await supabaseAdmin
    .from('admin_profiles')
    .select('id, email')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (profileError || !adminProfile) {
    return null;
  }

  return { userId: userData.user.id, email: adminProfile.email };
}
