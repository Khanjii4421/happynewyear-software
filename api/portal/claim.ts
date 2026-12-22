import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Legacy digital gift claim endpoint intentionally disabled.
 * Employees must never see or claim assigned physical gifts online.
 */
export default async function handler(_req: VercelRequest, res: VercelResponse) {
  return res.status(410).json({
    error: 'Digital gift claiming is disabled. Please submit your New Year message via /api/portal/message.',
  });
}
