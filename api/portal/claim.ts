import type { VercelRequest, VercelResponse } from '@vercel/node';
import { sanitizeText, supabaseAdmin } from '../_lib/supabaseAdmin';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { token, employeeName, message } = req.body || {};
  if (typeof token !== 'string' || !token.trim()) {
    return res.status(400).json({ error: 'Missing QR token' });
  }
  if (typeof employeeName !== 'string' || !employeeName.trim()) {
    return res.status(400).json({ error: 'Please enter your full name' });
  }
  if (typeof message !== 'string' || !message.trim()) {
    return res.status(400).json({ error: 'Please enter a New Year message' });
  }

  const cleanName = sanitizeText(employeeName);
  const cleanMessage = sanitizeText(message);

  if (cleanMessage.length > 500) {
    return res.status(400).json({ error: 'Message must be 500 characters or fewer' });
  }

  const { data: qrRow, error: qrError } = await supabaseAdmin
    .from('qr_tokens')
    .select('id, employee_id, is_active')
    .eq('token', token.trim())
    .eq('is_active', true)
    .maybeSingle();

  if (qrError || !qrRow) {
    return res.status(404).json({ error: 'Invalid or inactive QR code' });
  }

  const [empRes, giftRes, existingClaimRes] = await Promise.all([
    supabaseAdmin
      .from('employees')
      .select('id, full_name, designation')
      .eq('id', qrRow.employee_id)
      .single(),
    supabaseAdmin
      .from('gifts')
      .select('id')
      .eq('employee_id', qrRow.employee_id)
      .maybeSingle(),
    supabaseAdmin
      .from('gift_claims')
      .select('id, claimed_at')
      .eq('employee_id', qrRow.employee_id)
      .maybeSingle(),
  ]);

  if (empRes.error || !empRes.data) {
    return res.status(404).json({ error: 'Employee not found' });
  }

  if (existingClaimRes.data) {
    return res.status(409).json({ error: 'This gift has already been claimed' });
  }

  // Validate entered name against assigned employee
  if (cleanName.toLowerCase() !== empRes.data.full_name.trim().toLowerCase()) {
    return res.status(403).json({
      error: 'The entered name does not match the employee assigned to this QR code.',
    });
  }

  if (!giftRes.data?.id) {
    return res.status(400).json({ error: 'No gift is assigned to this employee yet' });
  }

  const now = new Date().toISOString();

  // Atomic insert (UNIQUE constraint on employee_id prevents race-condition duplicates)
  const { data: claimData, error: claimError } = await supabaseAdmin
    .from('gift_claims')
    .insert({
      employee_id: empRes.data.id,
      gift_id: giftRes.data.id,
      qr_token_id: qrRow.id,
      claimed_name: empRes.data.full_name,
      message: cleanMessage,
      claimed_at: now,
    })
    .select('id, claimed_at, claimed_name, message')
    .single();

  if (claimError) {
    if (claimError.code === '23505') {
      return res.status(409).json({ error: 'This gift has already been claimed' });
    }
    return res.status(500).json({ error: 'Failed to record gift claim' });
  }

  // Insert into public_messages as pending for admin moderation
  await supabaseAdmin.from('public_messages').insert({
    gift_claim_id: claimData.id,
    employee_id: empRes.data.id,
    employee_name: empRes.data.full_name,
    designation: empRes.data.designation,
    message: cleanMessage,
    status: 'pending',
    created_at: now,
  });

  return res.status(201).json({
    claim: claimData,
  });
}
