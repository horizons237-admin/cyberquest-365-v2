import express, { Router } from 'express';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { Errors } from '../utils/errors.js';

export const MAX_AVATAR_BYTES = 256 * 1024;
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** Detect the real image type from magic bytes (never trust the Content-Type header alone). */
export function sniffImageType(buf: Buffer): string | null {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp';
  }
  return null;
}

/** Mounted at /api/me/avatar */
export const meAvatarRouter = Router();

meAvatarRouter.put(
  '/',
  requireAuth,
  express.raw({ type: IMAGE_TYPES, limit: MAX_AVATAR_BYTES }),
  async (req: AuthRequest, res, next) => {
    try {
      const body = req.body as unknown;
      if (!Buffer.isBuffer(body) || body.length === 0) {
        return next(Errors.badRequest('error.avatarInvalid'));
      }
      const mime = sniffImageType(body);
      if (!mime) return next(Errors.badRequest('error.avatarInvalid'));

      const userId = req.user!.sub;
      await prisma.avatar.upsert({
        where: { userId },
        create: { userId, mime, data: body },
        update: { mime, data: body },
      });
      const avatarUrl = `/api/avatars/${encodeURIComponent(userId)}?v=${Date.now()}`;
      await prisma.user.update({ where: { id: userId }, data: { avatarUrl } });
      res.json({ avatarUrl });
    } catch (e) {
      next(e);
    }
  }
);

meAvatarRouter.delete('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    await prisma.avatar.deleteMany({ where: { userId } });
    await prisma.user.update({ where: { id: userId }, data: { avatarUrl: null } });
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

/** Mounted at /api/avatars — public, served as an inert image */
export const avatarsRouter = Router();

avatarsRouter.get('/:userId', async (req, res, next) => {
  try {
    const avatar = await prisma.avatar.findUnique({ where: { userId: req.params.userId } });
    if (!avatar) return next(Errors.notFound('avatar'));
    res.set({
      'Content-Type': avatar.mime,
      'Content-Length': String(avatar.data.length),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(Buffer.from(avatar.data));
  } catch (e) {
    next(e);
  }
});
