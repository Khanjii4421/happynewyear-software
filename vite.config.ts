import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import path from 'node:path';

interface ApiRouteMatch {
  modulePath: string;
  params: Record<string, string>;
}

const STATIC_API_ROUTES: Record<string, string> = {
  '/api/admin/stats': '/api/admin/stats.ts',
  '/api/admin/employees': '/api/admin/employees.ts',
  '/api/admin/gifts': '/api/admin/gifts.ts',
  '/api/admin/messages': '/api/admin/messages.ts',
  '/api/admin/qr': '/api/admin/qr.ts',
  '/api/admin/settings': '/api/admin/settings.ts',
  '/api/admin/tracking': '/api/admin/tracking.ts',
  '/api/portal/message': '/api/portal/message.ts',
  '/api/portal/claim': '/api/portal/claim.ts',
  '/api/portal/reveal': '/api/portal/reveal.ts',
};

function matchApiRoute(pathname: string): ApiRouteMatch | null {
  const cleanPath = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const staticMatch = STATIC_API_ROUTES[cleanPath];
  if (staticMatch) {
    return { modulePath: staticMatch, params: {} };
  }
  const portalPrefix = '/api/portal/';
  if (cleanPath.startsWith(portalPrefix)) {
    const token = cleanPath.slice(portalPrefix.length);
    if (token && !token.includes('/')) {
      return {
        modulePath: '/api/portal/[token].ts',
        params: { token: decodeURIComponent(token) },
      };
    }
  }
  return null;
}

function readRawBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer | string) => {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function sendJson(res: ServerResponse, statusCode: number, data: unknown) {
  if (res.writableEnded) return;
  res.statusCode = statusCode;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(data));
}

function localApiPlugin(): Plugin {
  return {
    name: 'local-vercel-api',
    configureServer(server: ViteDevServer) {
      const env = loadEnv(server.config.mode, process.cwd(), '');
      for (const [key, value] of Object.entries(env)) {
        if (!(key in process.env)) {
          process.env[key] = value;
        }
      }

      server.middlewares.use(async (req, res, next) => {
        const rawUrl = req.url || '';
        if (!rawUrl.startsWith('/api/')) {
          return next();
        }

        const parsedUrl = new URL(rawUrl, 'http://localhost');
        const match = matchApiRoute(parsedUrl.pathname);
        if (!match) {
          return sendJson(res, 404, { error: `API route not found: ${parsedUrl.pathname}` });
        }

        try {
          const query: Record<string, string | string[]> = { ...match.params };
          parsedUrl.searchParams.forEach((value, key) => {
            const existing = query[key];
            if (existing === undefined) {
              query[key] = value;
            } else if (Array.isArray(existing)) {
              existing.push(value);
            } else {
              query[key] = [existing, value];
            }
          });

          let body: unknown = undefined;
          const method = (req.method || 'GET').toUpperCase();
          if (method !== 'GET' && method !== 'HEAD') {
            const raw = await readRawBody(req);
            if (raw.trim()) {
              const contentType = req.headers['content-type'] || '';
              if (contentType.includes('application/json')) {
                try {
                  body = JSON.parse(raw);
                } catch {
                  return sendJson(res, 400, { error: 'Invalid JSON request body' });
                }
              } else {
                try {
                  body = JSON.parse(raw);
                } catch {
                  body = raw;
                }
              }
            }
          }

          const modPath = path.resolve(process.cwd(), match.modulePath.slice(1));
          const mod = (await server.ssrLoadModule(modPath)) as {
            default?: (request: unknown, response: unknown) => Promise<unknown> | unknown;
          };

          if (typeof mod.default !== 'function') {
            return sendJson(res, 500, { error: `API handler missing default export: ${match.modulePath}` });
          }

          const mockReq = Object.assign(req, { query, body });
          const mockRes = Object.assign(res, {
            status(code: number) {
              res.statusCode = code;
              return mockRes;
            },
            json(payload: unknown) {
              sendJson(res, res.statusCode || 200, payload);
              return mockRes;
            },
            send(payload: unknown) {
              if (res.writableEnded) return mockRes;
              if (typeof payload === 'object' && payload !== null) {
                sendJson(res, res.statusCode || 200, payload);
              } else {
                res.end(payload === undefined ? '' : String(payload));
              }
              return mockRes;
            },
          });

          await mod.default(mockReq, mockRes);
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Internal server error';
          console.error(`[local-api] ${rawUrl}:`, err);
          sendJson(res, 500, { error: message });
        }
      });
    },
  };
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [localApiPlugin(), react(), tailwindcss()],
});
