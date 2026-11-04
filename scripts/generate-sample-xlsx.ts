import fs from 'node:fs';
import path from 'node:path';
import { buildSampleWorkbook } from '../apps/api/src/dev/sample-workbook.ts';

/**
 * Generates data/Scout_Base.xlsx with synthetic data (11 sheets).
 * The file is gitignored: real troop records never go into the repository.
 */
async function main() {
  const outDir = path.resolve(process.cwd(), 'data');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, 'Scout_Base.xlsx');
  if (fs.existsSync(outPath) && !process.argv.includes('--force')) {
    console.error(`${outPath} already exists. Run with --force to overwrite it with synthetic data.`);
    process.exit(1);
  }
  fs.writeFileSync(outPath, await buildSampleWorkbook());
  console.log(`Generated ${outPath} (synthetic data).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
