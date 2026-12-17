/**
 * Vitest setup — load env for tests
 */
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
dotenv.config();
dotenv.config({ path: fileURLToPath(new URL('../../../../.env', import.meta.url)) });

process.env.NODE_ENV = process.env.NODE_ENV || 'test';
process.env.JWT_ACCESS_SECRET =
  process.env.JWT_ACCESS_SECRET || 'test_access_secret_min_32_chars_long!!';
process.env.JWT_REFRESH_SECRET =
  process.env.JWT_REFRESH_SECRET || 'test_refresh_secret_min_32_chars_long!';
process.env.DATABASE_URL =
  process.env.DATABASE_URL ||
  'postgresql://cq365:cq365_secret@localhost:5432/cyberquest365?schema=public';
process.env.CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';
process.env.COOKIE_SECURE = 'false';
