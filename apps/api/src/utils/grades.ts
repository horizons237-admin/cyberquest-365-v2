/**
 * CyberQuest 365 grades — one per month.
 * Everyone starts as Novice in January. The grade for month m (m >= 2) requires 90% of all XP
 * available from the quests of January..month m-1 (rounded down to 100), so a strong player holds
 * the grade of the current month and becomes CQ365 Legend for December.
 * Thresholds are checked against the quest generator in grades.test.ts.
 */

import { isTestPhase } from './season.js';

export const GRADE_SHARE = 0.9;

export type GradeId =
  | 'unranked'
  | 'novice'
  | 'initie'
  | 'apprenti'
  | 'analyste'
  | 'chasseur'
  | 'pentester'
  | 'hacker'
  | 'redteamer'
  | 'expert'
  | 'architecte'
  | 'maitre'
  | 'legende';

export interface Grade {
  id: GradeId;
  /** Month (1..12) in which a player on track holds this grade */
  month: number;
  minXp: number;
  maxXp: number | null;
  /** i18n key — frontend translates */
  labelKey: string;
}

const LADDER: [GradeId, number, number][] = [
  ['novice', 1, 0],
  ['initie', 2, 4100],
  ['apprenti', 3, 8500],
  ['analyste', 4, 14400],
  ['chasseur', 5, 21500],
  ['pentester', 6, 29900],
  ['hacker', 7, 38800],
  ['redteamer', 8, 49600],
  ['expert', 9, 61300],
  ['architecte', 10, 73500],
  ['maitre', 11, 88100],
  ['legende', 12, 103100],
];

export const GRADES: Grade[] = LADDER.map(([id, month, minXp], i) => ({
  id,
  month,
  minXp,
  maxXp: i + 1 < LADDER.length ? LADDER[i + 1][2] - 1 : null,
  labelKey: `grade.${id}`,
}));

/** Everyone during the test phase (before the season starts); not part of the ladder. */
export const UNRANKED: Grade = { id: 'unranked', month: 0, minXp: 0, maxXp: null, labelKey: 'grade.unranked' };

export function gradeFromXp(xp: number, now = new Date()): Grade {
  if (isTestPhase(now)) return UNRANKED;
  for (let i = GRADES.length - 1; i >= 0; i--) {
    if (xp >= GRADES[i].minXp) return GRADES[i];
  }
  return GRADES[0];
}

export function xpToNextGrade(xp: number, now = new Date()): number | null {
  if (isTestPhase(now)) return null;
  const current = gradeFromXp(xp, now);
  const idx = GRADES.findIndex((g) => g.id === current.id);
  const next = GRADES[idx + 1];
  if (!next) return null;
  return next.minXp - xp;
}
