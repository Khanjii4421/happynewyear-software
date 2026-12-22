import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  buildPickupCode,
  formatDisplayName,
  generateSecureToken,
  getErrorMessage,
  isMissingRelationError,
  parseBody,
  requireAdmin,
  resolveGiftImageUrl,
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
  gift_price?: string;
  gift_image_url?: string;
  employees?: EmployeeBody[];
}

async function createSingleEmployee(client: SupabaseClient, input: EmployeeBody) {
  const cleanName = formatDisplayName(input.full_name || '');
  const cleanDesig = sanitizeText(input.designation || '');
  const cleanGiftName = sanitizeText(input.gift_name || '');

  if (!cleanName || !cleanDesig || !cleanGiftName) {
    return {
      ok: false as const,
      error: 'Full name, designation, and assigned gift name are required',
    };
  }

  const rawImgUrl = (input.gift_image_url || '').trim();
  const safeImgUrl = sanitizeUrl(rawImgUrl);
  if (rawImgUrl && !safeImgUrl) {
    return {
      ok: false as const,
      error: 'Gift image must be a valid http://, https://, or private asset path',
    };
  }

  const { data: emp, error: empErr } = await client
    .from('employees')
    .insert({
      full_name: cleanName,
      designation: cleanDesig,
      personalized_greeting: sanitizeText(input.personalized_greeting || ''),
    })
    .select('*')
    .single();

  if (empErr || !emp) {
    return { ok: false as const, error: empErr?.message || 'Failed to create employee' };
  }

  const token = generateSecureToken();
  const giftPayload: Record<string, unknown> = {
    employee_id: emp.id,
    gift_name: cleanGiftName,
    gift_description: sanitizeText(input.gift_description || ''),
    gift_image_url: safeImgUrl,
  };
  if (input.gift_price !== undefined) {
    giftPayload.gift_price = sanitizeText(input.gift_price || '');
  }

  let giftRes = await client.from('gifts').insert(giftPayload).select('*').single();
  if (giftRes.error && isMissingRelationError(giftRes.error) && 'gift_price' in giftPayload) {
    delete giftPayload.gift_price;
    giftRes = await client.from('gifts').insert(giftPayload).select('*').single();
  }

  const qrRes = await client
    .from('qr_tokens')
    .insert({
      employee_id: emp.id,
      token,
      is_active: true,
    })
    .select('*')
    .single();

  if (giftRes.error || qrRes.error) {
    await client.from('employees').delete().eq('id', emp.id);
    return {
      ok: false as const,
      error:
        giftRes.error?.message ||
        qrRes.error?.message ||
        'Failed to assign gift or generate QR code',
    };
  }

  let handoverData = null;
  const handoverRes = await client
    .from('gift_handovers')
    .upsert(
      {
        employee_id: emp.id,
        gift_id: giftRes.data.id,
        status: 'assigned',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'employee_id' }
    )
    .select('*')
    .single();
  if (!handoverRes.error) {
    handoverData = handoverRes.data;
  }

  return {
    ok: true as const,
    employee: {
      ...emp,
      gift: {
        ...giftRes.data,
        signed_image_url: await resolveGiftImageUrl(client, giftRes.data.gift_image_url),
      },
      qr_token: qrRes.data,
      message: null,
      gift_handover: handoverData,
    },
  };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const { client } = admin;

    if (req.method === 'GET') {
      const [empRes, giftRes, qrRes, msgRes, handoverRes] = await Promise.all([
        client.from('employees').select('*').order('created_at', { ascending: false }),
        client.from('gifts').select('*'),
        client.from('qr_tokens').select('*'),
        client.from('public_messages').select('*'),
        client.from('gift_handovers').select('*'),
      ]);

      const coreError = empRes.error || giftRes.error || qrRes.error || msgRes.error;
      if (coreError) {
        return res.status(500).json({ error: coreError.message });
      }

      const handovers =
        handoverRes.error && isMissingRelationError(handoverRes.error)
          ? []
          : handoverRes.data || [];

      if (handoverRes.error && !isMissingRelationError(handoverRes.error)) {
        return res.status(500).json({ error: handoverRes.error.message });
      }

      const giftsRaw = giftRes.data || [];
      const giftsWithSigned = await Promise.all(
        giftsRaw.map(async (g) => ({
          ...g,
          gift_price: typeof g.gift_price === 'string' ? g.gift_price : '',
          signed_image_url: await resolveGiftImageUrl(client, g.gift_image_url),
        }))
      );

      const giftsByEmp = new Map(giftsWithSigned.map((g) => [g.employee_id, g]));
      const qrByEmp = new Map((qrRes.data || []).map((q) => [q.employee_id, q]));
      const msgByEmp = new Map((msgRes.data || []).map((m) => [m.employee_id, m]));
      const handoverByEmp = new Map(handovers.map((h) => [h.employee_id, h]));

      const empRows = empRes.data || [];
      const orderByAsc = [...empRows].sort(
        (a, b) =>
          new Date(a.created_at).getTime() - new Date(b.created_at).getTime() ||
          a.id.localeCompare(b.id)
      );
      const seqMap = new Map(orderByAsc.map((row, idx) => [row.id, idx + 1]));

      const combined = empRows.map((emp) => ({
        ...emp,
        pickup_code: buildPickupCode(emp.full_name, seqMap.get(emp.id) || 1),
        gift: giftsByEmp.get(emp.id) || null,
        qr_token: qrByEmp.get(emp.id) || null,
        message: msgByEmp.get(emp.id) || null,
        gift_handover: handoverByEmp.get(emp.id) || null,
      }));

      return res.status(200).json({
        employees: combined,
        migrationMissing: Boolean(handoverRes.error && isMissingRelationError(handoverRes.error)),
      });
    }

    if (req.method === 'POST') {
      const body = parseBody<EmployeeBody>(req);

      // Bulk employee import mode: { employees: [...] }
      if (Array.isArray(body.employees)) {
        const list = body.employees;
        if (list.length === 0) {
          return res.status(400).json({ error: 'Provide at least one employee row to import' });
        }
        if (list.length > 500) {
          return res.status(400).json({ error: 'Maximum 500 employees per bulk import batch' });
        }

        const created: unknown[] = [];
        const failed: { row: number; name: string; error: string }[] = [];
        const chunkSize = 8;

        for (let i = 0; i < list.length; i += chunkSize) {
          const chunk = list.slice(i, i + chunkSize);
          const results = await Promise.all(
            chunk.map(async (item, offset) => {
              const rowNum = i + offset + 1;
              const result = await createSingleEmployee(client, item);
              return { rowNum, name: item.full_name || `Row ${rowNum}`, result };
            })
          );
          for (const r of results) {
            if (r.result.ok) {
              created.push(r.result.employee);
            } else {
              failed.push({ row: r.rowNum, name: r.name, error: r.result.error });
            }
          }
        }

        return res.status(created.length > 0 ? 201 : 400).json({
          importedCount: created.length,
          failedCount: failed.length,
          created,
          failed,
        });
      }

      // Single employee creation
      const result = await createSingleEmployee(client, body);
      if (!result.ok) {
        return res.status(400).json({ error: result.error });
      }
      return res.status(201).json({ employee: result.employee });
    }

    if (req.method === 'PUT') {
      const {
        id,
        full_name,
        designation,
        personalized_greeting,
        gift_name,
        gift_description,
        gift_price,
        gift_image_url,
      } = parseBody<EmployeeBody>(req);

      if (!id) {
        return res.status(400).json({ error: 'Employee ID is required' });
      }

      const cleanName = formatDisplayName(full_name || '');
      const cleanDesig = sanitizeText(designation || '');
      if (!cleanName || !cleanDesig) {
        return res.status(400).json({ error: 'Full name and designation are required' });
      }

      const rawImgUrl = (gift_image_url || '').trim();
      const safeImgUrl = sanitizeUrl(rawImgUrl);
      if (rawImgUrl && !safeImgUrl) {
        return res
          .status(400)
          .json({ error: 'Gift image must be a valid http://, https://, or private asset path' });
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

      await client
        .from('public_messages')
        .update({
          employee_name: cleanName,
          designation: cleanDesig,
        })
        .eq('employee_id', id);

      if (gift_name?.trim()) {
        const giftPayload: Record<string, unknown> = {
          employee_id: id,
          gift_name: sanitizeText(gift_name),
          gift_description: sanitizeText(gift_description || ''),
          gift_image_url: safeImgUrl,
          updated_at: new Date().toISOString(),
        };
        if (gift_price !== undefined) {
          giftPayload.gift_price = sanitizeText(gift_price || '');
        }
        let giftErr = (
          await client.from('gifts').upsert(giftPayload, { onConflict: 'employee_id' })
        ).error;
        if (giftErr && isMissingRelationError(giftErr) && 'gift_price' in giftPayload) {
          delete giftPayload.gift_price;
          giftErr = (
            await client.from('gifts').upsert(giftPayload, { onConflict: 'employee_id' })
          ).error;
        }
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
