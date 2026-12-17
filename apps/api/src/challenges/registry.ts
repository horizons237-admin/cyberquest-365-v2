import type { ChallengeTemplate } from './types.js';
import { recon } from './templates/recon.js';
import { clientAuth } from './templates/clientAuth.js';
import { tampering } from './templates/tampering.js';
import { idor } from './templates/idor.js';
import { sessionTampering } from './templates/session.js';
import { pathTraversal } from './templates/pathTraversal.js';
import { sqli } from './templates/sqli.js';
import { xss } from './templates/xss.js';

export const TEMPLATES: Record<string, ChallengeTemplate> = Object.fromEntries(
  [recon, clientAuth, tampering, idor, sessionTampering, pathTraversal, sqli, xss].map((t) => [t.id, t])
);

export function getTemplate(id: string | null | undefined): ChallengeTemplate | null {
  return (id && TEMPLATES[id]) || null;
}

/**
 * Challenge calendar, keyed by "month-day". Each week cycles through the same skills with
 * harder variants: week 1 = variant 0 … last days = variant 3. Unscheduled days have no
 * playable challenge yet.
 */
const JANUARY_ORDER = ['recon', 'client-auth', 'tampering', 'idor', 'session', 'path-traversal', 'sqli', 'xss'];

export const SCHEDULE: Record<string, [templateId: string, variant: number]> = {};
for (let day = 1; day <= 31; day++) {
  const week = Math.floor((day - 1) / 8);
  // Days 25–31 play the hardest variant of every skill except recon (7 days, 7 skills).
  const order = week < 3 ? JANUARY_ORDER : JANUARY_ORDER.slice(1);
  SCHEDULE[`1-${day}`] = [order[(day - 1) % 8 % order.length], Math.min(week, 3)];
}

export function scheduledChallenge(month: number, day: number): { template: ChallengeTemplate; variant: number } | null {
  const entry = SCHEDULE[`${month}-${day}`];
  const template = entry && getTemplate(entry[0]);
  return template ? { template, variant: entry[1] } : null;
}
