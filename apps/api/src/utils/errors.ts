/**
 * API errors carry a machine code + i18n key for frontend translation (fr/en/de).
 */
import { Prisma } from '@prisma/client';

/** True when a DB unique constraint (incl. case-insensitive pseudo index) was violated. */
export function isUniqueViolation(e: unknown): boolean {
  return e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';
}

export class AppError extends Error {
  constructor(
    public statusCode: number,
    public code: string,
    /** i18n key, e.g. "error.unauthorized" */
    public messageKey: string,
    public details?: unknown
  ) {
    super(messageKey);
    this.name = 'AppError';
  }
}

export const Errors = {
  unauthorized: () => new AppError(401, 'UNAUTHORIZED', 'error.unauthorized'),
  forbidden: () => new AppError(403, 'FORBIDDEN', 'error.forbidden'),
  notFound: (resource = 'resource') =>
    new AppError(404, 'NOT_FOUND', 'error.notFound', { resource }),
  conflict: (key = 'error.conflict') => new AppError(409, 'CONFLICT', key),
  validation: (details?: unknown) =>
    new AppError(400, 'VALIDATION_ERROR', 'error.validation', details),
  badRequest: (key: string) => new AppError(400, 'BAD_REQUEST', key),
  invalidFlag: () =>
    new AppError(400, 'INVALID_FLAG', 'error.invalidFlag'),
  labLocked: () => new AppError(403, 'LAB_LOCKED', 'error.labLocked'),
  alreadySubmitted: () =>
    new AppError(409, 'ALREADY_SUBMITTED', 'error.alreadySubmitted'),
  rateLimited: () => new AppError(429, 'RATE_LIMITED', 'error.rateLimited'),
  internal: () => new AppError(500, 'INTERNAL', 'error.internal'),
};
