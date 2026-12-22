import type { VercelRequest, VercelResponse } from '@vercel/node';
import { requireAdmin, supabaseAdmin } from '../_lib/supabaseAdmin';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'GET') {
    const { data, error } = await supabaseAdmin
      .from('public_messages')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ messages: data || [] });
  }

  if (req.method === 'PATCH') {
    const { id, status } = req.body || {};
    if (!id || !['pending', 'approved', 'rejected', 'hidden'].includes(status)) {
      return res.status(400).json({ error: 'Valid id and status are required' });
    }

    const { data, error } = await supabaseAdmin
      .from('public_messages')
      .update({ status })
      .eq('id', id)
      .select('*')
      .single();

    if (error) return res.status(500).json({ error: error.message });
    return res.status(200).json({ message: data });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
