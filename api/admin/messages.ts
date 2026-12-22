import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getErrorMessage, parseBody, requireAdmin } from '../_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const { client } = admin;

    if (req.method === 'GET') {
      const { data, error } = await client
        .from('public_messages')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ messages: data || [] });
    }

    if (req.method === 'PATCH') {
      const { id, status } = parseBody<{ id?: string; status?: string }>(req);
      if (!id || !status || !['pending', 'approved', 'rejected', 'hidden'].includes(status)) {
        return res.status(400).json({ error: 'Valid id and status are required' });
      }

      const { data, error } = await client
        .from('public_messages')
        .update({ status })
        .eq('id', id)
        .select('*')
        .single();

      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ message: data });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
