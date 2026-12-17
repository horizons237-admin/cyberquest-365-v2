import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { generateLabs2027, toLabData } from './labs2027.js';

/**
 * Season lifecycle. Before SEASON_START the platform runs in test phase: everyone is "unranked"
 * and progress is throw-away. At SEASON_RESET_AT all test progress is wiped once and the quest
 * calendar is rebuilt with its real unlock dates, so every player starts the season at 0 XP.
 */
export const SEASON_START = new Date(env.SEASON_START);
export const SEASON_RESET_AT = new Date(env.SEASON_RESET_AT);
const RESET_KEY = `season-reset:${env.SEASON_START}`;

export function isTestPhase(now = new Date()): boolean {
  return now < SEASON_START;
}

export function seasonInfo(now = new Date()) {
  return { start: SEASON_START, resetAt: SEASON_RESET_AT, testPhase: isTestPhase(now) };
}

/** Runs the reset if it is due and has not run yet. Returns true when it ran. */
export async function runSeasonResetIfDue(now = new Date()): Promise<boolean> {
  if (now < SEASON_RESET_AT) return false;
  if (await prisma.appState.findUnique({ where: { key: RESET_KEY } })) return false;

  const rows = generateLabs2027();
  await prisma.$transaction([
    prisma.labProgress.deleteMany(),
    prisma.submission.deleteMany(),
    prisma.monthlyScore.deleteMany(),
    prisma.lab.deleteMany(),
    prisma.lab.createMany({ data: rows.map(toLabData) }),
    prisma.appState.create({ data: { key: RESET_KEY, value: now.toISOString() } }),
  ]);
  logger.info({ labs: rows.length, at: now.toISOString() }, 'Season reset: test-phase progress wiped, quest calendar rebuilt');
  return true;
}
