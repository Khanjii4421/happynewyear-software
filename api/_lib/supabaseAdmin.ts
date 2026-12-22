import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export function isSupabaseAdminConfigured(): boolean {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  return Boolean(supabaseUrl && serviceRoleKey);
}

export function getSupabaseAdmin(): SupabaseClient | null {
  const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  const cacheSignature = `${supabaseUrl}::${serviceRoleKey.slice(-8)}`;
  if (!cachedClient || cachedKey !== cacheSignature) {
    cachedClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
    cachedKey = cacheSignature;
  }

  return cachedClient;
}

export function getClientOrRespond(res: VercelResponse): SupabaseClient | null {
  const client = getSupabaseAdmin();
  if (!client) {
    res.status(500).json({
      error:
        'Server database environment variables are missing. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env / Vercel Environment Variables.',
    });
    return null;
  }
  return client;
}

export function sanitizeText(input: string): string {
  return input
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function sanitizeUrl(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return '';
  } catch {
    return '';
  }
}

export function generateSecureToken(): string {
  return crypto.randomBytes(24).toString('base64url');
}

export function parseBody<T = Record<string, unknown>>(req: VercelRequest): T {
  if (!req.body) return {} as T;
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as T;
    } catch {
      return {} as T;
    }
  }
  return req.body as T;
}

export function getErrorMessage(err: unknown, fallback = 'Internal server error'): string {
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export async function requireAdmin(
  req: VercelRequest,
  res: VercelResponse
): Promise<{ userId: string; email: string; client: SupabaseClient } | null> {
  const client = getClientOrRespond(res);
  if (!client) return null;

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: missing access token' });
    return null;
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: empty access token' });
    return null;
  }

  const { data: userData, error: userError } = await client.auth.getUser(token);
  if (userError || !userData?.user) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return null;
  }

  const { data: adminProfile, error: profileError } = await client
    .from('admin_profiles')
    .select('id, email')
    .eq('user_id', userData.user.id)
    .maybeSingle();

  if (profileError) {
    res.status(500).json({ error: `Failed to verify admin profile: ${profileError.message}` });
    return null;
  }

  if (!adminProfile) {
    res.status(401).json({ error: 'This account does not have administrator privileges.' });
    return null;
  }

  return { userId: userData.user.id, email: adminProfile.email, client };
}
