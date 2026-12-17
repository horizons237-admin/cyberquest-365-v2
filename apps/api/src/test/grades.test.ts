import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../index.js';
import { GRADES, GRADE_SHARE, gradeFromXp, xpToNextGrade } from '../utils/grades.js';
import { generateLabs2027 } from '../utils/labs2027.js';
import { runSeasonResetIfDue, SEASON_START } from '../utils/season.js';
import { prisma } from '../config/prisma.js';

describe('Grades (one per month)', () => {
  it('starts at Novice; each later grade needs 90% of the XP available up to the previous month', () => {
    const labs = generateLabs2027();
    let cumulative = 0;
    const expected: number[] = [0];
    for (let month = 1; month <= 11; month++) {
      cumulative += labs.filter((l) => l.month === month).reduce((s, l) => s + l.xp, 0);
      expected.push(Math.floor((cumulative * GRADE_SHARE) / 100) * 100);
    }
    expect(GRADES.map((g) => g.month)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
    expect(GRADES.map((g) => g.minXp)).toEqual(expected);
  });

  it('maps XP to grades at the boundaries once the season has started', () => {
    const season = new Date('2027-03-01T12:00:00Z');
    expect(gradeFromXp(0, season).id).toBe('novice');
    expect(gradeFromXp(4099, season).id).toBe('novice');
    expect(gradeFromXp(4100, season).id).toBe('initie');
    expect(gradeFromXp(21499, season).id).toBe('analyste');
    expect(gradeFromXp(21500, season).id).toBe('chasseur');
    expect(gradeFromXp(103099, season).id).toBe('maitre');
    expect(gradeFromXp(103100, season).id).toBe('legende');
    expect(xpToNextGrade(4000, season)).toBe(100);
    expect(xpToNextGrade(200000, season)).toBeNull();
  });

  it('everyone is unranked during the December 2026 test phase', () => {
    const test = new Date('2026-12-20T12:00:00Z');
    expect(gradeFromXp(0, test).id).toBe('unranked');
    expect(gradeFromXp(150000, test).id).toBe('unranked');
    expect(xpToNextGrade(0, test)).toBeNull();
    expect(gradeFromXp(0, new Date('2027-01-01T00:00:00Z')).id).toBe('novice');
  });

  it('GET /api/grades exposes the ladder publicly', async () => {
    const res = await request(app).get('/api/grades').expect(200);
    expect(res.body.grades).toHaveLength(12);
    expect(res.body.grades[1]).toMatchObject({ id: 'initie', month: 2, minXp: 4100, maxXp: 8499 });
    expect(res.body.grades[11]).toMatchObject({ id: 'legende', month: 12, minXp: 103100, maxXp: null });
    expect(res.body.season).toMatchObject({ start: '2027-01-01T00:00:00.000Z', resetAt: '2026-12-31T23:59:00.000Z' });
  });
});

describe('Season reset', () => {
  it('does nothing before the reset time', async () => {
    const before = await prisma.lab.count();
    expect(await runSeasonResetIfDue(new Date('2026-12-31T23:58:59Z'))).toBe(false);
    expect(await prisma.lab.count()).toBe(before);
  });

  it('never runs twice', async () => {
    const key = `season-reset:${SEASON_START.toISOString().replace('.000Z', 'Z')}`;
    const existing = await prisma.appState.findUnique({ where: { key } });
    if (!existing) await prisma.appState.create({ data: { key, value: 'test' } });
    try {
      const subs = await prisma.submission.count();
      expect(await runSeasonResetIfDue(new Date('2027-01-01T00:00:00Z'))).toBe(false);
      expect(await prisma.submission.count()).toBe(subs);
    } finally {
      if (!existing) await prisma.appState.delete({ where: { key } });
    }
  });

  it('GET /api/labs/today returns the next unlock for the countdown', async () => {
    const res = await request(app).get('/api/labs/today?lang=fr').expect(200);
    expect(res.body.season.start).toBe('2027-01-01T00:00:00.000Z');
    if (res.body.next) expect(new Date(res.body.next.unlockAt).getTime()).toBeGreaterThan(Date.now());
  });
});
