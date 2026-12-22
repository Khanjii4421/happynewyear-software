import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  formatDisplayName,
  getClientOrRespond,
  getErrorMessage,
  isMissingRelationError,
  parseBody,
  sanitizeText,
} from '../_lib/supabaseAdmin.js';

/**
 * Atomic employee New Year message submission endpoint.
 * SECURITY:
 *  - Employee name is ALWAYS fetched server-side from verified QR token (ignores any client name).
 *  - Strictly 1 message per employee enforced by UNIQUE constraint on public_messages.employee_id.
 *  - NEVER queries or returns gift information.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const client = getClientOrRespond(res);
    if (!client) return;

    const { token, message } = parseBody<{
      token?: string;
      message?: string;
    }>(req);

    if (typeof token !== 'string' || token.trim().length < 10) {
      return res.status(400).json({ error: 'Missing or invalid QR token' });
    }
    if (typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'Please write your New Year message' });
    }

    const cleanMessage = sanitizeText(message);
    if (!cleanMessage) {
      return res.status(400).json({ error: 'Please write a valid New Year message' });
    }
    if (cleanMessage.length > 300) {
      return res.status(400).json({ error: 'Message must be 300 characters or fewer' });
    }

    const { data: qrRow, error: qrError } = await client
      .from('qr_tokens')
      .select('id, employee_id, is_active')
      .eq('token', token.trim())
      .eq('is_active', true)
      .maybeSingle();

    if (qrError) {
      return res.status(500).json({ error: qrError.message });
    }
    if (!qrRow) {
      return res.status(404).json({ error: 'Invalid or inactive QR code' });
    }

    const [empRes, existingMsgRes] = await Promise.all([
      client
        .from('employees')
        .select('id, full_name, designation')
        .eq('id', qrRow.employee_id)
        .maybeSingle(),
      client
        .from('public_messages')
        .select('id')
        .eq('employee_id', qrRow.employee_id)
        .maybeSingle(),
    ]);

    if (empRes.error) {
      return res.status(500).json({ error: empRes.error.message });
    }
    if (!empRes.data) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    if (existingMsgRes.data) {
      return res.status(409).json({
        error: 'You have already submitted your New Year message.',
      });
    }

    const now = new Date().toISOString();

    const { data: created, error: insertError } = await client
      .from('public_messages')
      .insert({
        employee_id: empRes.data.id,
        employee_name: formatDisplayName(empRes.data.full_name),
        designation: empRes.data.designation,
        message: cleanMessage,
        status: 'approved',
        created_at: now,
      })
      .select('message, status, created_at')
      .single();

    if (insertError) {
      if (insertError.code === '23505') {
        return res.status(409).json({
          error: 'You have already submitted your New Year message.',
        });
      }
      if (insertError.code === '23502' || isMissingRelationError(insertError)) {
        return res.status(500).json({
          error:
            'Database migration 002_update_schema.sql has not been applied yet. Run it in Supabase SQL Editor.',
        });
      }
      return res.status(500).json({ error: 'Failed to save your message. Please try again.' });
    }

    return res.status(201).json({
      submission: created,
    });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
