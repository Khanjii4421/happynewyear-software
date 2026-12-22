import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getErrorMessage,
  isMissingRelationError,
  parseBody,
  requireAdmin,
  resolveGiftImageUrl,
  sanitizeText,
  sanitizeUrl,
} from '../_lib/supabaseAdmin.js';

const VALID_HANDOVER_STATUSES = ['assigned', 'ready_for_handover', 'handed_over'] as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const { client, userId } = admin;

    // Update private gift assignment details
    if (req.method === 'PUT') {
      const { employee_id, gift_name, gift_description, gift_price, gift_image_url } = parseBody<{
        employee_id?: string;
        gift_name?: string;
        gift_description?: string;
        gift_price?: string;
        gift_image_url?: string;
      }>(req);

      if (!employee_id || !gift_name?.trim()) {
        return res.status(400).json({ error: 'Employee ID and gift name are required' });
      }

      const rawImg = (gift_image_url || '').trim();
      const safeImg = sanitizeUrl(rawImg);
      if (rawImg && !safeImg) {
        return res
          .status(400)
          .json({ error: 'Gift image must be a valid http://, https://, or private asset path' });
      }

      const payload: Record<string, unknown> = {
        employee_id,
        gift_name: sanitizeText(gift_name),
        gift_description: sanitizeText(gift_description || ''),
        gift_image_url: safeImg,
        updated_at: new Date().toISOString(),
      };
      if (gift_price !== undefined) {
        payload.gift_price = sanitizeText(gift_price || '');
      }

      let giftRes = await client
        .from('gifts')
        .upsert(payload, { onConflict: 'employee_id' })
        .select('*')
        .single();

      if (giftRes.error && isMissingRelationError(giftRes.error) && 'gift_price' in payload) {
        delete payload.gift_price;
        giftRes = await client
          .from('gifts')
          .upsert(payload, { onConflict: 'employee_id' })
          .select('*')
          .single();
      }

      if (giftRes.error) {
        return res.status(500).json({ error: giftRes.error.message });
      }

      // Ensure handover row links to this gift
      await client.from('gift_handovers').upsert(
        {
          employee_id,
          gift_id: giftRes.data.id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'employee_id' }
      );

      return res.status(200).json({
        gift: {
          ...giftRes.data,
          signed_image_url: await resolveGiftImageUrl(client, giftRes.data.gift_image_url),
        },
      });
    }

    // Update physical gift handover status
    if (req.method === 'PATCH') {
      const { employee_id, status, notes } = parseBody<{
        employee_id?: string;
        status?: string;
        notes?: string;
      }>(req);

      if (
        !employee_id ||
        !status ||
        !(VALID_HANDOVER_STATUSES as readonly string[]).includes(status)
      ) {
        return res.status(400).json({
          error: 'Valid employee_id and status (assigned, ready_for_handover, handed_over) are required',
        });
      }

      const { data: giftRow } = await client
        .from('gifts')
        .select('id')
        .eq('employee_id', employee_id)
        .maybeSingle();

      const now = new Date().toISOString();
      const upsertPayload: Record<string, unknown> = {
        employee_id,
        gift_id: giftRow?.id || null,
        status,
        handed_over_at: status === 'handed_over' ? now : null,
        handed_over_by: status === 'handed_over' ? userId : null,
        updated_at: now,
      };
      if (notes !== undefined) {
        upsertPayload.notes = sanitizeText(notes);
      }

      const { data, error } = await client
        .from('gift_handovers')
        .upsert(upsertPayload, { onConflict: 'employee_id' })
        .select('*')
        .single();

      if (error) {
        if (isMissingRelationError(error)) {
          return res.status(500).json({
            error:
              'Database migration 002_update_schema.sql has not been applied yet. Run it in Supabase SQL Editor.',
          });
        }
        return res.status(500).json({ error: error.message });
      }

      return res.status(200).json({ gift_handover: data });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
