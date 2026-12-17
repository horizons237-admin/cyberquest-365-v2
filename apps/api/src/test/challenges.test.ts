import { describe, it, expect } from 'vitest';
import { createHash } from 'crypto';
import { makeCtx, verifySandboxToken, signSandboxToken, computeXp, isSameDay } from '../challenges/engine.js';
import { SCHEDULE, TEMPLATES } from '../challenges/registry.js';
import { selectWhere, SqlError } from '../challenges/miniSql.js';
import { clientAuthPassword } from '../challenges/templates/clientAuth.js';
import { sessionCodec } from '../challenges/templates/session.js';
import type { ChallengeCtx, SandboxRequest, SandboxResponse } from '../challenges/types.js';

const FLAG_RE = /CQ365\{[0-9a-f]{24}\}/;

function call(templateId: string, ctx: ChallengeCtx, path: string, opts: Partial<SandboxRequest> = {}): SandboxResponse {
  return TEMPLATES[templateId].handle({ method: 'GET', path, query: {}, body: {}, ...opts }, ctx);
}
const text = (r: SandboxResponse) => `${r.html ?? ''}${r.text ?? ''}${JSON.stringify(r.json ?? '')}${JSON.stringify(r.headers ?? {})}`;
const flagIn = (r: SandboxResponse) => FLAG_RE.exec(text(r))?.[0];

/** A scripted player per challenge type: exploits each variant the way a human would. */
const SOLVERS: Record<string, (ctx: ChallengeCtx) => string | undefined> = {
  recon: (ctx) => {
    if (ctx.variant === 0) return flagIn(call('recon', ctx, '/'));
    if (ctx.variant === 1) return call('recon', ctx, '/status').headers?.['X-Debug-Token'];
    const file = ctx.variant === 2 ? '/robots.txt' : '/sitemap.xml';
    const hidden = /(?:Disallow: |<loc>\.)(\/(?:backup|internal)-[0-9a-f]+)/.exec(call('recon', ctx, file).text!)![1];
    return flagIn(call('recon', ctx, hidden));
  },
  'client-auth': (ctx) => flagIn(call('client-auth', ctx, '/vault', { query: { k: clientAuthPassword(ctx) } })),
  tampering: (ctx) => {
    const bodies = [
      { item: 'ticket', price: '0' },
      { item: 'ticket', discount: '100' },
      { item: 'ticket', price: 0 },
      { qty_ticket: '1', qty_sticker: '-2000' },
    ];
    return flagIn(call('tampering', ctx, ctx.variant === 2 ? '/api/buy' : '/buy', { method: 'POST', body: bodies[ctx.variant] }));
  },
  idor: (ctx) => {
    const ids = [
      '1001',
      Buffer.from('invoice-1001').toString('base64'),
      createHash('md5').update('1001').digest('hex'),
    ];
    const id = ids[ctx.variant] ?? /<td>admin<\/td><td><code>([0-9a-f-]{36})</.exec(call('idor', ctx, '/activity').html!)![1];
    return flagIn(call('idor', ctx, '/invoice', { query: { id } }));
  },
  session: (ctx) => {
    const token = decodeURIComponent(/session=([^"]+)"/.exec(call('session', ctx, '/').html!)![1]);
    const json = ctx.variant === 1 ? Buffer.from(token, 'hex').toString() : Buffer.from(token.split('.')[0], ctx.variant === 3 ? 'base64url' : 'base64').toString();
    const forged = sessionCodec.encode(ctx.variant, { ...JSON.parse(json), role: 'admin' });
    return flagIn(call('session', ctx, '/dashboard', { query: { session: forged } }));
  },
  'path-traversal': (ctx) => {
    // Express has already decoded the query string once when the handler sees it.
    const file = ['../flag.txt', '....//flag.txt', '%2e%2e%2fflag.txt', '/srv/app/flag.txt'][ctx.variant];
    return flagIn(call('path-traversal', ctx, '/download', { query: { file } }));
  },
  sqli: (ctx) => {
    const creds = [
      { username: "admin'--", password: 'x' },
      { username: 'x', password: "' OR '1'='1" },
      { username: 'x', password: "' OORR '1'='1" },
      { username: 'admin', password: "'='" },
    ][ctx.variant];
    return flagIn(call('sqli', ctx, '/login', { method: 'POST', body: creds }));
  },
  xss: (ctx) => {
    const q = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<svg onload=alert(1)>', '" autofocus onfocus="alert(1)'][ctx.variant];
    return flagIn(call('xss', ctx, '/search', { query: { q } }));
  },
};

describe('January challenge calendar', () => {
  it('schedules a playable challenge for every January day and uses every type', () => {
    const jan = Object.entries(SCHEDULE).filter(([k]) => k.startsWith('1-'));
    expect(jan).toHaveLength(31);
    for (const [, [id, variant]] of jan) expect(TEMPLATES[id].variants[variant]).toBeDefined();
    expect(new Set(jan.map(([, [id]]) => id))).toEqual(new Set(Object.keys(TEMPLATES)));
  });

  for (const [id, template] of Object.entries(TEMPLATES)) {
    template.variants.forEach((v, variant) => {
      it(`${id} v${variant} is solvable and yields the player's personal flag`, () => {
        expect(v.hints.length).toBeGreaterThan(0);
        expect(v.title.fr && v.solution.fr && v.brief.en).toBeTruthy();
        const ctx = makeCtx('player-1', `Q${variant}${id}`, variant);
        expect(SOLVERS[id](ctx)).toBe(ctx.flag);
        expect(flagIn(call(id, ctx, '/'))).toBe(variant === 0 && id === 'recon' ? ctx.flag : undefined);
      });
    });
  }
});

describe('Challenges resist the naive approach', () => {
  const ctx = (id: string, variant: number) => makeCtx('player-2', `L-${id}`, variant);

  it('honest purchase fails; negative ticket quantity is rejected', () => {
    expect(flagIn(call('tampering', ctx('t', 0), '/buy', { method: 'POST', body: { item: 'ticket', price: '9999' } }))).toBeUndefined();
    expect(flagIn(call('tampering', ctx('t', 3), '/buy', { method: 'POST', body: { qty_ticket: '-1', qty_sticker: '0' } }))).toBeUndefined();
  });

  it('path filters block the previous variant\'s trick', () => {
    expect(flagIn(call('path-traversal', ctx('p', 1), '/download', { query: { file: '../flag.txt' } }))).toBeUndefined();
    expect(flagIn(call('path-traversal', ctx('p', 2), '/download', { query: { file: '../flag.txt' } }))).toBeUndefined();
    expect(flagIn(call('path-traversal', ctx('p', 3), '/download', { query: { file: '%2e%2e%2fflag.txt' } }))).toBeUndefined();
  });

  it('SQL filters block the previous variant\'s trick', () => {
    const login = (v: number, username: string, password: string) =>
      flagIn(call('sqli', ctx('s', v), '/login', { method: 'POST', body: { username, password } }));
    expect(login(0, 'admin', 'wrong')).toBeUndefined();
    expect(login(1, "admin'--", 'x')).toBeUndefined();
    expect(login(2, 'x', "' OR '1'='1")).toBeUndefined();
    expect(login(3, 'x', "' OORR '1'='1")).toBeUndefined();
    expect(login(3, 'x', "' || '1'='1")).toBeUndefined();
  });

  it('XSS flag only appears when the payload survives the filter', () => {
    const search = (v: number, q: string) => flagIn(call('xss', ctx('x', v), '/search', { query: { q } }));
    expect(search(0, 'hello')).toBeUndefined();
    expect(search(1, '<script>alert(1)</script>')).toBeUndefined();
    expect(search(2, '<ScRiPt>alert(1)</ScRiPt>')).toBeUndefined();
    expect(search(3, '<script>alert(1)</script>')).toBeUndefined();
    expect(search(3, ' onfocus=alert(1)')).toBeUndefined();
  });

  it('a forged session without the right checksum is refused', () => {
    const bad = `${Buffer.from('{"user":"x","role":"admin"}').toString('base64')}.0000`;
    expect(flagIn(call('session', ctx('se', 2), '/dashboard', { query: { session: bad } }))).toBeUndefined();
  });

  it('client-side vault refuses a wrong password', () => {
    expect(call('client-auth', ctx('c', 0), '/vault', { query: { k: 'guess' } }).status).toBe(403);
  });
});

describe('Engine', () => {
  it('flags are personal and stable', () => {
    expect(makeCtx('a', 'Q001', 0).flag).toBe(makeCtx('a', 'Q001', 0).flag);
    expect(makeCtx('a', 'Q001', 0).flag).not.toBe(makeCtx('b', 'Q001', 0).flag);
    expect(makeCtx('a', 'Q001', 0).flag).not.toBe(makeCtx('a', 'Q002', 0).flag);
  });

  it('sandbox tokens verify, expire and resist tampering', () => {
    const t = signSandboxToken('user1', 'Q001', 1_000);
    expect(verifySandboxToken(t, 2_000)).toEqual({ userId: 'user1', labId: 'Q001' });
    expect(verifySandboxToken(t, 1_000 + 7 * 60 * 60 * 1000)).toBeNull();
    const [payload, sig] = t.split('.');
    const other = Buffer.from(Buffer.from(payload, 'base64url').toString().replace('Q001', 'Q002')).toString('base64url');
    expect(verifySandboxToken(`${other}.${sig}`, 2_000)).toBeNull();
  });

  it('same-day bonus applies within 24h of unlocking', () => {
    const unlock = new Date('2027-01-05T00:00:00Z');
    expect(isSameDay(unlock, new Date('2027-01-05T23:59:00Z'))).toBe(true);
    expect(isSameDay(unlock, new Date('2027-01-06T00:00:01Z'))).toBe(false);
    expect(computeXp(200, 85, true)).toBe(204);
    expect(computeXp(200, 100, false)).toBe(200);
  });

  it('mini SQL follows MySQL precedence and reports syntax errors', () => {
    const rows = [{ username: 'admin', password: 'p', role: 'admin' }, { username: 'bob', password: 'q', role: 'user' }];
    expect(selectWhere(rows, "username = 'bob' AND password = 'q'")).toHaveLength(1);
    expect(selectWhere(rows, "username = 'x' AND password = '' OR '1'='1'")).toHaveLength(2);
    expect(selectWhere(rows, "username = 'admin'-- ' AND password = 'nope'")).toHaveLength(1);
    expect(() => selectWhere(rows, "username = 'a'' AND password = ''")).toThrow(SqlError);
  });
});
