import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import { prisma } from './lib/prisma.js';
import { commitExcelImport } from './services/excel-import.service.js';
import { buildSampleWorkbook } from './dev/sample-workbook.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
for (const candidate of [
  path.resolve(__dirname, '../.env'),
  path.resolve(__dirname, '../../../.env'),
]) {
  if (fs.existsSync(candidate)) {
    dotenv.config({ path: candidate });
  }
}

async function seed() {
  console.log('Running Scout Base seed...');

  // 1. Default Units
  const units = [
    { name: 'Zvjezdice', minAge: 4, maxAge: 6, color: '#D4A017', icon: 'star' },
    { name: 'Orlovi', minAge: 7, maxAge: 11, color: '#8C5327', icon: 'bird' },
    { name: 'Lastavice', minAge: 12, maxAge: 14, color: '#2F6F73', icon: 'feather' },
    { name: 'Vidre', minAge: 15, maxAge: 18, color: '#1F3D2B', icon: 'waves' },
  ];
  const unitRecords = new Map<string, string>();
  for (const u of units) {
    const rec = await prisma.unit.upsert({ where: { name: u.name }, update: {}, create: u });
    unitRecords.set(u.name, rec.id);
  }

  // 2. Activity Types
  const activityTypes = [
    { name: 'Takmičenje', color: '#C2562B', icon: 'trophy' },
    { name: 'Logorovanje', color: '#1F3D2B', icon: 'tent' },
    { name: 'Izlet', color: '#6B7F4E', icon: 'mountain' },
    { name: 'Akcija', color: '#8C5327', icon: 'compass' },
    { name: 'Sastanak', color: '#2F6F73', icon: 'users' },
    { name: 'Edukacija', color: '#B5832A', icon: 'book' },
  ];
  for (const t of activityTypes) {
    await prisma.activityType.upsert({ where: { name: t.name }, update: {}, create: t });
  }

  // 3. Default Roles
  const roles = [
    { name: 'Predvodnik/ca', isUniqueActive: false },
    { name: 'Vodnik/ca', isUniqueActive: false },
    { name: 'Načelnik/ca čete', isUniqueActive: false },
    { name: 'Načelnik/ca', isUniqueActive: true },
    { name: 'Starješina', isUniqueActive: true },
    { name: 'Sekretar/ica', isUniqueActive: true },
  ];
  for (const r of roles) {
    await prisma.role.upsert({ where: { name: r.name }, update: {}, create: r });
  }

  // 4. Default Users (Admin + Demo accounts for each role)
  const adminEmail = process.env.SEED_ADMIN_EMAIL || 'admin@scoutbase.ba';
  const adminPassword = process.env.SEED_ADMIN_PASSWORD || 'ScoutAdmin2026!';
  const adminHash = await bcrypt.hash(adminPassword, 10);

  const adminUser = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash: adminHash,
      firstName: 'Admin',
      lastName: 'Odreda',
      role: 'ADMIN',
      active: true,
    },
  });

  const demoPass = await bcrypt.hash('Scout2026!', 10);
  await prisma.user.upsert({
    where: { email: 'starjesina@scoutbase.ba' },
    update: {},
    create: {
      email: 'starjesina@scoutbase.ba',
      passwordHash: demoPass,
      firstName: 'Selma',
      lastName: 'Karić',
      role: 'TROOP_LEADER',
      active: true,
    },
  });

  await prisma.user.upsert({
    where: { email: 'vidre@scoutbase.ba' },
    update: {},
    create: {
      email: 'vidre@scoutbase.ba',
      passwordHash: demoPass,
      firstName: 'Lejla',
      lastName: 'Mujić',
      role: 'UNIT_LEADER',
      unitId: unitRecords.get('Vidre') ?? null,
      active: true,
    },
  });

  await prisma.user.upsert({
    where: { email: 'pregled@scoutbase.ba' },
    update: {},
    create: {
      email: 'pregled@scoutbase.ba',
      passwordHash: demoPass,
      firstName: 'Gost',
      lastName: 'Odreda',
      role: 'READ_ONLY',
      active: true,
    },
  });

  // 5. Auto-import Scout_Base.xlsx if present and members table is empty
  const existingCount = await prisma.member.count();
  if (existingCount === 0) {
    const xlsxCandidates = [
      path.resolve(process.cwd(), '../../data/Scout_Base.xlsx'),
      path.resolve(process.cwd(), 'data/Scout_Base.xlsx'),
      '/app/data/Scout_Base.xlsx',
    ];
    const xlsxPath = xlsxCandidates.find((p) => fs.existsSync(p));
    if (xlsxPath) {
      console.log(`Found ${xlsxPath}, running the initial import...`);
    } else {
      console.log('No Scout_Base.xlsx in data/, importing synthetic demo data.');
    }
    const buf = xlsxPath ? fs.readFileSync(xlsxPath) : await buildSampleWorkbook();
    const summary = await commitExcelImport(buf, adminUser.id);
    console.log('Import summary:', JSON.stringify(summary.counts, null, 2));
  } else {
    console.log(`Database already has ${existingCount} members, skipping the initial Excel import.`);
  }

  console.log('Seed finished. Admin login:', adminEmail);
}

seed()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
