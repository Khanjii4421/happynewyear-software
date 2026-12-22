import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getErrorMessage, requireAdmin } from '../_lib/supabaseAdmin.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { client } = admin;
    const [empRes, qrRes, claimRes, msgRes, logsRes] = await Promise.all([
      client.from('employees').select('id, full_name, designation'),
      client.from('qr_tokens').select('employee_id, first_scanned_at, gift_revealed_at'),
      client
        .from('gift_claims')
        .select('employee_id, claimed_name, claimed_at')
        .order('claimed_at', { ascending: false }),
      client.from('public_messages').select('id, status'),
      client
        .from('scan_logs')
        .select('employee_id, scanned_at')
        .order('scanned_at', { ascending: false })
        .limit(10),
    ]);

    const firstError =
      empRes.error || qrRes.error || claimRes.error || msgRes.error || logsRes.error;
    if (firstError) {
      return res.status(500).json({ error: firstError.message });
    }

    const employees = empRes.data || [];
    const qrTokens = qrRes.data || [];
    const claims = claimRes.data || [];
    const messages = msgRes.data || [];

    const totalEmployees = employees.length;
    const totalQrGenerated = qrTokens.length;
    const totalScanned = qrTokens.filter((q) => q.first_scanned_at !== null).length;
    const notScanned = Math.max(0, totalEmployees - totalScanned);
    const giftsRevealed = qrTokens.filter((q) => q.gift_revealed_at !== null).length;
    const giftsClaimed = claims.length;
    const pendingClaims = Math.max(0, totalEmployees - giftsClaimed);
    const approvedMessages = messages.filter((m) => m.status === 'approved').length;

    const empMap = new Map(employees.map((e) => [e.id, e]));
    const recentActivity = [
      ...claims.slice(0, 10).map((c) => ({
        type: 'claim' as const,
        employee_name: c.claimed_name,
        timestamp: c.claimed_at,
        label: 'Claimed their gift',
      })),
      ...(logsRes.data || []).map((l) => ({
        type: 'scan' as const,
        employee_name: empMap.get(l.employee_id)?.full_name || 'Employee',
        timestamp: l.scanned_at,
        label: 'Scanned QR code',
      })),
    ]
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 12);

    return res.status(200).json({
      stats: {
        totalEmployees,
        totalQrGenerated,
        totalScanned,
        notScanned,
        giftsRevealed,
        giftsClaimed,
        pendingClaims,
        approvedMessages,
      },
      recentActivity,
    });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
