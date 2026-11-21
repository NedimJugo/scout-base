import cookie from '@fastify/cookie';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { env } from './config/env.js';
import { sendError } from './lib/errors.js';
import { achievementRoutes } from './routes/achievements.routes.js';
import { activityRoutes } from './routes/activities.routes.js';
import { adminRoutes } from './routes/admin.routes.js';
import { authRoutes } from './routes/auth.routes.js';
import { catalogRoutes } from './routes/catalogs.routes.js';
import { dashboardRoutes } from './routes/dashboard.routes.js';
import { feeRoutes } from './routes/fees.routes.js';
import { importRoutes } from './routes/import.routes.js';
import { memberRoutes } from './routes/members.routes.js';
import { reportRoutes } from './routes/reports.routes.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: env.NODE_ENV === 'development',
  });

  await app.register(cors, {
    origin: env.CORS_ORIGIN.split(',').map((o) => o.trim()),
    credentials: true,
  });

  await app.register(cookie);
  await app.register(jwt, {
    secret: env.JWT_SECRET,
  });
  await app.register(multipart, {
    limits: { fileSize: 15 * 1024 * 1024 }, // 15 MB
  });

  app.setErrorHandler((error, _request, reply) => {
    return sendError(reply, error);
  });

  app.get('/api/health', async () => ({
    status: 'ok',
    service: 'scout-base-api',
    timestamp: new Date().toISOString(),
  }));

  await app.register(authRoutes, { prefix: '/api/auth' });
  await app.register(dashboardRoutes, { prefix: '/api' });
  await app.register(memberRoutes, { prefix: '/api/members' });
  await app.register(activityRoutes, { prefix: '/api/activities' });
  await app.register(achievementRoutes, { prefix: '/api/achievements' });
  await app.register(feeRoutes, { prefix: '/api/fees' });
  await app.register(catalogRoutes, { prefix: '/api/catalogs' });
  await app.register(reportRoutes, { prefix: '/api/reports' });
  await app.register(importRoutes, { prefix: '/api/import' });
  await app.register(adminRoutes, { prefix: '/api/admin' });

  return app;
}
