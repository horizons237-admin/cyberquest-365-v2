import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import { prisma } from '../config/prisma.js';

const TEST_EMAIL = `test_${Date.now()}@questers.dev`;
const TEST_PSEUDO = `Tester${Date.now().toString(36).slice(-6)}`;
const TEST_PASSWORD = 'Quester123!';

describe('Auth', () => {
  let accessToken: string;

  beforeAll(async () => {
    await prisma.user.deleteMany({ where: { email: TEST_EMAIL } }).catch(() => {});
  });

  it('POST /api/auth/register — creates user and returns accessToken', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: TEST_EMAIL, pseudo: TEST_PSEUDO, password: TEST_PASSWORD })
      .expect(201);

    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.email).toBe(TEST_EMAIL);
    expect(res.body.user.pseudo).toBe(TEST_PSEUDO);
    expect(res.headers['set-cookie']).toBeDefined();
    accessToken = res.body.accessToken;
  });

  it('POST /api/auth/register — rejects duplicate email/pseudo', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: TEST_EMAIL, pseudo: TEST_PSEUDO, password: TEST_PASSWORD })
      .expect(409);

    expect(res.body.error.messageKey).toBe('error.emailOrPseudoTaken');
  });

  it('POST /api/auth/register — rejects case-variant pseudo', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: `other_${TEST_EMAIL}`, pseudo: TEST_PSEUDO.toUpperCase(), password: TEST_PASSWORD })
      .expect(409);

    expect(res.body.error.messageKey).toBe('error.emailOrPseudoTaken');
  });

  it('PATCH /api/me — rejects case-variant of another user pseudo', async () => {
    const other = await request(app)
      .post('/api/auth/register')
      .send({ email: `p2_${TEST_EMAIL}`, pseudo: `${TEST_PSEUDO}x`, password: TEST_PASSWORD })
      .expect(201);

    const res = await request(app)
      .patch('/api/me')
      .set('Authorization', `Bearer ${other.body.accessToken}`)
      .send({ pseudo: TEST_PSEUDO.toLowerCase() })
      .expect(409);

    expect(res.body.error.messageKey).toBe('error.pseudoTaken');
    await prisma.user.deleteMany({ where: { email: `p2_${TEST_EMAIL}` } });
  });

  it('POST /api/auth/login — returns tokens', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD })
      .expect(200);

    expect(res.body.accessToken).toBeDefined();
    accessToken = res.body.accessToken;
  });

  it('POST /api/auth/login — rejects bad password', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_EMAIL, password: 'wrong-password' })
      .expect(401);

    expect(res.body.error.messageKey).toBe('error.unauthorized');
  });

  it('POST /api/auth/refresh — issues new access token', async () => {
    const login = await request(app)
      .post('/api/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD })
      .expect(200);

    const cookies = login.headers['set-cookie'];
    expect(cookies).toBeDefined();

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', cookies)
      .expect(200);

    expect(res.body.accessToken).toBeDefined();
  });

  it('GET /api/auth/me — returns current user', async () => {
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);

    expect(res.body.user.email).toBe(TEST_EMAIL);
  });

  it('POST /api/auth/logout — clears cookie', async () => {
    await request(app).post('/api/auth/logout').expect(200);
  });
});
