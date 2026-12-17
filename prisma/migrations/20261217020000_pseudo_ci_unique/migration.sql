-- Enforce case-insensitive pseudo uniqueness (Prisma cannot express expression indexes in schema.prisma).
-- Fails if case-variant duplicates already exist; resolve them before deploying.
CREATE UNIQUE INDEX IF NOT EXISTS "users_pseudo_lower_key" ON "users" (LOWER("pseudo"));
