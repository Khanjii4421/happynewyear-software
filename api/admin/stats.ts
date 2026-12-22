import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  getErrorMessage,
  isMissingRelationError,
  requireAdmin,
} from '../_lib/supabaseAdmin.js';

function dayKey(iso: string): string {
  return new Date(iso).toISOString().slice(0, 10);
}

function dayLabel(key: string): string {
  const dt = new Date(`${key}T00:00:00Z`);
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  try {
    const admin = await requireAdmin(req, res);
    if (!admin) return;

    if (req.method !== 'GET') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const { client } = admin;
    const [empRes, qrRes, msgRes, logsRes, handoverRes] = await Promise.all([
      client.from('employees').select('id, full_name, designation'),
      client.from('qr_tokens').select('employee_id, first_scanned_at'),
      client
        .from('public_messages')
        .select('id, employee_id, employee_name, status, created_at')
        .order('created_at', { ascending: false }),
      client
        .from('scan_logs')
        .select('employee_id, scanned_at')
        .order('scanned_at', { ascending: false })
        .limit(50),
      client
        .from('gift_handovers')
        .select('employee_id, status, handed_over_at, updated_at'),
    ]);

    const coreError = empRes.error || qrRes.error || msgRes.error || logsRes.error;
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

    const employees = empRes.data || [];
    const qrTokens = qrRes.data || [];
    const messages = msgRes.data || [];
    const logs = logsRes.data || [];

    const totalEmployees = employees.length;
    const totalQrCodes = qrTokens.length;
    const totalScanned = qrTokens.filter((q) => q.first_scanned_at !== null).length;
    const notScanned = Math.max(0, totalEmployees - totalScanned);
    const messagesSubmitted = messages.length;
    const pendingApproval = messages.filter((m) => m.status === 'pending').length;
    const approvedMessages = messages.filter((m) => m.status === 'approved').length;
    const giftsHandedOver = handovers.filter((h) => h.status === 'handed_over').length;

    const empMap = new Map(employees.map((e) => [e.id, e]));

    // Build 7-day cumulative live activity chart series from real database timestamps
    const today = new Date();
    const keys: string[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() - i));
      keys.push(d.toISOString().slice(0, 10));
    }

    const chartSeries = keys.map((k) => {
      const scanned = qrTokens.filter((q) => q.first_scanned_at && dayKey(q.first_scanned_at) <= k).length;
      const msgs = messages.filter((m) => dayKey(m.created_at) <= k).length;
      const handed = handovers.filter(
        (h) => h.status === 'handed_over' && h.handed_over_at && dayKey(h.handed_over_at) <= k
      ).length;
      return {
        label: dayLabel(k),
        scanned,
        messages: msgs,
        handedOver: handed,
      };
    });

    const recentActivity = [
      ...messages.slice(0, 10).map((m) => ({
        type: 'message' as const,
        employee_name: m.employee_name,
        timestamp: m.created_at,
        label: 'Submitted a New Year message',
      })),
      ...handovers
        .filter((h) => h.status === 'handed_over' && h.handed_over_at)
        .map((h) => ({
          type: 'handover' as const,
          employee_name: empMap.get(h.employee_id)?.full_name || 'Employee',
          timestamp: h.handed_over_at as string,
          label: 'Gift handed over',
        })),
      ...logs.slice(0, 10).map((l) => ({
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
        totalQrCodes,
        totalScanned,
        notScanned,
        messagesSubmitted,
        pendingApproval,
        approvedMessages,
        giftsHandedOver,
      },
      chartSeries,
      recentActivity,
      migrationMissing: Boolean(handoverRes.error && isMissingRelationError(handoverRes.error)),
    });
  } catch (err) {
    return res.status(500).json({ error: getErrorMessage(err) });
  }
}
