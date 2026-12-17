import { timingSafeEqual } from 'crypto';
import { Router } from 'express';
import { z } from 'zod';
import type { Lab } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { validate } from '../middleware/validate.js';
import { requireAuth, optionalAuth, type AuthRequest } from '../middleware/auth.js';
import { Errors } from '../utils/errors.js';
import { hashFlag } from '../utils/labs2027.js';
import {
  HINT_PENALTY,
  SAME_DAY_BONUS,
  computeScore,
  computeXp,
  flagMatches,
  isSameDay,
  pickLang,
  playerFlag,
  signSandboxToken,
  solutionAvailable,
  tr,
} from '../challenges/engine.js';
import { getTemplate } from '../challenges/registry.js';
import type { Lang } from '../challenges/types.js';
import { seasonInfo } from '../utils/season.js';

const router = Router();
const DAY_MS = 24 * 60 * 60 * 1000;

const listQuery = z.object({
  month: z.coerce.number().int().min(1).max(12).optional(),
  lang: z.string().max(5).optional(),
});

const submitBody = z.object({
  flag: z.string().min(1).max(512),
});

type LabState = 'locked' | 'unlocked' | 'completed';
type SubInfo = { score: number; xpEarned: number; submittedAt: Date; hintsUsed: number; sameDay: boolean };
const subSelect = { score: true, xpEarned: true, submittedAt: true, hintsUsed: true, sameDay: true } as const;

/** Localised title/brief for challenge quests; legacy quests keep their stored text. */
function presentText(lab: Lab, lang: Lang) {
  const template = getTemplate(lab.challenge);
  const variant = template && lab.variant !== null ? template.variants[lab.variant] : null;
  return {
    title: variant ? tr(variant.title, lang) : lab.title,
    description: variant ? tr(variant.brief, lang) : lab.description,
    theory: template ? tr(template.theory, lang) : lab.theory,
    playable: !!variant || !!lab.flagHash,
  };
}

function baseLab(lab: Lab, lang: Lang, state: LabState, sub?: SubInfo) {
  const text = presentText(lab, lang);
  return {
    id: lab.id,
    dayOfYear: lab.dayOfYear,
    month: lab.month,
    dayOfMonth: lab.dayOfMonth,
    title: text.title,
    category: lab.category,
    difficulty: lab.difficulty,
    xp: lab.xp,
    unlockAt: lab.unlockAt,
    maxScore: lab.maxScore,
    playable: text.playable,
    state,
    score: sub?.score ?? null,
    xpEarned: sub?.xpEarned ?? null,
    submittedAt: sub?.submittedAt ?? null,
    hintsUsed: sub?.hintsUsed ?? null,
    sameDay: sub?.sameDay ?? null,
  };
}

async function loadAccessibleLab(id: string, req: AuthRequest) {
  const lab = await prisma.lab.findUnique({ where: { id } });
  if (!lab) return { error: Errors.notFound('lab') };
  if (req.user?.role !== 'ADMIN' && lab.unlockAt > new Date()) return { error: Errors.labLocked() };
  return { lab };
}

// GET /api/labs?month=1&lang=fr
router.get('/', optionalAuth, validate(listQuery, 'query'), async (req: AuthRequest, res, next) => {
  try {
    const { month, lang } = req.query as z.infer<typeof listQuery>;
    const now = new Date();
    const isAdmin = req.user?.role === 'ADMIN';

    const labs = await prisma.lab.findMany({
      where: month ? { month } : undefined,
      orderBy: { dayOfYear: 'asc' },
      include: req.user ? { submissions: { where: { userId: req.user.sub }, select: subSelect } } : undefined,
    });

    res.json({
      labs: labs.map((lab) => {
        const sub = (lab as typeof lab & { submissions?: SubInfo[] }).submissions?.[0];
        const state: LabState = isAdmin || lab.unlockAt <= now ? (sub ? 'completed' : 'unlocked') : 'locked';
        return baseLab(lab, pickLang(lang), state, sub);
      }),
    });
  } catch (e) {
    next(e);
  }
});

// GET /api/labs/today?lang=fr — latest unlocked quest + next unlock (landing page countdown)
router.get('/today', optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const now = new Date();
    const lang = pickLang(req.query.lang);
    const [latest, upcoming] = await Promise.all([
      prisma.lab.findFirst({
        where: { unlockAt: { lte: now } },
        orderBy: { unlockAt: 'desc' },
        include: req.user ? { submissions: { where: { userId: req.user.sub }, select: subSelect } } : undefined,
      }),
      prisma.lab.findFirst({ where: { unlockAt: { gt: now } }, orderBy: { unlockAt: 'asc' } }),
    ]);
    const sub = latest ? (latest as typeof latest & { submissions?: SubInfo[] }).submissions?.[0] : undefined;
    res.json({
      now,
      season: seasonInfo(now),
      today: latest
        ? {
            ...baseLab(latest, lang, sub ? 'completed' : 'unlocked', sub),
            description: presentText(latest, lang).description,
            isToday: now.getTime() - latest.unlockAt.getTime() < DAY_MS,
          }
        : null,
      next: upcoming
        ? {
            id: upcoming.id,
            dayOfYear: upcoming.dayOfYear,
            title: presentText(upcoming, lang).title,
            category: upcoming.category,
            unlockAt: upcoming.unlockAt,
          }
        : null,
    });
  } catch (e) {
    next(e);
  }
});

// GET /api/labs/:id?lang=fr
router.get('/:id', optionalAuth, async (req: AuthRequest, res, next) => {
  try {
    const { lab, error } = await loadAccessibleLab(req.params.id as string, req);
    if (error) return next(error);
    const lang = pickLang(req.query.lang);
    const userId = req.user?.sub;

    const [sub, progress] = userId
      ? await Promise.all([
          prisma.submission.findUnique({ where: { userId_labId: { userId, labId: lab.id } }, select: subSelect }),
          prisma.labProgress.findUnique({ where: { userId_labId: { userId, labId: lab.id } } }),
        ])
      : [null, null];

    const text = presentText(lab, lang);
    const template = getTemplate(lab.challenge);
    const variant = template && lab.variant !== null ? template.variants[lab.variant] : null;
    const hintsUsed = sub?.hintsUsed ?? progress?.hintsUsed ?? 0;
    const solved = !!sub;

    res.json({
      lab: {
        ...baseLab(lab, lang, solved ? 'completed' : 'unlocked', sub ?? undefined),
        description: text.description,
        theory: text.theory,
        challenge: variant
          ? {
              sandboxUrl: userId ? `/api/sandbox/${signSandboxToken(userId, lab.id)}/` : null,
              hintsTotal: variant.hints.length,
              hintsUsed,
              hints: variant.hints.slice(0, solved ? variant.hints.length : hintsUsed).map((h) => tr(h, lang)),
              hintPenalty: HINT_PENALTY,
              sameDayBonus: SAME_DAY_BONUS,
              sameDayUntil: new Date(lab.unlockAt.getTime() + DAY_MS),
              solution: solutionAvailable(lab.unlockAt, new Date(), solved) ? tr(variant.solution, lang) : null,
            }
          : null,
      },
    });
  } catch (e) {
    next(e);
  }
});

// POST /api/labs/:id/hints — reveal the next hint (costs HINT_PENALTY points)
router.post('/:id/hints', requireAuth, async (req: AuthRequest, res, next) => {
  try {
    const { lab, error } = await loadAccessibleLab(req.params.id as string, req);
    if (error) return next(error);
    const template = getTemplate(lab.challenge);
    const variant = template && lab.variant !== null ? template.variants[lab.variant] : null;
    if (!variant) return next(Errors.badRequest('error.notPlayable'));

    const userId = req.user!.sub;
    const key = { userId_labId: { userId, labId: lab.id } };
    const solved = await prisma.submission.findUnique({ where: key, select: { id: true } });
    if (solved) return next(Errors.alreadySubmitted());

    await prisma.labProgress.upsert({ where: key, create: { userId, labId: lab.id, hintsUsed: 0 }, update: {} });
    await prisma.labProgress.updateMany({
      where: { userId, labId: lab.id, hintsUsed: { lt: variant.hints.length } },
      data: { hintsUsed: { increment: 1 } },
    });
    const progress = await prisma.labProgress.findUnique({ where: key });
    const used = progress?.hintsUsed ?? 0;
    const lang = pickLang(req.query.lang);
    res.json({
      hintsUsed: used,
      hintsTotal: variant.hints.length,
      hints: variant.hints.slice(0, used).map((h) => tr(h, lang)),
      score: computeScore(used),
    });
  } catch (e) {
    next(e);
  }
});

// POST /api/labs/:id/submit — score and XP are computed server-side
router.post('/:id/submit', requireAuth, validate(submitBody), async (req: AuthRequest, res, next) => {
  try {
    const { lab, error } = await loadAccessibleLab(req.params.id as string, req);
    if (error) return next(error);
    const userId = req.user!.sub;
    const { flag } = req.body as z.infer<typeof submitBody>;
    const key = { userId_labId: { userId, labId: lab.id } };

    if (await prisma.submission.findUnique({ where: key, select: { id: true } })) {
      return next(Errors.alreadySubmitted());
    }

    let hintsUsed = 0;
    if (lab.challenge && getTemplate(lab.challenge)) {
      if (!flagMatches(flag, playerFlag(userId, lab.id))) return next(Errors.invalidFlag());
      hintsUsed = (await prisma.labProgress.findUnique({ where: key }))?.hintsUsed ?? 0;
    } else if (lab.flagHash) {
      const submitted = Buffer.from(hashFlag(flag), 'hex');
      const expected = Buffer.from(lab.flagHash, 'hex');
      if (submitted.length !== expected.length || !timingSafeEqual(submitted, expected)) {
        return next(Errors.invalidFlag());
      }
    } else {
      return next(Errors.badRequest('error.notPlayable'));
    }

    const now = new Date();
    const score = computeScore(hintsUsed);
    const sameDay = isSameDay(lab.unlockAt, now);
    const xpEarned = computeXp(lab.xp, score, sameDay);

    const submission = await prisma.submission.create({
      data: { userId, labId: lab.id, score, xpEarned, hintsUsed, sameDay, submittedAt: now },
    });
    await prisma.labProgress.deleteMany({ where: { userId, labId: lab.id } });

    const year = lab.unlockAt.getUTCFullYear();
    await prisma.monthlyScore.upsert({
      where: { userId_year_month: { userId, year, month: lab.month } },
      create: { userId, year, month: lab.month, xp: xpEarned, labsDone: 1 },
      update: { xp: { increment: xpEarned }, labsDone: { increment: 1 } },
    });

    res.status(201).json({
      submission: {
        id: submission.id,
        labId: submission.labId,
        score: submission.score,
        xpEarned: submission.xpEarned,
        hintsUsed,
        sameDay,
        submittedAt: submission.submittedAt,
      },
    });
  } catch (e) {
    next(e);
  }
});

export default router;
