import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateSecureToken, requireAdmin, supabaseAdmin } from '../_lib/supabaseAdmin';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { employee_id } = req.body || {};
  if (!employee_id) {
    return res.status(400).json({ error: 'employee_id is required' });
  }

  const newToken = generateSecureToken();
  const { data, error } = await supabaseAdmin
    .from('qr_tokens')
    .upsert(
      {
        employee_id,
        token: newToken,
        is_active: true,
        first_scanned_at: null,
        last_scanned_at: null,
        scan_count: 0,
        gift_revealed_at: null,
      },
      { onConflict: 'employee_id' }
    )
    .select('*')
    .single();

  if (error) {
    return res.status(500).json({ error: error.message });
  }

  return res.status(200).json({ qr_token: data });
}
