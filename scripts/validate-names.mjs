import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const regionsDir = path.join(__dirname, '..', 'src', 'data', 'regions');

const ALLOWED_VIBES = new Set([
  'Nature',
  'Celestial',
  'Classic',
  'Virtue',
  'Mythology',
  'Royal',
  'Modern',
  'Water',
  'Light',
  'Strength',
  'Joy',
  'Botanical',
]);

const ALLOWED_GENDERS = new Set(['g', 'b', 'u']);

// Must match slugify() in src/data/names.ts: names with the same slug share one app ID,
// so they count as the same name (e.g. "Sofia" and "Sofía").
function slugify(input) {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const files = fs.readdirSync(regionsDir).filter((f) => f.endsWith('.ts')).sort();

let totalRaw = 0;
const globalSeen = new Map();
const genderCounts = { g: 0, b: 0, u: 0 };
const origins = new Set();
const issues = [];

for (const file of files) {
  const fullPath = path.join(regionsDir, file);
  let arr;
  try {
    const mod = await import(pathToFileURL(fullPath).href);
    arr = Object.values(mod).find((val) => Array.isArray(val));
  } catch (err) {
    issues.push(`${file}: import error — ${err instanceof Error ? err.message : String(err)}`);
    continue;
  }

  if (!Array.isArray(arr)) {
    issues.push(`${file}: did not export an array`);
    continue;
  }

  const localSeen = new Set();
  let fileG = 0;
  let fileB = 0;
  let fileU = 0;

  for (let i = 0; i < arr.length; i++) {
    const row = arr[i];
    if (!Array.isArray(row) || row.length !== 6) {
      issues.push(`${file}[${i}]: expected 6-tuple`);
      continue;
    }
    const [name, gender, origin, meaning, pron, vibes] = row;
    if (!name || typeof name !== 'string') issues.push(`${file}[${i}]: invalid name`);
    if (!ALLOWED_GENDERS.has(gender)) issues.push(`${file}[${i}] (${name}): invalid gender "${gender}"`);
    if (!origin || typeof origin !== 'string') issues.push(`${file}[${i}] (${name}): invalid origin`);
    if (!meaning || typeof meaning !== 'string' || meaning.trim().length < 3) {
      issues.push(`${file}[${i}] (${name}): invalid meaning "${meaning}"`);
    }
    if (!pron || typeof pron !== 'string') issues.push(`${file}[${i}] (${name}): invalid pronunciation`);
    if (!Array.isArray(vibes) || vibes.length === 0 || vibes.length > 3) {
      issues.push(`${file}[${i}] (${name}): invalid vibes array`);
    } else {
      for (const v of vibes) {
        if (!ALLOWED_VIBES.has(v)) issues.push(`${file}[${i}] (${name}): invalid vibe "${v}"`);
      }
    }

    const key = typeof name === 'string' ? slugify(name.trim()) : '';
    if (!key) {
      issues.push(`${file}[${i}]: name "${name}" has no usable letters`);
    } else if (localSeen.has(key)) {
      issues.push(`${file}[${i}]: duplicate within file "${name}"`);
    } else if (globalSeen.has(key)) {
      const first = globalSeen.get(key);
      issues.push(`${file}[${i}]: duplicate name "${name}" (already listed as "${first.name}" in ${first.file})`);
    }
    localSeen.add(key);

    if (key && !globalSeen.has(key)) {
      globalSeen.set(key, { file, name });
    }

    if (gender === 'g') {
      fileG++;
      genderCounts.g++;
    } else if (gender === 'b') {
      fileB++;
      genderCounts.b++;
    } else if (gender === 'u') {
      fileU++;
      genderCounts.u++;
    }

    if (typeof origin === 'string') {
      for (const part of origin.split('·')) origins.add(part.trim());
    }
    totalRaw++;
  }

  console.log(
    `${file.padEnd(36)} total=${String(arr.length).padStart(3)}  G=${String(fileG).padStart(3)}  B=${String(fileB).padStart(3)}  U=${String(fileU).padStart(2)}`,
  );
}

console.log('─'.repeat(68));
console.log(
  `Total raw tuples: ${totalRaw} | Unique names: ${globalSeen.size} | Distinct origins: ${origins.size}`,
);
console.log(`Gender raw totals: Girl=${genderCounts.g}, Boy=${genderCounts.b}, Unisex=${genderCounts.u}`);

if (issues.length > 0) {
  console.error(`\nFound ${issues.length} issue(s):`);
  for (const issue of issues.slice(0, 40)) {
    console.error(`  - ${issue}`);
  }
  process.exit(1);
} else {
  console.log('\n✅ All name files passed strict schema validation!');
}
