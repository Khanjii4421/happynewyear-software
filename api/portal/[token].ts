import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';
import { getClientOrRespond, getErrorMessage } from '../_lib/supabaseAdmin.js';

const DEFAULT_SETTINGS = {
  id: 1,
  company_name: '',
  logo_url: '',
  new_year_title: 'HAPPY NEW YEAR 2027',
  welcome_heading: 'A New Year. A New Beginning.',
  welcome_description: 'A Special Surprise Awaits You!',
  default_greeting: 'Wishing you happiness, growth, and unforgettable moments in 2027.',
  gift_section_heading: 'Your Personalized Gift',
  claim_form_heading: 'Claim Your Gift',
  claim_button_text: 'CLAIM MY GIFT',
  success_screen_message:
    'Thank you for being part of our team. Wishing you happiness, success, and unforgettable moments in 2027.',
  footer_text: 'New Year Celebration 2027',
  message_wall_heading: 'New Year Wishes & Reflections',
  enable_animations: true,
  enable_music: false,
  music_url: '',
  theme_primary: '#111820',
  theme_background: '#F7F5F0',
  theme_accent: '#C6A66B',
  theme_surface: '#E9E2D5',
  theme_sage: '#A6B1A0',
  font_heading: 'Cormorant Garamond',
  font_body: 'Plus Jakarta Sans',
  updated_at: new Date().toISOString(),
};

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
      .select('id, employee_id, token, is_active, first_scanned_at, scan_count, gift_revealed_at')
      .eq('token', token)
      .eq('is_active', true)
      .maybeSingle();

    if (qrError) {
      return res.status(500).json({ error: qrError.message });
    }
    if (!qrRow) {
      return res.status(404).json({ error: 'QR code not found or inactive' });
    }

    const [empRes, giftRes, claimRes, settingsRes] = await Promise.all([
      client
        .from('employees')
        .select('id, full_name, designation, personalized_greeting')
        .eq('id', qrRow.employee_id)
        .maybeSingle(),
      client
        .from('gifts')
        .select('id, gift_name, gift_description, gift_image_url')
        .eq('employee_id', qrRow.employee_id)
        .maybeSingle(),
      client
        .from('gift_claims')
        .select('claimed_at, claimed_name, message')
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

    // Record scan event without duplicating employee or claim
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
      settings: settingsRes.data || DEFAULT_SETTINGS,
    });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
