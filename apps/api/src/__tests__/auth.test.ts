import { describe, expect, it } from 'vitest';
import { buildApp } from '../app.js';

describe('Fastify API Health & Auth Guard', () => {
  it('returns 200 on /api/health and 401 on protected routes without token', async () => {
    const app = await buildApp();

    const healthRes = await app.inject({ method: 'GET', url: '/api/health' });
    expect(healthRes.statusCode).toBe(200);
    expect(healthRes.json().status).toBe('ok');

    const membersRes = await app.inject({ method: 'GET', url: '/api/members' });
    expect(membersRes.statusCode).toBe(401);
    expect(membersRes.json().code).toBe('UNAUTHORIZED');

    // Validation error on bad login payload returns Bosnian fieldErrors
    const badLogin = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: { email: 'not-an-email', password: '123' },
    });
    expect(badLogin.statusCode).toBe(400);
    expect(badLogin.json().fieldErrors.email).toBeDefined();

    await app.close();
  });
});
