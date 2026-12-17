import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { requireAuth, type AuthRequest } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AppError, Errors, isUniqueViolation } from '../utils/errors.js';

const router = Router();

router.use(requireAuth);

const publicUser = { id: true, pseudo: true, avatarUrl: true } as const;

/** GET /api/friends — accepted friends (with progress) + pending requests both ways */
router.get('/', async (req: AuthRequest, res, next) => {
  try {
    const me = req.user!.sub;
    const rows = await prisma.friendship.findMany({
      where: { OR: [{ requesterId: me }, { addresseeId: me }] },
      include: { requester: { select: publicUser }, addressee: { select: publicUser } },
      orderBy: { createdAt: 'desc' },
    });

    const accepted = rows.filter((r) => r.status === 'ACCEPTED');
    const friendIds = accepted.map((r) => (r.requesterId === me ? r.addresseeId : r.requesterId));
    const progress = friendIds.length
      ? await prisma.submission.groupBy({
          by: ['userId'],
          where: { userId: { in: friendIds } },
          _sum: { xpEarned: true },
          _count: { _all: true },
        })
      : [];
    const byUser = new Map(progress.map((p) => [p.userId, p]));

    res.json({
      friends: accepted
        .map((r) => {
          const other = r.requesterId === me ? r.addressee : r.requester;
          const p = byUser.get(other.id);
          return {
            friendshipId: r.id,
            ...other,
            totalXp: p?._sum.xpEarned ?? 0,
            labsCompleted: p?._count._all ?? 0,
          };
        })
        .sort((a, b) => b.totalXp - a.totalXp),
      incoming: rows
        .filter((r) => r.status === 'PENDING' && r.addresseeId === me)
        .map((r) => ({ friendshipId: r.id, ...r.requester })),
      outgoing: rows
        .filter((r) => r.status === 'PENDING' && r.requesterId === me)
        .map((r) => ({ friendshipId: r.id, ...r.addressee })),
    });
  } catch (e) {
    next(e);
  }
});

const inviteBody = z.object({ pseudo: z.string().trim().min(1).max(32) });

/** POST /api/friends — invite by pseudo; accepts automatically if they already invited you */
router.post('/', validate(inviteBody), async (req: AuthRequest, res, next) => {
  try {
    const me = req.user!.sub;
    const { pseudo } = req.body as z.infer<typeof inviteBody>;

    const target = await prisma.user.findFirst({
      where: { pseudo: { equals: pseudo, mode: 'insensitive' } },
      select: publicUser,
    });
    if (!target) return next(new AppError(404, 'NOT_FOUND', 'error.userNotFound'));
    if (target.id === me) return next(Errors.badRequest('error.friendSelf'));

    const existing = await prisma.friendship.findFirst({
      where: {
        OR: [
          { requesterId: me, addresseeId: target.id },
          { requesterId: target.id, addresseeId: me },
        ],
      },
    });

    if (existing?.status === 'ACCEPTED') return next(Errors.conflict('error.alreadyFriends'));
    if (existing && existing.requesterId === me) return next(Errors.conflict('error.requestPending'));
    if (existing) {
      await prisma.friendship.update({ where: { id: existing.id }, data: { status: 'ACCEPTED' } });
      return res.json({ status: 'accepted', user: target });
    }

    await prisma.friendship.create({ data: { requesterId: me, addresseeId: target.id } });
    res.status(201).json({ status: 'pending', user: target });
  } catch (e) {
    if (isUniqueViolation(e)) return next(Errors.conflict('error.requestPending'));
    next(e);
  }
});

/** POST /api/friends/:id/accept — accept an incoming request */
router.post('/:id/accept', async (req: AuthRequest, res, next) => {
  try {
    const { count } = await prisma.friendship.updateMany({
      where: { id: req.params.id as string, addresseeId: req.user!.sub, status: 'PENDING' },
      data: { status: 'ACCEPTED' },
    });
    if (!count) return next(Errors.notFound('friendship'));
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

/** DELETE /api/friends/:id — decline, cancel or unfriend */
router.delete('/:id', async (req: AuthRequest, res, next) => {
  try {
    const me = req.user!.sub;
    const { count } = await prisma.friendship.deleteMany({
      where: { id: req.params.id as string, OR: [{ requesterId: me }, { addresseeId: me }] },
    });
    if (!count) return next(Errors.notFound('friendship'));
    res.status(204).send();
  } catch (e) {
    next(e);
  }
});

export default router;
