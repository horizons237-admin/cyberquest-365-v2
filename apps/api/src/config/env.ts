import { z } from 'zod';
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';

dotenv.config({ path: process.env.NODE_ENV === 'test' ? '.env.test' : '.env' });
// Workspace scripts run with cwd=apps/api; fall back to the monorepo root .env (does not override).
dotenv.config({ path: fileURLToPath(new URL('../../../../.env', import.meta.url)) });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES: z.string().default('15m'),
  JWT_REFRESH_EXPIRES: z.string().default('7d'),
  FLAG_SECRET: z.string().min(32).optional(),
  /** First day of the real season; before it the platform is in test phase (everyone "unranked"). */
  SEASON_START: z.string().datetime().default('2027-01-01T00:00:00Z'),
  /** When all test-phase progress is wiped and the quest calendar is rebuilt (runs once). */
  SEASON_RESET_AT: z.string().datetime().default('2026-12-31T23:59:00Z'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  COOKIE_SECURE: z
    .string()
    .transform((v) => v === 'true')
    .default(false),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
