import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'crypto';
import { supabaseAdmin } from '../_lib/supabaseAdmin';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const token = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  if (!token || token.length < 10) {
    return res.status(400).json({ error: 'Invalid QR token' });
  }

  const { data: qrRow, error: qrError } = await supabaseAdmin
    .from('qr_tokens')
    .select('id, employee_id, token, is_active, first_scanned_at, scan_count, gift_revealed_at')
    .eq('token', token)
    .eq('is_active', true)
    .maybeSingle();

  if (qrError || !qrRow) {
    return res.status(404).json({ error: 'QR code not found or inactive' });
  }

  const [empRes, giftRes, claimRes, settingsRes] = await Promise.all([
    supabaseAdmin
      .from('employees')
      .select('id, full_name, designation, personalized_greeting')
      .eq('id', qrRow.employee_id)
      .single(),
    supabaseAdmin
      .from('gifts')
      .select('id, gift_name, gift_description, gift_image_url')
      .eq('employee_id', qrRow.employee_id)
      .maybeSingle(),
    supabaseAdmin
      .from('gift_claims')
      .select('claimed_at, claimed_name, message')
      .eq('employee_id', qrRow.employee_id)
      .maybeSingle(),
    supabaseAdmin
      .from('company_settings')
      .select('*')
      .eq('id', 1)
      .single(),
  ]);

  if (empRes.error || !empRes.data) {
    return res.status(404).json({ error: 'Employee record not found' });
  }

  // Record scan event without duplicating employee or claim
  const now = new Date().toISOString();
  const userAgent = (req.headers['user-agent'] || '').slice(0, 250);
  const forwarded = (req.headers['x-forwarded-for'] as string) || '';
  const ipHash = forwarded
    ? crypto.createHash('sha256').update(forwarded.split(',')[0].trim()).digest('hex').slice(0, 16)
    : '';

  await Promise.all([
    supabaseAdmin
      .from('qr_tokens')
      .update({
        first_scanned_at: qrRow.first_scanned_at || now,
        last_scanned_at: now,
        scan_count: (qrRow.scan_count || 0) + 1,
      })
      .eq('id', qrRow.id),
    supabaseAdmin.from('scan_logs').insert({
      qr_token_id: qrRow.id,
      employee_id: qrRow.employee_id,
      scanned_at: now,
      user_agent: userAgent,
      ip_hash: ipHash,
    }),
  ]);

  return res.status(200).json({
    employee: empRes.data,
    gift: giftRes.data || {
      id: '',
      gift_name: 'Special New Year Gift',
      gift_description: '',
      gift_image_url: '',
    },
    qr_token: {
      token: qrRow.token,
      gift_revealed_at: qrRow.gift_revealed_at,
    },
    claim: claimRes.data || null,
    settings: settingsRes.data,
  });
}
