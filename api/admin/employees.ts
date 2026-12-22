import type { VercelRequest, VercelResponse } from '@vercel/node';
import { generateSecureToken, requireAdmin, sanitizeText, supabaseAdmin } from '../_lib/supabaseAdmin';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const admin = await requireAdmin(req);
  if (!admin) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  if (req.method === 'GET') {
    const [empRes, giftRes, qrRes, claimRes] = await Promise.all([
      supabaseAdmin.from('employees').select('*').order('created_at', { ascending: false }),
      supabaseAdmin.from('gifts').select('*'),
      supabaseAdmin.from('qr_tokens').select('*'),
      supabaseAdmin.from('gift_claims').select('*'),
    ]);

    if (empRes.error) {
      return res.status(500).json({ error: empRes.error.message });
    }

    const giftsByEmp = new Map((giftRes.data || []).map((g) => [g.employee_id, g]));
    const qrByEmp = new Map((qrRes.data || []).map((q) => [q.employee_id, q]));
    const claimByEmp = new Map((claimRes.data || []).map((c) => [c.employee_id, c]));

    const combined = (empRes.data || []).map((emp) => ({
      ...emp,
      gift: giftsByEmp.get(emp.id) || null,
      qr_token: qrByEmp.get(emp.id) || null,
      gift_claim: claimByEmp.get(emp.id) || null,
    }));

    return res.status(200).json({ employees: combined });
  }

  if (req.method === 'POST') {
    const {
      full_name,
      designation,
      personalized_greeting,
      gift_name,
      gift_description,
      gift_image_url,
    } = req.body || {};

    if (!full_name?.trim() || !designation?.trim() || !gift_name?.trim()) {
      return res.status(400).json({ error: 'Full name, designation, and gift name are required' });
    }

    const { data: emp, error: empErr } = await supabaseAdmin
      .from('employees')
      .insert({
        full_name: sanitizeText(full_name),
        designation: sanitizeText(designation),
        personalized_greeting: sanitizeText(personalized_greeting || ''),
      })
      .select('*')
      .single();

    if (empErr || !emp) {
      return res.status(500).json({ error: empErr?.message || 'Failed to create employee' });
    }

    const token = generateSecureToken();

    const [giftRes, qrRes] = await Promise.all([
      supabaseAdmin
        .from('gifts')
        .insert({
          employee_id: emp.id,
          gift_name: sanitizeText(gift_name),
          gift_description: sanitizeText(gift_description || ''),
          gift_image_url: (gift_image_url || '').trim(),
        })
        .select('*')
        .single(),
      supabaseAdmin
        .from('qr_tokens')
        .insert({
          employee_id: emp.id,
          token,
          is_active: true,
        })
        .select('*')
        .single(),
    ]);

    return res.status(201).json({
      employee: {
        ...emp,
        gift: giftRes.data || null,
        qr_token: qrRes.data || null,
        gift_claim: null,
      },
    });
  }

  if (req.method === 'PUT') {
    const {
      id,
      full_name,
      designation,
      personalized_greeting,
      gift_name,
      gift_description,
      gift_image_url,
    } = req.body || {};

    if (!id) {
      return res.status(400).json({ error: 'Employee ID is required' });
    }

    const { data: existingClaim } = await supabaseAdmin
      .from('gift_claims')
      .select('id')
      .eq('employee_id', id)
      .maybeSingle();

    const { error: empErr } = await supabaseAdmin
      .from('employees')
      .update({
        full_name: sanitizeText(full_name || ''),
        designation: sanitizeText(designation || ''),
        personalized_greeting: sanitizeText(personalized_greeting || ''),
        updated_at: new Date().toISOString(),
      })
      .eq('id', id);

    if (empErr) {
      return res.status(500).json({ error: empErr.message });
    }

    // Only allow changing gift details before the employee claims it
    if (!existingClaim && gift_name?.trim()) {
      await supabaseAdmin
        .from('gifts')
        .upsert(
          {
            employee_id: id,
            gift_name: sanitizeText(gift_name),
            gift_description: sanitizeText(gift_description || ''),
            gift_image_url: (gift_image_url || '').trim(),
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'employee_id' }
        );
    }

    return res.status(200).json({ ok: true });
  }

  if (req.method === 'DELETE') {
    const id = typeof req.query.id === 'string' ? req.query.id : req.body?.id;
    if (!id) {
      return res.status(400).json({ error: 'Employee ID is required' });
    }

    const { error } = await supabaseAdmin.from('employees').delete().eq('id', id);
    if (error) {
      return res.status(500).json({ error: error.message });
    }
    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
