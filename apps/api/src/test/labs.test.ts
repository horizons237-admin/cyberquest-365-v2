import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import { prisma } from '../config/prisma.js';
import { generateLabs2027, hashFlag, labFlag } from '../utils/labs2027.js';
import { playerFlag } from '../challenges/engine.js';
import type { Lab } from '@prisma/client';

const STAMP = Date.now().toString(36).slice(-6);
const PASSWORD = 'Quester123!';

async function register(prefix: string) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email: `${prefix}_${STAMP}@questers.dev`, pseudo: `${prefix}${STAMP}`, password: PASSWORD });
  return { token: res.body.accessToken as string, id: res.body.user.id as string, email: `${prefix}_${STAMP}@questers.dev` };
}

/** Temporarily put a lab into a known state for the duration of a test block. */
async function borrowLab(dayOfYear: number, data: Partial<Lab>) {
  const original = await prisma.lab.findUniqueOrThrow({ where: { dayOfYear } });
  await prisma.submission.deleteMany({ where: { labId: original.id } });
  await prisma.lab.update({ where: { id: original.id }, data });
  return {
    lab: original,
    restore: () =>
      prisma.lab.update({
        where: { id: original.id },
        data: {
          unlockAt: original.unlockAt,
          challenge: original.challenge,
          variant: original.variant,
          flagHash: original.flagHash,
        },
      }),
  };
}

describe('Labs & Submit', () => {
  let player: Awaited<ReturnType<typeof register>>;
  let other: Awaited<ReturnType<typeof register>>;
  let open: Awaited<ReturnType<typeof borrowLab>>;
  let closed: Awaited<ReturnType<typeof borrowLab>>;

  beforeAll(async () => {
    player = await register('LabA');
    other = await register('LabB');
    open = await borrowLab(1, { unlockAt: new Date(Date.now() - 60 * 60 * 1000), challenge: 'tampering', variant: 0, flagHash: null });
    closed = await borrowLab(365, { unlockAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) });
  });

  afterAll(async () => {
    await open.restore();
    await closed.restore();
    await prisma.user.deleteMany({ where: { email: { in: [player.email, other.email] } } });
  });

  it('GET /api/labs — returns labs with states and localised challenge titles', async () => {
    const en = await request(app).get('/api/labs?month=1').set('Authorization', `Bearer ${player.token}`).expect(200);
    const fr = await request(app).get('/api/labs?month=1&lang=fr').expect(200);
    expect(en.body.labs.every((l: { month: number }) => l.month === 1)).toBe(true);
    const q1en = en.body.labs.find((l: { id: string }) => l.id === open.lab.id);
    const q1fr = fr.body.labs.find((l: { id: string }) => l.id === open.lab.id);
    expect(q1en).toMatchObject({ state: 'unlocked', playable: true, title: 'Never trust the browser: the hidden price' });
    expect(q1fr.title).toBe('Ne jamais faire confiance au navigateur : le prix caché');
  });

  it('GET /api/labs/:id — 403 when locked (non-admin)', async () => {
    const res = await request(app).get(`/api/labs/${closed.lab.id}`).set('Authorization', `Bearer ${player.token}`).expect(403);
    expect(res.body.error.messageKey).toBe('error.labLocked');
  });

  it('GET /api/labs/:id — exposes a sandbox link but no hints or solution up front', async () => {
    const res = await request(app).get(`/api/labs/${open.lab.id}`).set('Authorization', `Bearer ${player.token}`).expect(200);
    expect(res.body.lab.challenge).toMatchObject({ hintsUsed: 0, hints: [], solution: null, hintsTotal: 2 });
    expect(res.body.lab.challenge.sandboxUrl).toMatch(/^\/api\/sandbox\/[\w-]+\.[\w-]+\/$/);
    expect(JSON.stringify(res.body)).not.toContain(playerFlag(player.id, open.lab.id));
  });

  it('solving through the sandbox: wrong flag, another player\'s flag, hint penalty, then success', async () => {
    const detail = await request(app).get(`/api/labs/${open.lab.id}`).set('Authorization', `Bearer ${player.token}`);
    const sandbox = detail.body.lab.challenge.sandboxUrl as string;

    // Exploit: buy the 9999-credit ticket by tampering with the hidden price.
    const exploit = await request(app).post(`${sandbox}buy`).type('form').send({ item: 'ticket', price: '0' }).expect(200);
    const flag = /CQ365\{[0-9a-f]{24}\}/.exec(exploit.text)?.[0];
    expect(flag).toBe(playerFlag(player.id, open.lab.id));

    const auth = { Authorization: `Bearer ${player.token}` };
    await request(app).post(`/api/labs/${open.lab.id}/submit`).set(auth).send({ flag: 'CQ365{nope}' }).expect(400);
    await request(app).post(`/api/labs/${open.lab.id}/submit`).set(auth).send({ flag: playerFlag(other.id, open.lab.id) }).expect(400);

    const hint = await request(app).post(`/api/labs/${open.lab.id}/hints`).set(auth).expect(200);
    expect(hint.body).toMatchObject({ hintsUsed: 1, hintsTotal: 2, score: 85 });
    expect(hint.body.hints).toHaveLength(1);

    const ok = await request(app).post(`/api/labs/${open.lab.id}/submit`).set(auth).send({ flag }).expect(201);
    expect(ok.body.submission).toMatchObject({ score: 85, hintsUsed: 1, sameDay: true, xpEarned: Math.round(open.lab.xp * 0.85 * 1.2) });

    const after = await request(app).get(`/api/labs/${open.lab.id}`).set(auth).expect(200);
    expect(after.body.lab.state).toBe('completed');
    expect(after.body.lab.challenge.solution).toEqual(expect.any(String));
    expect(after.body.lab.challenge.hints).toHaveLength(2);
  });

  it('rejects double submission and hints after solving', async () => {
    const auth = { Authorization: `Bearer ${player.token}` };
    const dup = await request(app).post(`/api/labs/${open.lab.id}/submit`).set(auth).send({ flag: playerFlag(player.id, open.lab.id) }).expect(409);
    expect(dup.body.error.messageKey).toBe('error.alreadySubmitted');
    await request(app).post(`/api/labs/${open.lab.id}/hints`).set(auth).expect(409);
  });

  it('rejects submitting a locked lab', async () => {
    const res = await request(app)
      .post(`/api/labs/${closed.lab.id}/submit`)
      .set('Authorization', `Bearer ${player.token}`)
      .send({ flag: 'CQ365{test}' })
      .expect(403);
    expect(res.body.error.messageKey).toBe('error.labLocked');
  });

  it('sandbox links are signed and served in an isolated origin', async () => {
    const detail = await request(app).get(`/api/labs/${open.lab.id}`).set('Authorization', `Bearer ${other.token}`);
    const sandbox = detail.body.lab.challenge.sandboxUrl as string;
    const page = await request(app).get(sandbox).expect(200);
    expect(page.headers['content-security-policy']).toMatch(/^sandbox allow-scripts allow-forms allow-modals;/);
    expect(page.headers['referrer-policy']).toBe('no-referrer');
    const forged = sandbox.replace(/\.[\w-]+\/$/, '.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA/');
    await request(app).get(forged).expect(403);
  });
});

describe('Lab flags (quests without a challenge)', () => {
  const SECRET = 'flag_test_secret_min_32_chars_long!!!!';
  let player: Awaited<ReturnType<typeof register>>;
  let legacy: Awaited<ReturnType<typeof borrowLab>>;

  beforeAll(async () => {
    player = await register('Flg');
    const lab = await prisma.lab.findUniqueOrThrow({ where: { dayOfYear: 200 } });
    legacy = await borrowLab(200, {
      unlockAt: new Date(Date.now() - 60 * 60 * 1000),
      challenge: null,
      variant: null,
      flagHash: hashFlag(labFlag(lab.id, SECRET)),
    });
  });

  afterAll(async () => {
    await legacy.restore();
    await prisma.user.deleteMany({ where: { email: player.email } });
  });

  it('flags are secret-derived, not guessable from the lab id', () => {
    expect(labFlag('Q001', SECRET)).not.toBe('CQ365{q001}');
    expect(labFlag('Q001', SECRET)).not.toBe(labFlag('Q001', `${SECRET}x`));
  });

  it('days without a published challenge are generated as not playable', () => {
    const rows = generateLabs2027();
    const unscheduled = rows.filter((r) => r.challenge === null);
    expect(unscheduled.length).toBe(365 - 31);
    expect(unscheduled.every((r) => r.flagHash === null)).toBe(true);
  });

  it('rejects the id-derived flag, accepts the real one with full score', async () => {
    const id = legacy.lab.id;
    const auth = { Authorization: `Bearer ${player.token}` };
    await request(app).post(`/api/labs/${id}/submit`).set(auth).send({ flag: `CQ365{${id.toLowerCase()}}` }).expect(400);
    const ok = await request(app).post(`/api/labs/${id}/submit`).set(auth).send({ flag: labFlag(id, SECRET) }).expect(201);
    expect(ok.body.submission.score).toBe(100);
  });

  it('quests with neither a challenge nor a flag cannot be submitted', async () => {
    await prisma.lab.update({ where: { id: legacy.lab.id }, data: { flagHash: null } });
    await prisma.submission.deleteMany({ where: { labId: legacy.lab.id } });
    const res = await request(app)
      .post(`/api/labs/${legacy.lab.id}/submit`)
      .set('Authorization', `Bearer ${player.token}`)
      .send({ flag: 'CQ365{anything}' })
      .expect(400);
    expect(res.body.error.messageKey).toBe('error.notPlayable');
  });
});
