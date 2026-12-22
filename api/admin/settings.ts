import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getErrorMessage,
  isMissingRelationError,
  parseBody,
  requireAdmin,
  sanitizeUrl,
} from '../_lib/supabaseAdmin.js';

const ALLOWED_FIELDS = [
  'company_name',
  'logo_url',
  'new_year_title',
  'welcome_heading',
  'welcome_description',
  'default_greeting',
  'gift_section_heading',
  'celebration_heading',
  'celebration_description',
  'claim_form_heading',
  'claim_button_text',
  'success_screen_message',
  'footer_text',
  'message_wall_heading',
  'message_wall_subtitle',
  'enable_animations',
  'enable_music',
  'enable_handover_sound',
  'music_url',
  'theme_primary',
  'theme_background',
  'theme_accent',
  'theme_surface',
  'theme_sage',
  'font_heading',
  'font_body',
] as const;

const NEW_SCHEMA_ONLY_FIELDS = [
  'celebration_heading',
  'celebration_description',
  'message_wall_subtitle',
  'enable_handover_sound',
];

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const { client } = admin;

    if (req.method !== 'PUT') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const payload = parseBody<Record<string, unknown>>(req);
    const updates: Record<string, unknown> = { id: 1, updated_at: new Date().toISOString() };

    for (const key of ALLOWED_FIELDS) {
      if (key in payload) {
        if (key === 'logo_url' || key === 'music_url') {
          const rawUrl = typeof payload[key] === 'string' ? (payload[key] as string).trim() : '';
          const safeUrl = sanitizeUrl(rawUrl);
          if (rawUrl && !safeUrl) {
            return res.status(400).json({
              error: `${key === 'logo_url' ? 'Logo URL' : 'Music URL'} must be a valid http:// or https:// URL`,
            });
          }
          updates[key] = safeUrl;
        } else {
          updates[key] = payload[key];
        }
      }
    }

    let result = await client
      .from('company_settings')
      .upsert(updates, { onConflict: 'id' })
      .select('*')
      .single();

    if (result.error && isMissingRelationError(result.error)) {
      const legacyUpdates = { ...updates };
      for (const k of NEW_SCHEMA_ONLY_FIELDS) {
        delete legacyUpdates[k];
      }
      result = await client
        .from('company_settings')
        .upsert(legacyUpdates, { onConflict: 'id' })
        .select('*')
        .single();
    }

    if (result.error) {
      return res.status(500).json({ error: result.error.message });
    }

    return res.status(200).json({ settings: result.data });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
