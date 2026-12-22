import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getErrorMessage,
  isMissingRelationError,
  parseBody,
  requireAdmin,
  sanitizeText,
} from '../_lib/supabaseAdmin.js';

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
      const { id, status, message } = parseBody<{
        id?: string;
        status?: string;
        message?: string;
      }>(req);

      if (!id) {
        return res.status(400).json({ error: 'Message id is required' });
      }

      const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

      if (status !== undefined) {
        if (!['pending', 'approved', 'rejected', 'hidden'].includes(status)) {
          return res.status(400).json({ error: 'Invalid status' });
        }
        updates.status = status;
      }

      if (message !== undefined) {
        const cleanMessage = sanitizeText(message);
        if (!cleanMessage) {
          return res.status(400).json({ error: 'Message cannot be empty' });
        }
        if (cleanMessage.length > 300) {
          return res.status(400).json({ error: 'Message must be 300 characters or fewer' });
        }
        updates.message = cleanMessage;
      }

      if (Object.keys(updates).length === 1) {
        return res.status(400).json({ error: 'Nothing to update' });
      }

      let resUpdate = await client
        .from('public_messages')
        .update(updates)
        .eq('id', id)
        .select('*')
        .single();

      // Fallback if updated_at column hasn't been added yet
      if (resUpdate.error && isMissingRelationError(resUpdate.error)) {
        delete updates.updated_at;
        resUpdate = await client
          .from('public_messages')
          .update(updates)
          .eq('id', id)
          .select('*')
          .single();
      }

      if (resUpdate.error) return res.status(500).json({ error: resUpdate.error.message });
      return res.status(200).json({ message: resUpdate.data });
    }

    if (req.method === 'DELETE') {
      const body = parseBody<{ id?: string }>(req);
      const queryId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
      const id = typeof queryId === 'string' && queryId ? queryId : body.id;
      if (!id) {
        return res.status(400).json({ error: 'Message id is required' });
      }

      const { error } = await client.from('public_messages').delete().eq('id', id);
      if (error) return res.status(500).json({ error: error.message });
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
