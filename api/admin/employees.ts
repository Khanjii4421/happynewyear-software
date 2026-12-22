import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  generateSecureToken,
  getErrorMessage,
  parseBody,
  requireAdmin,
  sanitizeText,
  sanitizeUrl,
} from '../_lib/supabaseAdmin.js';

interface EmployeeBody {
  id?: string;
  full_name?: string;
  designation?: string;
  personalized_greeting?: string;
  gift_name?: string;
  gift_description?: string;
  gift_image_url?: string;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const { client } = admin;

    if (req.method === 'GET') {
      const [empRes, giftRes, qrRes, claimRes] = await Promise.all([
        client.from('employees').select('*').order('created_at', { ascending: false }),
        client.from('gifts').select('*'),
        client.from('qr_tokens').select('*'),
        client.from('gift_claims').select('*'),
      ]);

      const firstError = empRes.error || giftRes.error || qrRes.error || claimRes.error;
      if (firstError) {
        return res.status(500).json({ error: firstError.message });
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
      } = parseBody<EmployeeBody>(req);

      const cleanName = sanitizeText(full_name || '');
      const cleanDesig = sanitizeText(designation || '');
      const cleanGiftName = sanitizeText(gift_name || '');

      if (!cleanName || !cleanDesig || !cleanGiftName) {
        return res
          .status(400)
          .json({ error: 'Full name, designation, and gift name are required' });
      }

      const rawImgUrl = (gift_image_url || '').trim();
      const safeImgUrl = sanitizeUrl(rawImgUrl);
      if (rawImgUrl && !safeImgUrl) {
        return res
          .status(400)
          .json({ error: 'Gift image URL must be a valid http:// or https:// URL' });
      }

      const { data: emp, error: empErr } = await client
        .from('employees')
        .insert({
          full_name: cleanName,
          designation: cleanDesig,
          personalized_greeting: sanitizeText(personalized_greeting || ''),
        })
        .select('*')
        .single();

      if (empErr || !emp) {
        return res.status(500).json({ error: empErr?.message || 'Failed to create employee' });
      }

      const token = generateSecureToken();

      const [giftRes, qrRes] = await Promise.all([
        client
          .from('gifts')
          .insert({
            employee_id: emp.id,
            gift_name: cleanGiftName,
            gift_description: sanitizeText(gift_description || ''),
            gift_image_url: safeImgUrl,
          })
          .select('*')
          .single(),
        client
          .from('qr_tokens')
          .insert({
            employee_id: emp.id,
            token,
            is_active: true,
          })
          .select('*')
          .single(),
      ]);

      if (giftRes.error || qrRes.error) {
        await client.from('employees').delete().eq('id', emp.id);
        return res.status(500).json({
          error:
            giftRes.error?.message ||
            qrRes.error?.message ||
            'Failed to assign gift or generate QR code',
        });
      }

      return res.status(201).json({
        employee: {
          ...emp,
          gift: giftRes.data,
          qr_token: qrRes.data,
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
      } = parseBody<EmployeeBody>(req);

      if (!id) {
        return res.status(400).json({ error: 'Employee ID is required' });
      }

      const cleanName = sanitizeText(full_name || '');
      const cleanDesig = sanitizeText(designation || '');
      if (!cleanName || !cleanDesig) {
        return res.status(400).json({ error: 'Full name and designation are required' });
      }

      const rawImgUrl = (gift_image_url || '').trim();
      const safeImgUrl = sanitizeUrl(rawImgUrl);
      if (rawImgUrl && !safeImgUrl) {
        return res
          .status(400)
          .json({ error: 'Gift image URL must be a valid http:// or https:// URL' });
      }

      const { data: existingClaim, error: claimCheckErr } = await client
        .from('gift_claims')
        .select('id')
        .eq('employee_id', id)
        .maybeSingle();

      if (claimCheckErr) {
        return res.status(500).json({ error: claimCheckErr.message });
      }

      const { error: empErr } = await client
        .from('employees')
        .update({
          full_name: cleanName,
          designation: cleanDesig,
          personalized_greeting: sanitizeText(personalized_greeting || ''),
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (empErr) {
        return res.status(500).json({ error: empErr.message });
      }

      // Only allow changing gift details before the employee claims it
      if (!existingClaim && gift_name?.trim()) {
        const { error: giftErr } = await client.from('gifts').upsert(
          {
            employee_id: id,
            gift_name: sanitizeText(gift_name),
            gift_description: sanitizeText(gift_description || ''),
            gift_image_url: safeImgUrl,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'employee_id' }
        );
        if (giftErr) {
          return res.status(500).json({ error: giftErr.message });
        }
      }

      return res.status(200).json({ ok: true });
    }

    if (req.method === 'DELETE') {
      const body = parseBody<EmployeeBody>(req);
      const queryId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
      const id = typeof queryId === 'string' && queryId ? queryId : body.id;
      if (!id) {
        return res.status(400).json({ error: 'Employee ID is required' });
      }

      const { error } = await client.from('employees').delete().eq('id', id);
      if (error) {
        return res.status(500).json({ error: error.message });
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'Method not allowed' });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
