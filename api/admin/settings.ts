import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAdmin, supabaseAdmin } from '../_lib/supabaseAdmin';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'PUT') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const payload = req.body || {};
  const allowedFields = [
    'company_name',
    'logo_url',
    'new_year_title',
    'welcome_heading',
    'welcome_description',
    'default_greeting',
    'gift_section_heading',
    'claim_form_heading',
    'claim_button_text',
    'success_screen_message',
    'footer_text',
    'message_wall_heading',
    'enable_animations',
    'enable_music',
    'music_url',
    'theme_primary',
    'theme_background',
    'theme_accent',
    'theme_surface',
    'theme_sage',
    'font_heading',
    'font_body',
  ];

  const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
  for (const key of allowedFields) {
    if (key in payload) {
      updates[key] = payload[key];
    }
  }

  const { data, error } = await supabaseAdmin
    .from('company_settings')
    .update(updates)
    .eq('id', 1)
    .select('*')
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ settings: data });
}
