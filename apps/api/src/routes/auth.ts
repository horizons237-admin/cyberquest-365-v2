import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { validate } from '../middleware/validate.js';
import {
  hashPassword,
  verifyPassword,
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from '../utils/auth.js';
import { Errors, isUniqueViolation } from '../utils/errors.js';
import { env } from '../config/env.js';
import type { AuthRequest } from '../middleware/auth.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

const registerSchema = z.object({
  email: z.string().email().max(255),
  pseudo: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Pseudo: letters, numbers, _ and - only'),
  password: z.string().min(8).max(128),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

function setRefreshCookie(res: import('express').Response, token: string) {
  res.cookie('refreshToken', token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function clearRefreshCookie(res: import('express').Response) {
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: 'lax',
    path: '/api/auth',
  });
}

router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    const { email, pseudo, password } = req.body as z.infer<typeof registerSchema>;

    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { pseudo: { equals: pseudo, mode: 'insensitive' } }] },
    });
    if (existing) {
      return next(Errors.conflict('error.emailOrPseudoTaken'));
    }

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({
      data: {
        email,
        pseudo,
        passwordHash,
        avatarUrl: `https://api.dicebear.com/9.x/identicon/svg?seed=${pseudo}`,
      },
    });

    const accessToken = signAccessToken({
      sub: user.id,
      pseudo: user.pseudo,
      role: user.role,
    });
    const refreshToken = signRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);

    res.status(201).json({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        pseudo: user.pseudo,
        avatarUrl: user.avatarUrl,
        role: user.role,
      },
    });
  } catch (e) {
    if (isUniqueViolation(e)) return next(Errors.conflict('error.emailOrPseudoTaken'));
    next(e);
  }
});

router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as z.infer<typeof loginSchema>;

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user || !(await verifyPassword(user.passwordHash, password))) {
      return next(Errors.unauthorized());
    }

    const accessToken = signAccessToken({
      sub: user.id,
      pseudo: user.pseudo,
      role: user.role,
    });
    const refreshToken = signRefreshToken(user.id);
    setRefreshCookie(res, refreshToken);

    res.json({
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        pseudo: user.pseudo,
        avatarUrl: user.avatarUrl,
        role: user.role,
      },
    });
  } catch (e) {
    next(e);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const token = req.cookies?.refreshToken as string | undefined;
    if (!token) return next(Errors.unauthorized());

    let payload;
    try {
      payload = verifyRefreshToken(token);
    } catch {
      clearRefreshCookie(res);
      return next(Errors.unauthorized());
    }

    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) {
      clearRefreshCookie(res);
      return next(Errors.unauthorized());
    }

    const accessToken = signAccessToken({
      sub: user.id,
      pseudo: user.pseudo,
      role: user.role,
    });
    const newRefresh = signRefreshToken(user.id);
    setRefreshCookie(res, newRefresh);

    res.json({ accessToken });
  } catch (e) {
    next(e);
  }
});

router.post('/logout', (_req, res) => {
  clearRefreshCookie(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user!.sub },
      select: { id: true, email: true, pseudo: true, avatarUrl: true, role: true },
    });
    if (!user) return next(Errors.notFound('user'));
    res.json({ user });
  } catch (e) {
    next(e);
  }
});

export default router;
