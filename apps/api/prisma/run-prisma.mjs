import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(apiRoot, '../..');

// Load apps/api/.env first, then fallback to monorepo root .env
for (const candidate of [path.join(apiRoot, '.env'), path.join(repoRoot, '.env')]) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate });
  }
}

const args = process.argv.slice(2);
const result = spawnSync('npx', ['prisma', ...args], {
  cwd: apiRoot,
  stdio: 'inherit',
  shell: true,
  env: process.env,
});

process.exit(result.status ?? 1);
