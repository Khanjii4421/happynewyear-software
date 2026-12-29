import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getErrorMessage, requireAdmin } from '../_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;
    const { client } = admin;

    if (req.method === 'DELETE') {
      const [delLogsRes, resetTokensRes] = await Promise.all([
        client.from('scan_logs').delete().not('id', 'is', null),
        client
          .from('qr_tokens')
          .update({
            scan_count: 0,
            first_scanned_at: null,
            last_scanned_at: null,
          })
          .not('id', 'is', null),
      ]);

      const resetErr = delLogsRes.error || resetTokensRes.error;
      if (resetErr) {
        return res.status(500).json({ error: resetErr.message });
      }

      return res.status(200).json({ ok: true });
    }

    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const [empRes, logsRes] = await Promise.all([
      client.from('employees').select('id, full_name, designation'),
      client
        .from('scan_logs')
        .select('id, employee_id, scanned_at, user_agent')
        .order('scanned_at', { ascending: false })
        .limit(50),
    ]);

    const firstError = empRes.error || logsRes.error;
    if (firstError) {
      return res.status(500).json({ error: firstError.message });
    }

    const empMap = new Map((empRes.data || []).map((e) => [e.id, e]));
    const scanLogs = (logsRes.data || []).map((l) => ({
      id: l.id,
      employee_id: l.employee_id,
      employee_name: empMap.get(l.employee_id)?.full_name || 'Unknown',
      designation: empMap.get(l.employee_id)?.designation || '',
      scanned_at: l.scanned_at,
      user_agent: l.user_agent || '',
    }));

    return res.status(200).json({ scanLogs });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
