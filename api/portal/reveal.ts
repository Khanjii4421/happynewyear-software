import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getClientOrRespond, getErrorMessage, parseBody } from '../_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const client = getClientOrRespond(res);
    if (!client) return;

    const { token } = parseBody<{ token?: string }>(req);
    if (typeof token !== 'string' || !token.trim()) {
      return res.status(400).json({ error: 'Missing token' });
    }

    const { data: qrRow, error } = await client
      .from('qr_tokens')
      .select('id, gift_revealed_at')
      .eq('token', token.trim())
      .eq('is_active', true)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: error.message });
    }
    if (!qrRow) {
      return res.status(404).json({ error: 'Invalid QR token' });
    }

    if (!qrRow.gift_revealed_at) {
      const { error: updateErr } = await client
        .from('qr_tokens')
        .update({ gift_revealed_at: new Date().toISOString() })
        .eq('id', qrRow.id);

      if (updateErr) {
        return res.status(500).json({ error: updateErr.message });
      }
    }

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
