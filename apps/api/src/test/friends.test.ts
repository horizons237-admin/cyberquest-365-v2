import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import { prisma } from '../config/prisma.js';

const STAMP = Date.now().toString(36).slice(-6);
const A = { email: `fa_${STAMP}@questers.dev`, pseudo: `FrA${STAMP}`, password: 'Quester123!' };
const B = { email: `fb_${STAMP}@questers.dev`, pseudo: `FrB${STAMP}`, password: 'Quester123!' };

describe('Friends', () => {
  let tokenA: string;
  let tokenB: string;

  beforeAll(async () => {
    tokenA = (await request(app).post('/api/auth/register').send(A)).body.accessToken;
    tokenB = (await request(app).post('/api/auth/register').send(B)).body.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: { in: [A.email, B.email] } } });
  });

  it('rejects inviting yourself or an unknown user', async () => {
    const self = await request(app).post('/api/friends').set('Authorization', `Bearer ${tokenA}`).send({ pseudo: A.pseudo }).expect(400);
    expect(self.body.error.messageKey).toBe('error.friendSelf');
    const unknown = await request(app).post('/api/friends').set('Authorization', `Bearer ${tokenA}`).send({ pseudo: 'nobody_xyz_404' }).expect(404);
    expect(unknown.body.error.messageKey).toBe('error.userNotFound');
  });

  it('invite → pending request visible to both sides; duplicate invite is a conflict', async () => {
    const res = await request(app).post('/api/friends').set('Authorization', `Bearer ${tokenA}`).send({ pseudo: B.pseudo.toLowerCase() }).expect(201);
    expect(res.body.status).toBe('pending');

    const dup = await request(app).post('/api/friends').set('Authorization', `Bearer ${tokenA}`).send({ pseudo: B.pseudo }).expect(409);
    expect(dup.body.error.messageKey).toBe('error.requestPending');

    const a = await request(app).get('/api/friends').set('Authorization', `Bearer ${tokenA}`).expect(200);
    expect(a.body.outgoing.map((u: { pseudo: string }) => u.pseudo)).toEqual([B.pseudo]);
    const b = await request(app).get('/api/friends').set('Authorization', `Bearer ${tokenB}`).expect(200);
    expect(b.body.incoming.map((u: { pseudo: string }) => u.pseudo)).toEqual([A.pseudo]);
  });

  it('inviting back accepts the pending request; unfriend removes it for both', async () => {
    const res = await request(app).post('/api/friends').set('Authorization', `Bearer ${tokenB}`).send({ pseudo: A.pseudo }).expect(200);
    expect(res.body.status).toBe('accepted');

    const a = await request(app).get('/api/friends').set('Authorization', `Bearer ${tokenA}`).expect(200);
    expect(a.body.friends).toHaveLength(1);
    expect(a.body.friends[0]).toMatchObject({ pseudo: B.pseudo, totalXp: 0, labsCompleted: 0 });
    expect(a.body.outgoing).toHaveLength(0);

    await request(app).delete(`/api/friends/${a.body.friends[0].friendshipId}`).set('Authorization', `Bearer ${tokenB}`).expect(204);
    const after = await request(app).get('/api/friends').set('Authorization', `Bearer ${tokenA}`).expect(200);
    expect(after.body.friends).toHaveLength(0);
  });

  it('only the addressee can accept a request', async () => {
    await request(app).post('/api/friends').set('Authorization', `Bearer ${tokenA}`).send({ pseudo: B.pseudo }).expect(201);
    const { outgoing } = (await request(app).get('/api/friends').set('Authorization', `Bearer ${tokenA}`)).body;
    await request(app).post(`/api/friends/${outgoing[0].friendshipId}/accept`).set('Authorization', `Bearer ${tokenA}`).expect(404);
    await request(app).post(`/api/friends/${outgoing[0].friendshipId}/accept`).set('Authorization', `Bearer ${tokenB}`).expect(200);
  });
});
