/**
 * CyberQuest 365 — Seed 2027
 * 365 quêtes planifiées + 20 users démo + soumissions
 */
import { PrismaClient, Category, Role } from '@prisma/client';
import argon2 from 'argon2';
import { readFileSync, existsSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { generateLabs2027 } from '../apps/api/src/utils/labs2027.js';

const prisma = new PrismaClient();
const YEAR = 2027;

type LabRow = {
  id: string;
  dayOfYear: number;
  month: number;
  dayOfMonth: number;
  title: string;
  description: string;
  category: Category;
  difficulty: number;
  xp: number;
  unlockAt: string;
  maxScore: number;
  theory?: string | null;
  flagHash?: string | null;
  challenge?: string | null;
  variant?: number | null;
};

function loadLabsFromJson(): LabRow[] | null {
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    const p = join(here, 'data', 'labs-2027.json');
    if (!existsSync(p)) return null;
    return JSON.parse(readFileSync(p, 'utf8')) as LabRow[];
  } catch {
    return null;
  }
}

/** Same generator as POST /api/admin/reseed-2027, so local data matches production. */
function generateLabs(): LabRow[] {
  // SEED_PREVIEW_UNLOCK=N unlocks the first N quests now (handy for local testing before Jan 1st).
  const previewUnlockCount = Number(process.env.SEED_PREVIEW_UNLOCK ?? 0) || 0;
  return generateLabs2027({ previewUnlockCount }).map((r) => ({ ...r, unlockAt: r.unlockAt.toISOString() }));
}

async function seedLabs() {
  const fromFile = loadLabsFromJson();
  const rows = fromFile ?? generateLabs();
  if (rows.length !== 365) throw new Error(`Expected 365 labs, got ${rows.length}`);

  await prisma.submission.deleteMany();
  await prisma.monthlyScore.deleteMany();
  await prisma.lab.deleteMany();

  await prisma.lab.createMany({
    data: rows.map((r) => ({
      id: r.id,
      dayOfYear: r.dayOfYear,
      month: r.month,
      dayOfMonth: r.dayOfMonth,
      title: r.title,
      description: r.description,
      category: r.category,
      difficulty: r.difficulty,
      xp: r.xp,
      unlockAt: new Date(r.unlockAt),
      maxScore: r.maxScore ?? 100,
      theory: r.theory ?? null,
      flagHash: r.flagHash ?? null,
      challenge: r.challenge ?? null,
      variant: r.variant ?? null,
    })),
  });
  console.log(`  ✓ ${rows.length} labs for ${YEAR} ${fromFile ? '(json)' : '(generated)'}`);
  return rows;
}

const DEMO_USERS = [
  { email: 'alice@questers.dev', pseudo: 'Alice', role: Role.ADMIN },
  { email: 'bob@questers.dev', pseudo: 'Bob', role: Role.USER },
  { email: 'carol@questers.dev', pseudo: 'Carol', role: Role.USER },
  { email: 'dave@questers.dev', pseudo: 'Dave', role: Role.USER },
  { email: 'erin@questers.dev', pseudo: 'Erin', role: Role.USER },
  { email: 'frank@questers.dev', pseudo: 'Frank', role: Role.USER },
  { email: 'grace@questers.dev', pseudo: 'Grace', role: Role.USER },
  { email: 'heidi@questers.dev', pseudo: 'Heidi', role: Role.USER },
  { email: 'ivan@questers.dev', pseudo: 'Ivan', role: Role.USER },
  { email: 'judy@questers.dev', pseudo: 'Judy', role: Role.USER },
  { email: 'kate@questers.dev', pseudo: 'Kate', role: Role.USER },
  { email: 'leo@questers.dev', pseudo: 'Leo', role: Role.USER },
  { email: 'mallory@questers.dev', pseudo: 'Mallory', role: Role.USER },
  { email: 'nick@questers.dev', pseudo: 'Nick', role: Role.USER },
  { email: 'olivia@questers.dev', pseudo: 'Olivia', role: Role.USER },
  { email: 'peggy@questers.dev', pseudo: 'Peggy', role: Role.USER },
  { email: 'quentin@questers.dev', pseudo: 'Quentin', role: Role.USER },
  { email: 'rupert@questers.dev', pseudo: 'Rupert', role: Role.USER },
  { email: 'sybil@questers.dev', pseudo: 'Sybil', role: Role.USER },
  { email: 'trent@questers.dev', pseudo: 'Trent', role: Role.USER },
];

async function seedUsers() {
  const passwordHash = await argon2.hash('Quester123!', { type: argon2.argon2id });
  await prisma.user.deleteMany();
  const users = [];
  for (const u of DEMO_USERS) {
    users.push(
      await prisma.user.create({
        data: {
          email: u.email,
          pseudo: u.pseudo,
          passwordHash,
          role: u.role,
          avatarUrl: `https://api.dicebear.com/9.x/identicon/svg?seed=${u.pseudo}`,
        },
      })
    );
  }
  console.log(`  ✓ ${users.length} users (password: Quester123!)`);
  return users;
}

async function seedSubmissions(
  users: { id: string }[],
  labs: { id: string; month: number; unlockAt: string | Date; xp: number; maxScore: number }[]
) {
  const now = new Date();
  const unlocked = labs.filter((l) => new Date(l.unlockAt) <= now);
  const pool = unlocked.length > 0 ? unlocked : labs.slice(0, 31);
  const monthlyRows: { userId: string; year: number; month: number; xp: number; labsDone: number }[] = [];

  for (let ui = 0; ui < users.length; ui++) {
    const user = users[ui];
    const count = Math.min(pool.length, 5 + ui * 2 + (ui % 3));
    const byMonth = new Map<string, { xp: number; labsDone: number }>();

    for (let i = 0; i < count; i++) {
      const lab = pool[i];
      const score = 70 + ((ui * 13 + i * 7) % 31);
      const maxScore = lab.maxScore ?? 100;
      const xpEarned = Math.round((lab.xp * score) / maxScore);
      await prisma.submission.create({
        data: { userId: user.id, labId: lab.id, score, xpEarned },
      });
      const unlock = new Date(lab.unlockAt);
      const year = unlock.getUTCFullYear();
      const key = `${year}-${lab.month}`;
      const cur = byMonth.get(key) ?? { xp: 0, labsDone: 0 };
      cur.xp += xpEarned;
      cur.labsDone += 1;
      byMonth.set(key, cur);
    }

    for (const [key, v] of byMonth) {
      const [ys, ms] = key.split('-');
      monthlyRows.push({
        userId: user.id,
        year: Number(ys),
        month: Number(ms),
        xp: v.xp,
        labsDone: v.labsDone,
      });
    }
  }

  if (monthlyRows.length) await prisma.monthlyScore.createMany({ data: monthlyRows });

  const groups = await prisma.monthlyScore.groupBy({ by: ['year', 'month'] });
  for (const g of groups) {
    const rows = await prisma.monthlyScore.findMany({
      where: { year: g.year, month: g.month },
      orderBy: [{ xp: 'desc' }, { labsDone: 'desc' }],
    });
    for (let i = 0; i < rows.length; i++) {
      await prisma.monthlyScore.update({ where: { id: rows[i].id }, data: { rank: i + 1 } });
    }
  }
  console.log(`  ✓ submissions + ${monthlyRows.length} monthly rows`);
}

async function main() {
  console.log(`CyberQuest 365 — seeding ${YEAR}…`);
  const labs = await seedLabs();
  const users = await seedUsers();
  await seedSubmissions(users, labs);
  console.log('✓ Seed 2027 complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
