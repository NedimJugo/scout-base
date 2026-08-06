import type { UserRole } from '@scout-base/shared';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AppError } from './errors.js';

export interface AuthUser {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: UserRole;
  unitId: string | null;
}

declare module '@fastify/jwt' {
  interface FastifyJWT {
    payload: AuthUser;
    user: AuthUser;
  }
}

export const AUTH_COOKIE_NAME = 'scout_base_token';

export async function authenticate(request: FastifyRequest, _reply: FastifyReply): Promise<void> {
  try {
    const tokenFromCookie = request.cookies[AUTH_COOKIE_NAME];
    const authHeader = request.headers.authorization;
    const token =
      tokenFromCookie ?? (authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined);

    if (!token) {
      throw new AppError(401, 'Prijava je obavezna za pristup ovom resursu.', 'UNAUTHORIZED');
    }

    const decoded = await request.server.jwt.verify<AuthUser>(token);
    request.user = decoded;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(401, 'Sesija je istekla ili nije validna. Prijavite se ponovo.', 'UNAUTHORIZED');
  }
}

export function requireRoles(...allowed: UserRole[]) {
  return async (request: FastifyRequest, reply: FastifyReply): Promise<void> => {
    await authenticate(request, reply);
    if (!allowed.includes(request.user.role)) {
      throw new AppError(
        403,
        'Nemate dovoljno ovlaštenja za ovu radnju.',
        'FORBIDDEN'
      );
    }
  };
}
