import express, { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { makeCtx, verifySandboxToken } from '../challenges/engine.js';
import { getTemplate } from '../challenges/registry.js';
import type { SandboxRequest } from '../challenges/types.js';

/**
 * Serves the deliberately vulnerable challenge apps at /api/sandbox/:token/...
 * Every response is forced into an opaque, script-only sandbox origin (CSP "sandbox" without
 * allow-same-origin), so even a successful XSS cannot read the player's CyberQuest session.
 */
const SANDBOX_CSP = [
  'sandbox allow-scripts allow-forms allow-modals',
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "form-action 'self'",
  "base-uri 'none'",
  "frame-ancestors 'self'",
].join('; ');

const router = Router({ mergeParams: true });

router.use(express.urlencoded({ extended: false, limit: '8kb' }));

router.use(async (req, res, next) => {
  try {
    res.removeHeader('Content-Security-Policy');
    res.set({
      'Content-Security-Policy': SANDBOX_CSP,
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex',
    });

    const access = verifySandboxToken(String(req.params.token ?? ''));
    if (!access) return res.status(403).type('text/plain').send('Sandbox link expired — reopen the quest page.');

    const lab = await prisma.lab.findUnique({
      where: { id: access.labId },
      select: { challenge: true, variant: true },
    });
    const template = getTemplate(lab?.challenge);
    if (!lab || !template || lab.variant === null) return res.status(404).type('text/plain').send('No sandbox for this quest.');

    // Relative links inside the apps need the sandbox root to end with "/".
    const [pathname, search = ''] = req.originalUrl.split('?');
    if (req.path === '/' && !pathname.endsWith('/')) return res.redirect(301, `${pathname}/${search ? `?${search}` : ''}`);

    const first = (v: unknown) => (Array.isArray(v) ? String(v[0] ?? '') : v === undefined ? undefined : String(v));
    const query: Record<string, string> = {};
    for (const [k, v] of Object.entries(req.query)) {
      const value = first(v);
      if (value !== undefined) query[k] = value;
    }
    const sreq: SandboxRequest = {
      method: req.method,
      path: req.path,
      query,
      body: req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body) ? (req.body as Record<string, unknown>) : {},
    };

    const out = template.handle(sreq, makeCtx(access.userId, access.labId, lab.variant));
    res.status(out.status ?? 200);
    for (const [k, v] of Object.entries(out.headers ?? {})) res.set(k, v);
    if (out.json !== undefined) return res.json(out.json);
    if (out.html !== undefined) return res.type('html').send(out.html);
    if (!res.get('Content-Type')) res.type('text/plain');
    return res.send(out.text ?? '');
  } catch (e) {
    next(e);
  }
});

export default router;
