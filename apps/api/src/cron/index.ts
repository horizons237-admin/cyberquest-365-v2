/**
 * CyberQuest 365 — Cron jobs
 * - 00:00 UTC daily : log unlock of today's labs + refresh monthly aggregates
 * - End of month    : freeze ranks + prepare variation baseline
 */
import cron from 'node-cron';
import { prisma } from '../config/prisma.js';
import { logger } from '../config/logger.js';
import { runSeasonResetIfDue } from '../utils/season.js';

export async function recomputeRanks(year: number, month: number): Promise<number> {
  const rows = await prisma.monthlyScore.findMany({
    where: { year, month },
    orderBy: [{ xp: 'desc' }, { labsDone: 'desc' }],
  });

  for (let i = 0; i < rows.length; i++) {
    await prisma.monthlyScore.update({
      where: { id: rows[i].id },
      data: { rank: i + 1 },
    });
  }
  return rows.length;
}

async function dailyUnlockJob() {
  const now = new Date();
  const utcYear = now.getUTCFullYear();
  const utcMonth = now.getUTCMonth() + 1;
  const utcDate = now.getUTCDate();

  const unlocking = await prisma.lab.findMany({
    where: {
      unlockAt: {
        gte: new Date(Date.UTC(utcYear, utcMonth - 1, utcDate, 0, 0, 0)),
        lt: new Date(Date.UTC(utcYear, utcMonth - 1, utcDate + 1, 0, 0, 0)),
      },
    },
    select: { id: true, title: true },
  });

  logger.info(
    { count: unlocking.length, labs: unlocking.map((l) => l.id) },
    `Daily unlock — ${utcYear}-${String(utcMonth).padStart(2, '0')}-${String(utcDate).padStart(2, '0')} UTC`
  );

  const updated = await recomputeRanks(utcYear, utcMonth);
  logger.info({ year: utcYear, month: utcMonth, updated }, 'Monthly ranks refreshed');
}

async function monthlyFreezeJob() {
  const now = new Date();
  let year = now.getUTCFullYear();
  let month = now.getUTCMonth();
  if (month === 0) {
    month = 12;
    year -= 1;
  }

  const updated = await recomputeRanks(year, month);
  logger.info({ year, month, updated }, 'End-of-month ranks frozen');
}

export function startCrons() {
  cron.schedule(
    '0 0 * * *',
    () => {
      dailyUnlockJob().catch((err) => logger.error({ err }, 'dailyUnlockJob failed'));
    },
    { timezone: 'UTC' }
  );

  cron.schedule(
    '5 0 1 * *',
    () => {
      monthlyFreezeJob().catch((err) => logger.error({ err }, 'monthlyFreezeJob failed'));
    },
    { timezone: 'UTC' }
  );

  // Season reset: checked every minute and once at startup, so a restart around the deadline cannot skip it.
  const checkSeasonReset = () =>
    runSeasonResetIfDue().catch((err) => logger.error({ err }, 'season reset failed'));
  cron.schedule('* * * * *', checkSeasonReset, { timezone: 'UTC' });
  void checkSeasonReset();

  logger.info('Cron jobs scheduled (daily unlock 00:00 UTC, monthly freeze 00:05 UTC on 1st)');
}
