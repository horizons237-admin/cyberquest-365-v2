import { createHmac, timingSafeEqual } from 'crypto';
import { env } from '../config/env.js';
import type { ChallengeCtx, Lang, L10n } from './types.js';

export const HINT_PENALTY = 15;
export const SAME_DAY_BONUS = 0.2;
export const SANDBOX_TOKEN_TTL_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Challenges fall back to the JWT secret (domain-separated) when FLAG_SECRET is not configured. */
function secret(): string {
  return env.FLAG_SECRET ?? `cq365-challenge:${env.JWT_ACCESS_SECRET}`;
}

function hmac(...parts: string[]): Buffer {
  return createHmac('sha256', secret()).update(parts.join('\u0000')).digest();
}

/** Personal flag: only valid for this player on this quest, so sharing flags is pointless. */
export function playerFlag(userId: string, labId: string): string {
  return `CQ365{${hmac('flag', userId, labId).toString('hex').slice(0, 24)}}`;
}

export function flagMatches(submitted: string, expected: string): boolean {
  const a = Buffer.from(submitted.trim());
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function makeCtx(userId: string, labId: string, variant: number): ChallengeCtx {
  return {
    userId,
    labId,
    variant,
    flag: playerFlag(userId, labId),
    rand: (n, salt = '') => hmac('rand', userId, labId, salt).readUInt32BE(0) % n,
    token: (salt, length = 16) => hmac('tok', userId, labId, salt).toString('hex').slice(0, length),
  };
}

/** Short-lived capability for the sandbox iframe (it runs in an opaque origin without our auth headers). */
export function signSandboxToken(userId: string, labId: string, now = Date.now()): string {
  const payload = Buffer.from(`${userId}.${labId}.${now + SANDBOX_TOKEN_TTL_MS}`).toString('base64url');
  const sig = hmac('sandbox', payload).toString('base64url').slice(0, 32);
  return `${payload}.${sig}`;
}

export function verifySandboxToken(token: string, now = Date.now()): { userId: string; labId: string } | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = hmac('sandbox', payload).toString('base64url').slice(0, 32);
  if (sig.length !== expected.length || !timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  const [userId, labId, exp] = Buffer.from(payload, 'base64url').toString().split('.');
  if (!userId || !labId || !(Number(exp) > now)) return null;
  return { userId, labId };
}

export function computeScore(hintsUsed: number): number {
  return Math.max(0, 100 - HINT_PENALTY * hintsUsed);
}

/** Same-day bonus: solved within 24h of the quest unlocking. */
export function isSameDay(unlockAt: Date, solvedAt: Date): boolean {
  return solvedAt.getTime() - unlockAt.getTime() < DAY_MS;
}

export function computeXp(labXp: number, score: number, sameDay: boolean): number {
  return Math.round(labXp * (score / 100) * (sameDay ? 1 + SAME_DAY_BONUS : 1));
}

/** Solutions become public once the quest's day is over. */
export function solutionAvailable(unlockAt: Date, now: Date, solved: boolean): boolean {
  return solved || now.getTime() - unlockAt.getTime() >= DAY_MS;
}

export function pickLang(raw: unknown): Lang {
  return raw === 'fr' ? 'fr' : 'en';
}

export const tr = (text: L10n, lang: Lang) => text[lang] ?? text.en;

export function esc(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Minimal shared layout for sandbox apps. Links inside sandboxes must stay relative. */
export function page(app: string, body: string, head = ''): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(app)}</title>${head}
<style>
body{font-family:system-ui,sans-serif;margin:0;background:#f8fafc;color:#0f172a}
.bar{background:#0f172a;color:#e2e8f0;padding:10px 18px;font-size:13px;display:flex;justify-content:space-between}
.bar b{color:#34d399}main{max-width:720px;margin:24px auto;padding:0 18px}
.card{background:#fff;border:1px solid #d5dbe6;border-radius:12px;padding:18px;margin-bottom:16px}
input,select,button,textarea{font:inherit;padding:8px 10px;border-radius:8px;border:1px solid #c3cbd9}
button{background:#047857;color:#fff;border-color:#047857;cursor:pointer}
code,pre{background:#eef1f6;border-radius:6px;padding:2px 6px}pre{padding:10px;overflow:auto}
.ok{color:#047857;font-weight:600}.err{color:#b91c1c}.flag{font-family:monospace;background:#e3f5ee;padding:10px;border-radius:8px;display:inline-block}
a{color:#047857}table{border-collapse:collapse;width:100%}td,th{border-bottom:1px solid #e2e6ee;padding:6px;text-align:left}
</style></head><body><div class="bar"><span><b>CyberQuest sandbox</b> · ${esc(app)}</span><span>training target — attack freely</span></div><main>${body}</main></body></html>`;
}

export function flagBox(flag: string): string {
  return `<p class="ok">Well done! Your flag:</p><p class="flag">${esc(flag)}</p>`;
}
