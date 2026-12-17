import type { Category } from '@prisma/client';

export type Lang = 'en' | 'fr';
export type L10n = Record<Lang, string>;

export interface VariantContent {
  title: L10n;
  /** Mission statement shown above the sandbox */
  brief: L10n;
  /** Progressive hints; each one revealed costs HINT_PENALTY points */
  hints: L10n[];
  /** Walk-through + fix, shown after solving or once the quest's day is over */
  solution: L10n;
}

export interface SandboxRequest {
  method: string;
  /** Path below the sandbox root, always starting with "/" */
  path: string;
  /** Query values, already URL-decoded once by Express (some challenges decode again on purpose) */
  query: Record<string, string>;
  body: Record<string, unknown>;
}

export interface SandboxResponse {
  status?: number;
  headers?: Record<string, string>;
  html?: string;
  json?: unknown;
  text?: string;
}

export interface ChallengeCtx {
  userId: string;
  labId: string;
  variant: number;
  /** The player's personal flag for this quest */
  flag: string;
  /** Deterministic per player+quest random integer in [0, n) — stable across requests */
  rand: (n: number, salt?: string) => number;
  /** Deterministic per player+quest hex string */
  token: (salt: string, length?: number) => string;
}

export interface ChallengeTemplate {
  id: string;
  category: Category;
  /** Shared theory for all variants (markdown-ish plain text) */
  theory: L10n;
  variants: VariantContent[];
  handle(req: SandboxRequest, ctx: ChallengeCtx): SandboxResponse;
}
