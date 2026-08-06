import bcrypt from 'bcryptjs';
import type { FastifyInstance } from 'fastify';
import { loginSchema } from '@scout-base/shared';
import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME, authenticate, type AuthUser } from '../lib/auth.js';
import { AppError } from '../lib/errors.js';
import { prisma } from '../lib/prisma.js';

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post('/login', async (request, reply) => {
    const body = loginSchema.parse(request.body);
    const user = await prisma.user.findUnique({
      where: { email: body.email },
      include: { unit: true },
    });

    if (!user || !user.active) {
      throw new AppError(401, 'Pogrešna email adresa ili lozinka.', 'INVALID_CREDENTIALS');
    }

    const ok = await bcrypt.compare(body.password, user.passwordHash);
    if (!ok) {
      throw new AppError(401, 'Pogrešna email adresa ili lozinka.', 'INVALID_CREDENTIALS');
    }

    const payload: AuthUser = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      role: user.role,
      unitId: user.unitId,
    };

    const token = app.jwt.sign(payload, { expiresIn: env.JWT_EXPIRES_IN });

    reply.setCookie(AUTH_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.COOKIE_SECURE,
      path: '/',
      maxAge: 60 * 60 * 24 * 7,
    });

    return reply.send({
      user: {
        ...payload,
        unitName: user.unit?.name ?? null,
      },
      token,
    });
  });

  app.post('/logout', async (_request, reply) => {
    reply.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
    return reply.send({ ok: true });
  });

  app.get('/me', { preHandler: [authenticate] }, async (request, reply) => {
    const user = await prisma.user.findUnique({
      where: { id: request.user.id },
      include: { unit: true },
    });
    if (!user || !user.active) {
      throw new AppError(401, 'Korisnički nalog nije aktivan.', 'UNAUTHORIZED');
    }
    return reply.send({
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
        unitId: user.unitId,
        unitName: user.unit?.name ?? null,
      },
    });
  });
}
