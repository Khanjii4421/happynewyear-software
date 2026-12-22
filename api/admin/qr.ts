import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  generateSecureToken,
  getErrorMessage,
  parseBody,
  requireAdmin,
} from '../_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const { client } = admin;

    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { employee_id } = parseBody<{ employee_id?: string }>(req);
    if (!employee_id) {
      return res.status(400).json({ error: 'employee_id is required' });
    }

    const { data: employee, error: empErr } = await client
      .from('employees')
      .select('id')
      .eq('id', employee_id)
      .maybeSingle();

    if (empErr) {
      return res.status(500).json({ error: empErr.message });
    }
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    const newToken = generateSecureToken();
    const { data, error } = await client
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
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
