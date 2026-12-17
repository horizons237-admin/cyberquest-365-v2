import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { Errors, AppError } from '../utils/errors.js';
import { Category } from '@prisma/client';
import { generateLabs2027, labFlag, hashFlag, toLabData } from '../utils/labs2027.js';
import { env } from '../config/env.js';

const router = Router();

router.use(requireAuth, requireAdmin);

function flagSecret(): string {
  if (!env.FLAG_SECRET) {
    throw new AppError(500, 'CONFIG_MISSING', 'error.internal', { missing: 'FLAG_SECRET' });
  }
  return env.FLAG_SECRET;
}

const createLabSchema = z.object({
  id: z.string().regex(/^Q\d{3}$/),
  dayOfYear: z.number().int().min(1).max(365),
  month: z.number().int().min(1).max(12),
  dayOfMonth: z.number().int().min(1).max(31),
  title: z.string().min(3).max(200),
  category: z.nativeEnum(Category),
  difficulty: z.number().int().min(1).max(5),
  xp: z.number().int().min(50).max(1000),
  unlockAt: z.string().datetime(),
  maxScore: z.number().int().min(1).max(100).default(100),
  description: z.string().max(5000).optional(),
});

router.post('/labs', validate(createLabSchema), async (req, res, next) => {
  try {
    const data = req.body as z.infer<typeof createLabSchema>;
    const lab = await prisma.lab.create({
      data: { ...data, unlockAt: new Date(data.unlockAt) },
    });
    res.status(201).json({ lab });
  } catch (e) {
    next(e);
  }
});

router.post('/labs/:id/unlock', async (req, res, next) => {
  try {
    const id = req.params.id as string;
    const lab = await prisma.lab.findUnique({ where: { id } });
    if (!lab) return next(Errors.notFound('lab'));
    const updated = await prisma.lab.update({
      where: { id },
      data: { unlockAt: new Date() },
    });
    res.json({ lab: updated });
  } catch (e) {
    next(e);
  }
});

router.post('/recompute-rankings', async (req, res, next) => {
  try {
    const body = z
      .object({
        year: z.number().int().optional(),
        month: z.number().int().min(1).max(12).optional(),
      })
      .parse(req.body ?? {});

    const year = body.year ?? new Date().getUTCFullYear();
    const months = body.month ? [body.month] : Array.from({ length: 12 }, (_, i) => i + 1);

    let updated = 0;
    for (const month of months) {
      const rows = await prisma.monthlyScore.findMany({
        where: { year, month },
        orderBy: [{ xp: 'desc' }, { labsDone: 'desc' }],
      });
      for (let i = 0; i < rows.length; i++) {
        await prisma.monthlyScore.update({
          where: { id: rows[i].id },
          data: { rank: i + 1 },
        });
        updated++;
      }
    }
    res.json({ ok: true, updated });
  } catch (e) {
    next(e);
  }
});

/** GET /api/admin/labs/:id/flag — reveal the flag to plant in the lab environment */
router.get('/labs/:id/flag', async (req, res, next) => {
  try {
    const id = req.params.id as string;
    const lab = await prisma.lab.findUnique({ where: { id }, select: { id: true } });
    if (!lab) return next(Errors.notFound('lab'));
    res.json({ labId: lab.id, flag: labFlag(lab.id, flagSecret()) });
  } catch (e) {
    next(e);
  }
});

/** POST /api/admin/rotate-flags — re-derive flagHash from FLAG_SECRET, keeping progress */
router.post('/rotate-flags', async (_req, res, next) => {
  try {
    const secret = flagSecret();
    const labs = await prisma.lab.findMany({ where: { flagHash: { not: null } }, select: { id: true } });
    await prisma.$transaction(
      labs.map((l) =>
        prisma.lab.update({ where: { id: l.id }, data: { flagHash: hashFlag(labFlag(l.id, secret)) } })
      )
    );
    res.json({ ok: true, rotated: labs.length });
  } catch (e) {
    next(e);
  }
});

const reseedSchema = z.object({
  previewUnlockCount: z.number().int().min(0).max(365).optional().default(0),
  wipeProgress: z.boolean().optional().default(true),
});

/** POST /api/admin/reseed-2027 */
router.post('/reseed-2027', validate(reseedSchema), async (req, res, next) => {
  try {
    const { previewUnlockCount, wipeProgress } = req.body as z.infer<typeof reseedSchema>;

    if (wipeProgress) {
      await prisma.submission.deleteMany();
      await prisma.monthlyScore.deleteMany();
    }
    await prisma.lab.deleteMany();

    const rows = generateLabs2027({ previewUnlockCount });
    await prisma.lab.createMany({ data: rows.map(toLabData) });

    const unlocked = rows.filter((r) => r.unlockAt <= new Date()).length;

    res.json({
      ok: true,
      year: 2027,
      labsCreated: rows.length,
      previewUnlockCount,
      currentlyUnlocked: unlocked,
      sample: rows.slice(0, 3).map((r) => ({ id: r.id, title: r.title, unlockAt: r.unlockAt })),
    });
  } catch (e) {
    next(e);
  }
});

export default router;
