/**
 * Generates a synthetic Scout_Base.xlsx (11 sheets, same layout as the troop's original records).
 *
 * All data is randomly generated (deterministic seed); no row represents a real person.
 * It deliberately contains the same kinds of problems as the real file (status typos, an invalid phone,
 * "--" placeholders, nicknames, similar names) so the import has something to flag for manual review.
 */
import ExcelJS from 'exceljs';

/** Member with an invalid phone number (the import must flag it). */
export const SAMPLE_MALFORMED_PHONE = { name: 'Kenan Begović', phone: '061-555-12345' } as const;
/** Name in the ClanoviPO sheet that is only similar to an existing member (the import must not guess). */
export const SAMPLE_NEAR_MISS = { written: 'Amra Hadžiahmetović', existing: 'Amna Hadžiahmetović' } as const;

const REFERENCE_DATE = new Date(Date.UTC(2026, 10, 30));

const MALE_NAMES = [
  'Amar', 'Kenan', 'Tarik', 'Harun', 'Emir', 'Adnan', 'Mirza', 'Faruk', 'Edin', 'Haris', 'Benjamin',
  'Vedad', 'Eldar', 'Damir', 'Nermin', 'Armin', 'Dženan', 'Samir', 'Jasmin', 'Almir', 'Mustafa',
  'Ibrahim', 'Hamza', 'Omar', 'Ahmed', 'Kerim', 'Senad', 'Zlatan', 'Davud', 'Elvir', 'Anel', 'Rijad',
];
const FEMALE_NAMES = [
  'Amina', 'Lejla', 'Ajla', 'Emina', 'Selma', 'Merima', 'Dalila', 'Lamija', 'Naida', 'Aida', 'Esma',
  'Sara', 'Hana', 'Ilma', 'Alma', 'Belma', 'Maida', 'Melisa', 'Ema', 'Iman', 'Nermina', 'Jasmina',
  'Sabina', 'Lana', 'Asja', 'Dina', 'Elma', 'Ena', 'Nejla', 'Adna', 'Minela', 'Irma',
];
const SURNAMES = [
  'Begović', 'Hodžić', 'Mehmedović', 'Alić', 'Hasanović', 'Ibrahimović', 'Karić', 'Mujić', 'Omerović',
  'Salihović', 'Softić', 'Tahirović', 'Zukić', 'Bešlić', 'Ćosić', 'Dedić', 'Fazlić', 'Gušić',
  'Halilović', 'Jusić', 'Kadić', 'Mešić', 'Nuhić', 'Osmanović', 'Pašić', 'Ramić', 'Selimović',
  'Topić', 'Zahirović', 'Kurtović', 'Mahmutović', 'Brkić', 'Čaušević', 'Dizdarević', 'Efendić',
  'Hrustić', 'Lagumdžija', 'Smajić', 'Velagić', 'Žigić',
];

const ACTIVITY = 'Takmičenje Banovići';

/** Small deterministic PRNG (mulberry32) so the file is identical on every run. */
function createRandom(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface SampleMember {
  id: number;
  firstName: string;
  lastName: string;
  gender: 'Muški' | 'Ženski' | '';
  dateOfBirth: string;
  joinDate: string;
  phone: string;
  guardianName: string;
  guardianPhone: string;
  active: boolean;
  status: string;
  unit: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const iso = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`;

function ageText(dob: string): string {
  if (!dob) return '126 godina, 11 mjeseci i 0 dan/a';
  const [y, m, d] = dob.split('-').map(Number);
  let years = REFERENCE_DATE.getUTCFullYear() - y;
  let months = REFERENCE_DATE.getUTCMonth() + 1 - m;
  let days = REFERENCE_DATE.getUTCDate() - d;
  if (days < 0) {
    months -= 1;
    days += 30;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  return `${years} godina, ${months} mjeseci i ${days} dan/a`;
}

function buildMembers(rand: () => number): SampleMember[] {
  const pick = <T>(list: readonly T[]) => list[Math.floor(rand() * list.length)]!;
  const int = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1));
  const used = new Set<string>([SAMPLE_MALFORMED_PHONE.name, SAMPLE_NEAR_MISS.existing, SAMPLE_NEAR_MISS.written]);

  const mobile = (style: 'short' | 'long' | 'slash') => {
    const prefix = pick(['060', '061', '062', '063', '066']);
    if (style === 'slash') return `${prefix}/${int(100, 999)}/${int(1000, 9999)}`;
    return style === 'long' ? `${prefix}-${int(100, 999)}-${int(1000, 9999)}` : `${prefix}-${int(100, 999)}-${int(100, 999)}`;
  };
  const memberPhone = () => {
    const r = rand();
    if (r < 0.45) return mobile('short');
    if (r < 0.55) return mobile('long');
    if (r < 0.75) return '--';
    if (r < 0.78) return '-';
    return '';
  };

  const uniqueName = (gender: 'Muški' | 'Ženski', surname?: string) => {
    for (;;) {
      const first = pick(gender === 'Muški' ? MALE_NAMES : FEMALE_NAMES);
      const last = surname ?? pick(SURNAMES);
      const full = `${first} ${last}`;
      if (!used.has(full)) {
        used.add(full);
        return { first, last };
      }
    }
  };

  const groups = [
    { count: 40, unit: 'Vidre', status: 'Izvđač', years: [2008, 2011] },
    { count: 33, unit: 'Lastavice', status: 'Ml. izviđač', years: [2012, 2014] },
    { count: 6, unit: 'Orlovi', status: 'Poletarci i pcelice', years: [2016, 2019] },
    { count: 19, unit: '--', status: 'Brđanin', years: [2001, 2007] },
  ] as const;

  const members: SampleMember[] = [];
  let id = 1;
  // Sibling groups sharing a parent (same phone number -> one guardian record).
  let siblingOf: SampleMember | null = null;

  for (const group of groups) {
    for (let i = 0; i < group.count; i++) {
      const gender: 'Muški' | 'Ženski' = rand() < 0.5 ? 'Muški' : 'Ženski';
      const isChild = group.unit !== '--';
      const sibling = isChild && siblingOf && i % 9 === 4 ? siblingOf : null;
      const { first, last } = uniqueName(gender, sibling?.lastName);
      const year = int(group.years[0], group.years[1]);
      const dob = isChild && i === group.count - 1 && group.unit === 'Lastavice' ? '' : iso(year, int(1, 12), int(1, 28));
      const joined = rand() < 0.35 ? iso(int(Math.max(year + 5, 2015), 2025), int(1, 12), int(1, 28)) : '';

      let guardianName = '';
      let guardianPhone = '';
      if (sibling) {
        guardianName = sibling.guardianName;
        guardianPhone = sibling.guardianPhone;
      } else if (isChild) {
        const parentGender: 'Muški' | 'Ženski' = rand() < 0.6 ? 'Ženski' : 'Muški';
        const parentFirst = pick(parentGender === 'Muški' ? MALE_NAMES : FEMALE_NAMES);
        const r = rand();
        guardianName = r < 0.15 ? parentFirst : `${parentFirst} ${last}`;
        guardianPhone = rand() < 0.85 ? mobile(rand() < 0.1 ? 'long' : 'short') : pick(['--', '-', '']);
      }

      const member: SampleMember = {
        id: id++,
        firstName: first,
        lastName: last,
        gender,
        dateOfBirth: dob,
        joinDate: joined,
        phone: memberPhone(),
        guardianName,
        guardianPhone,
        active: rand() < 0.85,
        status: group.unit === 'Vidre' && i % 8 === 0 ? 'Izviđač' : group.status,
        unit: group.unit,
      };
      members.push(member);
      if (isChild && /\d/.test(guardianPhone) && i % 9 === 0) siblingOf = member;
    }
  }

  // Former members, leaders and award recipients: no date of birth, status or unit.
  for (let i = 0; i < 42; i++) {
    const gender: 'Muški' | 'Ženski' = rand() < 0.5 ? 'Muški' : 'Ženski';
    const { first, last } = uniqueName(gender);
    members.push({
      id: id++,
      firstName: first,
      lastName: last,
      gender: i === 7 ? '' : gender,
      dateOfBirth: '',
      joinDate: '',
      phone: i < 6 ? mobile('long') : '',
      guardianName: '',
      guardianPhone: '',
      active: i % 3 !== 0,
      status: '',
      unit: '',
    });
  }

  // Edge cases the import has to recognise.
  const vidre = members.filter((m) => m.unit === 'Vidre');
  Object.assign(vidre[5]!, {
    firstName: SAMPLE_MALFORMED_PHONE.name.split(' ')[0],
    lastName: SAMPLE_MALFORMED_PHONE.name.split(' ')[1],
    gender: 'Muški',
    phone: SAMPLE_MALFORMED_PHONE.phone,
  });
  const lastavice = members.filter((m) => m.unit === 'Lastavice');
  Object.assign(lastavice[3]!, {
    firstName: SAMPLE_NEAR_MISS.existing.split(' ')[0],
    lastName: SAMPLE_NEAR_MISS.existing.split(' ')[1],
    gender: 'Ženski',
  });
  const adults = members.filter((m) => m.unit === '');
  Object.assign(adults[1]!, { firstName: 'Mirsad', lastName: 'Delić - Mido', gender: 'Muški' });
  Object.assign(adults[2]!, { guardianPhone: '060/100/2003' });

  return members;
}

const fullName = (m: SampleMember) => `${m.firstName} ${m.lastName}`;
const quote = (value: string) => (/[",]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

function buildSheets(): Array<[string, string[][]]> {
  const rand = createRandom(20260412);
  const members = buildMembers(rand);
  const vidre = members.filter((m) => m.unit === 'Vidre' && m.active);
  const lastavice = members.filter((m) => m.unit === 'Lastavice' && m.dateOfBirth);
  const orlovi = members.filter((m) => m.unit === 'Orlovi');
  const adults = members.filter((m) => m.unit === '');

  const clanovi: string[][] = [
    ['ID', 'Ime', 'Prezime', 'Spol', 'Datum rođenja', 'Datum učlanjena', 'Godine', 'Kontakt broj', 'Ime roditelja', 'Kontakt roditelja', 'Aktivan', 'Status', 'Vod', 'Rola', 'Clanarina'],
    ...members.map((m) => [
      String(m.id), m.firstName, m.lastName, m.gender, m.dateOfBirth, m.joinDate, ageText(m.dateOfBirth),
      m.phone, m.guardianName, m.guardianPhone, m.active ? 'DA' : 'NE', m.status, m.unit, '', '',
    ]),
  ];

  const clanoviPo: string[][] = [
    ['Ime', 'Priznjanje/Odlikovanje'],
    [fullName(adults[0]!), 'Srebrni javorov list (2008-12-06), Zlatni javorov list (2021-04-06), Plaketa za poseban angažman (2024-11-25)'],
    [fullName(adults[1]!), 'Izviđač vitez (1984-11-01), Srebrni javorov list (1990-11-01), Zlatni javorov list (2000-11-01)'],
    ...adults.slice(3, 9).map((m) => [fullName(m), 'Izviđač vitez (1972-11-01)']),
    ...adults.slice(9, 13).map((m, i) => [fullName(m), `Srebrni javorov list (${2010 + i * 3}-04-18)`]),
    ...adults.slice(13, 16).map((m) => [fullName(m), 'Plaketa za životno djelo (2024-11-25)']),
    ['Mirsad Delić - Mido', 'Plaketa za poseban angažman (2024-11-25)'],
    ['Safet Kurtović', 'Plaketa za životno djelo - posthumno (2024-11-25)'],
    [SAMPLE_NEAR_MISS.written, 'Srebrni javorov list (2021-04-06)'],
  ];

  const clanoviLzv: string[][] = [
    ['Ime', 'ListaLZV'],
    ...vidre.slice(0, 12).map((m) => [fullName(m), 'Prva zvijezda  (2023-11-25), Druga zvijezda  (2024-11-25)']),
    ...vidre.slice(12, 20).map((m) => [fullName(m), 'Prva zvijezda  (2024-11-25)']),
    [fullName(vidre[20]!), 'Prva zvijezda  (2020-11-25), Druga zvijezda  (2021-11-25), Treća zvijezda  (2023-11-25)'],
    ...lastavice.slice(0, 4).map((m) => [fullName(m), 'Treći let (2024-11-25)']),
    ...orlovi.slice(0, 2).map((m) => [fullName(m), 'Prvi let (2024-11-25)']),
    [fullName(vidre[21]!), 'Izviđač vitez (2024-11-25)'],
  ];

  return [
    ['Clanovi', clanovi],
    ['Aktivnosti', [['ID', 'Aktivnost ', 'Datum'], ['1', ACTIVITY, '2024-08-30'], ['2', 'Takmičenje Vareš', '2024-09-07']]],
    ['Role', [['ID', 'Naziv'], ['1', 'Predvodnik/ca'], ['2', 'Vodnik/ca'], ['3', 'Načelnik/ca čete'], ['4', 'Načelnik/ca'], ['5', 'Starješina'], ['6', 'Sekretar/ica']]],
    ['ArhivaFunkcija', [['Ime', 'Funkcije']]],
    ['ClanoviAktivnosti', [['Ime', 'Aktivnosti'], ...vidre.slice(0, 10).map((m) => [fullName(m), ACTIVITY])]],
    ['ClanoviVjestarstva', [
      ['Ime', 'Vjestarstva'],
      [fullName(members.find((m) => m.unit === '--')!), 'Plivač (2024-08-06), Izletnik (2024-08-07)'],
      [fullName(vidre[1]!), 'Čvorolog (2024-03-24)'],
    ]],
    ['PriznanjaOdlikovanja', [['ID', 'Naziv'], ['1', 'Srebrni javorov list'], ['2', 'Zlatni javorov list'], ['3', 'Izviđač vitez'], ['4', 'Plaketa za životno djelo'], ['5', 'Plaketa za životno djelo - posthumno'], ['6', 'Plaketa za poseban angažman']]],
    ['ClanoviPO', clanoviPo],
    ['Vještarstva', [['ID', 'Naziv'], ['1', 'Plivač'], ['2', 'Kurir'], ['3', 'Graničar'], ['4', 'Izletnik'], ['5', 'Astronaut'], ['6', 'Ilegalac'], ['7', 'Čvorolog']]],
    ['LZV', [['ID', 'Naziv'], ['1', 'Prvi let'], ['2', 'Drugi let'], ['3', 'Treći let'], ['4', 'Prva zvijezda '], ['5', 'Druga zvijezda '], ['6', 'Treća zvijezda '], ['7', 'Izviđač vitez']]],
    ['ClanoviLZV', clanoviLzv],
  ];
}

/** Returns the synthetic Scout_Base.xlsx as a Buffer. */
export async function buildSampleWorkbook(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  for (const [sheetName, rows] of buildSheets()) {
    const ws = wb.addWorksheet(sheetName);
    for (const row of rows) ws.addRow(row);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

/** CSV view of a single sheet (handy for inspecting the generated data). */
export function sampleSheetAsCsv(sheetName: string): string {
  const sheet = buildSheets().find(([name]) => name === sheetName);
  return sheet ? sheet[1].map((row) => row.map(quote).join(',')).join('\n') : '';
}
