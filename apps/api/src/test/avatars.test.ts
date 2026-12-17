import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import { prisma } from '../config/prisma.js';

const STAMP = Date.now().toString(36).slice(-6);
const USER = { email: `av_${STAMP}@questers.dev`, pseudo: `Av${STAMP}`, password: 'Quester123!' };
// Smallest valid PNG (1x1 transparent pixel)
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64'
);

describe('Avatar upload', () => {
  let token: string;

  beforeAll(async () => {
    token = (await request(app).post('/api/auth/register').send(USER)).body.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email: USER.email } });
  });

  it('stores an uploaded image and serves it back as an inert image', async () => {
    const res = await request(app)
      .put('/api/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/png')
      .send(PNG)
      .expect(200);
    expect(res.body.avatarUrl).toMatch(/^\/api\/avatars\/[^/?]+\?v=\d+$/);

    const me = await request(app).get('/api/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(me.body.user.avatarUrl).toBe(res.body.avatarUrl);

    const img = await request(app).get(res.body.avatarUrl).expect(200);
    expect(img.headers['content-type']).toBe('image/png');
    expect(img.headers['content-security-policy']).toContain('sandbox');
    expect(Buffer.compare(img.body as Buffer, PNG)).toBe(0);
  });

  it('rejects non-image content disguised as an image', async () => {
    const res = await request(app)
      .put('/api/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/png')
      .send(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'))
      .expect(400);
    expect(res.body.error.messageKey).toBe('error.avatarInvalid');
  });

  it('rejects files over the size limit with 413', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(300 * 1024)]);
    const res = await request(app)
      .put('/api/me/avatar')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'image/png')
      .send(big)
      .expect(413);
    expect(res.body.error.messageKey).toBe('error.payloadTooLarge');
  });

  it('removes the avatar', async () => {
    const userId = (await request(app).get('/api/me').set('Authorization', `Bearer ${token}`)).body.user.id;
    await request(app).delete('/api/me/avatar').set('Authorization', `Bearer ${token}`).expect(204);
    await request(app).get(`/api/avatars/${userId}`).expect(404);
    const me = await request(app).get('/api/me').set('Authorization', `Bearer ${token}`).expect(200);
    expect(me.body.user.avatarUrl).toBeNull();
  });

  it('requires authentication to upload', async () => {
    await request(app).put('/api/me/avatar').set('Content-Type', 'image/png').send(PNG).expect(401);
  });
});
