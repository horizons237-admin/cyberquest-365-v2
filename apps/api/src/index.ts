import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { errorHandler } from './middleware/errorHandler.js';
import authRoutes from './routes/auth.js';
import labsRoutes from './routes/labs.js';
import meRoutes from './routes/me.js';
import leaderboardRoutes from './routes/leaderboard.js';
import adminRoutes from './routes/admin.js';
import friendsRoutes from './routes/friends.js';
import { meAvatarRouter, avatarsRouter } from './routes/avatars.js';
import { startCrons } from './cron/index.js';
import { GRADES } from './utils/grades.js';
import { seasonInfo } from './utils/season.js';
import sandboxRoutes from './routes/sandbox.js';

const app = express();

app.use(helmet());
app.use(
  cors({
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  })
);
app.use(express.json({ limit: '32kb' }));
app.use(cookieParser());
app.use(
  pinoHttp({
    logger,
    autoLogging: env.NODE_ENV !== 'test',
  })
);

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', messageKey: 'error.rateLimited' } },
});
app.use(globalLimiter);

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', messageKey: 'error.rateLimited' } },
});

const submitLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', messageKey: 'error.rateLimited' } },
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'CyberQuest 365 API', ts: new Date().toISOString() });
});

app.get('/api/grades', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ grades: GRADES, season: seasonInfo() });
});

app.use('/api/auth', authLimiter, authRoutes);
// Limiter must run before the labs router, which handles /submit itself.
app.use('/api/labs/:id/submit', submitLimiter);
app.use('/api/labs/:id/hints', submitLimiter);
app.use('/api/labs', labsRoutes);
app.use('/api/me/avatar', meAvatarRouter);
app.use('/api/me', meRoutes);
app.use('/api/avatars', avatarsRouter);
app.use('/api/sandbox/:token', sandboxRoutes);
app.use('/api/friends', friendsRoutes);
app.use('/api/leaderboard', leaderboardRoutes);
app.use('/api/admin', adminRoutes);

app.use((_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', messageKey: 'error.notFound' } });
});

app.use(errorHandler);

if (process.env.NODE_ENV !== 'test') {
  startCrons();
  app.listen(env.PORT, () => {
    logger.info(`CyberQuest 365 API listening on :${env.PORT}`);
  });
}

export default app;
