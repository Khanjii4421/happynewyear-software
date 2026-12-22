import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Legacy digital gift reveal endpoint intentionally disabled.
 * Physical gifts are handed over privately by administrators.
 */
export default async function handler(_req: VercelRequest, res: VercelResponse) {
  return res.status(410).json({
    error: 'Digital gift reveal is disabled.',
  });
}
