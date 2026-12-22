import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';

let cachedClient: SupabaseClient | null = null;
let cachedKey = '';

export const DEFAULT_COMPANY_SETTINGS = {
  company_name: '',
  logo_url: '',
  new_year_title: 'HAPPY NEW YEAR 2027',
  welcome_heading: 'A New Year. A New Beginning.',
  welcome_description: 'A Special Surprise Awaits You!',
  default_greeting: 'Wishing you an amazing year ahead!',
  gift_section_heading: 'A Little Celebration, A Big Thank You!',
  celebration_heading: 'A Little Celebration, A Big Thank You!',
  celebration_description: 'Your presence makes our team special. Share a New Year wish with us!',
  claim_form_heading: 'Leave Your New Year Message',
  claim_button_text: 'SUBMIT MY MESSAGE',
  success_screen_message:
    'Thank you for being part of our team. May 2027 bring happiness, success and unforgettable memories!',
  footer_text: 'New Year Celebration 2027',
  message_wall_heading: 'Our New Year Messages',
  message_wall_subtitle: 'Different people. One team. Countless memories.',
  enable_animations: true,
  enable_music: false,
  enable_handover_sound: false,
  music_url: '',
  theme_primary: '#111820',
  theme_background: '#F7F5F0',
  theme_accent: '#C6A66B',
  theme_surface: '#E9E2D5',
  theme_sage: '#A6B1A0',
  font_heading: 'Poppins',
  font_body: 'Calibri',
};

export function buildPublicSettings(row: Record<string, unknown> | null | undefined) {
  const s = row || {};
  const str = (k: keyof typeof DEFAULT_COMPANY_SETTINGS) =>
    typeof s[k] === 'string' && (s[k] as string).length > 0
      ? (s[k] as string)
      : (DEFAULT_COMPANY_SETTINGS[k] as string);
  const bool = (k: keyof typeof DEFAULT_COMPANY_SETTINGS) =>
    typeof s[k] === 'boolean' ? (s[k] as boolean) : (DEFAULT_COMPANY_SETTINGS[k] as boolean);

  return {
    company_name: typeof s.company_name === 'string' ? s.company_name : '',
    logo_url: typeof s.logo_url === 'string' ? s.logo_url : '',
    new_year_title: str('new_year_title'),
    welcome_heading: str('welcome_heading'),
    welcome_description: str('welcome_description'),
    default_greeting: str('default_greeting'),
    gift_section_heading: str('gift_section_heading'),
    celebration_heading: str('celebration_heading'),
    celebration_description: str('celebration_description'),
    claim_form_heading: str('claim_form_heading'),
    claim_button_text: str('claim_button_text'),
    success_screen_message: str('success_screen_message'),
    footer_text: str('footer_text'),
    message_wall_heading: str('message_wall_heading'),
    message_wall_subtitle: str('message_wall_subtitle'),
    enable_animations: bool('enable_animations'),
    enable_music: bool('enable_music'),
    music_url: typeof s.music_url === 'string' ? s.music_url : '',
    theme_primary: str('theme_primary'),
    theme_background: str('theme_background'),
    theme_accent: str('theme_accent'),
    theme_surface: str('theme_surface'),
    theme_sage: str('theme_sage'),
    font_heading: str('font_heading'),
    font_body: str('font_body'),
  };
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

const HONORIFIC_PREFIX_RE = /^(mr\.?|mrs\.?|ms\.?|miss|dr\.?|engr\.?|prof\.?|mx\.?|sir|madam)\s+/i;

export function stripHonorific(rawName: string): string {
  let clean = sanitizeText(rawName || '');
  while (HONORIFIC_PREFIX_RE.test(clean)) {
    clean = clean.replace(HONORIFIC_PREFIX_RE, '').trim();
  }
  return clean || sanitizeText(rawName || '');
}

export function formatDisplayName(rawName: string): string {
  const trimmed = sanitizeText(rawName || '');
  if (!trimmed) return '';
  const match = trimmed.match(/^(mr|mrs|ms|miss|dr|engr|prof|mx|sir|madam)\.?\s+(.*)$/i);
  if (match) {
    const map: Record<string, string> = {
      mr: 'Mr',
      mrs: 'Mrs',
      ms: 'Ms',
      miss: 'Miss',
      dr: 'Dr',
      engr: 'Engr',
      prof: 'Prof',
      mx: 'Mx',
      sir: 'Sir',
      madam: 'Madam',
    };
    return `${map[match[1].toLowerCase()] || match[1]} ${match[2].trim()}`;
  }
  return trimmed;
}

export function buildPickupCode(rawName: string, sequenceNumber: number): string {
  const clean = stripHonorific(rawName);
  const parts = clean.split(/\s+/).filter(Boolean);
  let initials = 'NY';
  if (parts.length === 1) {
    initials = parts[0].slice(0, 2).toUpperCase().padEnd(2, 'X');
  } else if (parts.length >= 2) {
    initials = `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }
  const padded = String(Math.max(1, sequenceNumber)).padStart(3, '0');
  return `${initials}-${padded}`;
}

export function sanitizeUrl(input: string): string {
  const trimmed = (input || '').trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('private:')) {
    return trimmed;
  }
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

export function isMissingRelationError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === '42703' ||
    error.code === 'PGRST204' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('does not exist')) ||
    Boolean(error.message?.includes('schema cache'))
  );
}

export async function resolveGiftImageUrl(
  client: SupabaseClient,
  rawUrl: string | null | undefined
): Promise<string> {
  const val = (rawUrl || '').trim();
  if (!val) return '';
  if (val.startsWith('private:')) {
    const storagePath = val.slice('private:'.length);
    const { data, error } = await client.storage
      .from('gift-assets')
      .createSignedUrl(storagePath, 3600);
    if (error || !data?.signedUrl) return '';
    return data.signedUrl;
  }
  return val;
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
