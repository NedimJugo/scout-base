import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
for (const candidate of [
  path.resolve(__dirname, '../../.env'),
  path.resolve(__dirname, '../../../../.env'),
]) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate });
  }
}

const envSchema = z.object({
  DATABASE_URL: z
    .string()
    .default('postgresql://scoutbase:scoutbase_secret@localhost:5432/scout_base?schema=public'),
  PORT: z.coerce.number().int().default(3001),
  HOST: z.string().default('0.0.0.0'),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  JWT_SECRET: z
    .string()
    .min(16)
    .default('scout-base-dev-jwt-secret-change-in-production-min-32-chars'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  TROOP_NAME: z.string().default('Odred izviđača — Scout Base'),
  TROOP_CITY: z.string().default('Mostar'),
  TROOP_ADDRESS: z.string().default('Maršala Tita bb, 88000 Mostar'),
});

export const env = envSchema.parse(process.env);
