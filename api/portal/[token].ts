import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';
import {
  buildPickupCode,
  buildPublicSettings,
  formatDisplayName,
  getClientOrRespond,
  getErrorMessage,
} from '../_lib/supabaseAdmin.js';

/**
 * Public Employee QR verification endpoint.
 * SECURITY: Strictly NEVER queries or returns assigned gifts or gift_handovers data.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const client = getClientOrRespond(res);
    if (!client) return;

    const rawToken = Array.isArray(req.query.token) ? req.query.token[0] : req.query.token;
    const token = typeof rawToken === 'string' ? rawToken.trim() : '';
    if (!token || token.length < 10) {
      return res.status(400).json({ error: 'Invalid QR token' });
    }

    const { data: qrRow, error: qrError } = await client
      .from('qr_tokens')
      .select('id, employee_id, token, is_active, first_scanned_at, scan_count')
      .eq('token', token)
      .eq('is_active', true)
      .maybeSingle();

    if (qrError) {
      return res.status(500).json({ error: qrError.message });
    }
    if (!qrRow) {
      return res.status(404).json({ error: 'QR code not found or inactive' });
    }

    const [empRes, allEmpOrderRes, msgRes, settingsRes] = await Promise.all([
      client
        .from('employees')
        .select('id, full_name, designation, personalized_greeting')
        .eq('id', qrRow.employee_id)
        .maybeSingle(),
      client
        .from('employees')
        .select('id')
        .order('created_at', { ascending: true })
        .order('id', { ascending: true }),
      client
        .from('public_messages')
        .select('message, status, created_at')
        .eq('employee_id', qrRow.employee_id)
        .maybeSingle(),
      client.from('company_settings').select('*').eq('id', 1).maybeSingle(),
    ]);

    if (empRes.error) {
      return res.status(500).json({ error: empRes.error.message });
    }
    if (!empRes.data) {
      return res.status(404).json({ error: 'Employee record not found' });
    }

    const orderIdx = (allEmpOrderRes.data || []).findIndex((r) => r.id === empRes.data!.id);
    const pickupCode = buildPickupCode(empRes.data.full_name, orderIdx >= 0 ? orderIdx + 1 : 1);

    // Record scan event without duplicating employee or message
    const now = new Date().toISOString();
    const userAgentHeader = req.headers['user-agent'];
    const userAgent = (typeof userAgentHeader === 'string' ? userAgentHeader : '').slice(0, 250);
    const forwardedHeader = req.headers['x-forwarded-for'];
    const forwarded =
      typeof forwardedHeader === 'string'
        ? forwardedHeader
        : Array.isArray(forwardedHeader)
        ? forwardedHeader[0] || ''
        : '';
    const ipHash = forwarded
      ? crypto.createHash('sha256').update(forwarded.split(',')[0].trim()).digest('hex').slice(0, 16)
      : '';

    const [updateQrRes, logRes] = await Promise.all([
      client
        .from('qr_tokens')
        .update({
          first_scanned_at: qrRow.first_scanned_at || now,
          last_scanned_at: now,
          scan_count: (qrRow.scan_count || 0) + 1,
        })
        .eq('id', qrRow.id),
      client.from('scan_logs').insert({
        qr_token_id: qrRow.id,
        employee_id: qrRow.employee_id,
        scanned_at: now,
        user_agent: userAgent,
        ip_hash: ipHash,
      }),
    ]);

    if (updateQrRes.error) {
      console.error('Failed to update scan metadata:', updateQrRes.error.message);
    }
    if (logRes.error) {
      console.error('Failed to insert scan log:', logRes.error.message);
    }

    return res.status(200).json({
      employee: {
        full_name: formatDisplayName(empRes.data.full_name),
        designation: empRes.data.designation,
        personalized_greeting: empRes.data.personalized_greeting || '',
        pickup_code: pickupCode,
      },
      qr_token: {
        token: qrRow.token,
      },
      submission: msgRes.data
        ? {
            message: msgRes.data.message,
            status: msgRes.data.status,
            created_at: msgRes.data.created_at,
          }
        : null,
      settings: buildPublicSettings(settingsRes.data as Record<string, unknown> | null),
    });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
