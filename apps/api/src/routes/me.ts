import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { gradeFromXp, xpToNextGrade } from '../utils/grades.js';
import { Errors, isUniqueViolation } from '../utils/errors.js';

const router = Router();

const userSelect = {
  id: true,
  email: true,
  pseudo: true,
  avatarUrl: true,
  certificateName: true,
  emailReminders: true,
  role: true,
} as const;

router.get('/', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: userSelect });
    if (!user) return next(Errors.notFound('user'));

    const submissions = await prisma.submission.findMany({
      where: { userId },
      include: { lab: { select: { category: true, xp: true } } },
    });

    const totalXp = submissions.reduce((s, sub) => s + sub.xpEarned, 0);
    const labsCompleted = submissions.length;
    const grade = gradeFromXp(totalXp);
    const xpMissing = xpToNextGrade(totalXp);
    const avgScore =
      labsCompleted > 0
        ? Math.round((submissions.reduce((s, sub) => s + sub.score, 0) / labsCompleted) * 10) / 10
        : null;

    const xpByCategory: Record<string, number> = {};
    for (const sub of submissions) {
      const cat = sub.lab.category;
      xpByCategory[cat] = (xpByCategory[cat] || 0) + sub.xpEarned;
    }

    res.json({
      user,
      stats: {
        totalXp,
        labsCompleted,
        avgScore,
        grade: { id: grade.id, labelKey: grade.labelKey, minXp: grade.minXp, maxXp: grade.maxXp },
        xpToNextGrade: xpMissing,
        xpByCategory,
      },
    });
  } catch (e) {
    next(e);
  }
});

const updateBody = z.object({
  pseudo: z.string().min(3).max(20).regex(/^[a-z0-9._-]+$/i).optional(),
  certificateName: z.string().min(1).max(80).optional(),
  emailReminders: z.boolean().optional(),
  avatarUrl: z.string().url().max(500).nullable().optional(),
});

router.patch('/', requireAuth, validate(updateBody), async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    const body = req.body as z.infer<typeof updateBody>;

    if (
      body.pseudo === undefined &&
      body.certificateName === undefined &&
      body.emailReminders === undefined &&
      body.avatarUrl === undefined
    ) {
      return next(Errors.validation({ message: 'No fields to update' }));
    }

    if (body.pseudo) {
      const taken = await prisma.user.findFirst({
        where: {
          pseudo: { equals: body.pseudo, mode: 'insensitive' },
          NOT: { id: userId },
        },
      });
      if (taken) return next(Errors.conflict('error.pseudoTaken'));
    }

    const user = await prisma.user.update({
      where: { id: userId },
      data: {
        ...(body.pseudo !== undefined ? { pseudo: body.pseudo } : {}),
        ...(body.certificateName !== undefined ? { certificateName: body.certificateName } : {}),
        ...(body.emailReminders !== undefined ? { emailReminders: body.emailReminders } : {}),
        ...(body.avatarUrl !== undefined ? { avatarUrl: body.avatarUrl } : {}),
      },
      select: userSelect,
    });

    res.json({ user });
  } catch (e) {
    if (isUniqueViolation(e)) return next(Errors.conflict('error.pseudoTaken'));
    next(e);
  }
});

const deleteBody = z.object({
  confirmPseudo: z.string().min(1).max(40),
});

router.delete('/', requireAuth, validate(deleteBody), async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    const { confirmPseudo } = req.body as z.infer<typeof deleteBody>;
    const user = await prisma.user.findUnique({ where: { id: userId }, select: { pseudo: true } });
    if (!user) return next(Errors.notFound('user'));
    if (user.pseudo.toLowerCase() !== confirmPseudo.toLowerCase()) {
      return next(Errors.validation({ messageKey: 'error.confirmMismatch' }));
    }
    await prisma.user.delete({ where: { id: userId } });
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

const monthlyQuery = z.object({
  year: z.coerce.number().int().min(2020).max(2100).default(new Date().getUTCFullYear()),
});

router.get('/monthly', requireAuth, validate(monthlyQuery, 'query'), async (req: AuthRequest, res, next) => {
  try {
    const userId = req.user!.sub;
    const { year } = monthlyQuery.parse(req.query);
    const scores = await prisma.monthlyScore.findMany({
      where: { userId, year },
      orderBy: { month: 'asc' },
    });
    res.json({
      year,
      months: scores.map((s) => ({ month: s.month, xp: s.xp, labsDone: s.labsDone, rank: s.rank })),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
