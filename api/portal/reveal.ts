import type { VercelRequest, VercelResponse } from '@vercel/node';
import { supabaseAdmin } from '../_lib/supabaseAdmin';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { token } = req.body || {};
  if (typeof token !== 'string' || !token.trim()) {
    return res.status(400).json({ error: 'Missing token' });
  }

  const { data: qrRow, error } = await supabaseAdmin
    .from('qr_tokens')
    .select('id, gift_revealed_at')
    .eq('token', token.trim())
    .eq('is_active', true)
    .maybeSingle();

  if (error || !qrRow) {
    return res.status(404).json({ error: 'Invalid QR token' });
  }

  if (!qrRow.gift_revealed_at) {
    await supabaseAdmin
      .from('qr_tokens')
      .update({ gift_revealed_at: new Date().toISOString() })
      .eq('id', qrRow.id);
  }

  return res.status(200).json({ ok: true });
}
