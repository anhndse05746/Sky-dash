import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { extname, join, relative } from 'node:path';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';

const DIST = 'dist';
const BUDGET_PATH = 'bundle-budget.json';
const EXTENSIONS = new Set(['.js', '.css', '.html']);

const budget = JSON.parse(readFileSync(BUDGET_PATH, 'utf8'));
const jsGzipBudgetBytes = budget.jsGzipBudgetBytes;

if (!Number.isInteger(jsGzipBudgetBytes) || jsGzipBudgetBytes <= 0) {
  console.error(`${BUDGET_PATH} needs a positive integer jsGzipBudgetBytes.`);
  process.exit(1);
}

if (!existsSync(DIST)) {
  console.error('dist/ is missing. Run npm run build first.');
  process.exit(1);
}

function walk(dir) {
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...walk(path));
    } else if (EXTENSIONS.has(extname(entry.name))) {
      files.push(path);
    }
  }
  return files;
}

function formatBytes(bytes) {
  return `${(bytes / 1024).toFixed(1)} KiB`;
}

const rows = walk(DIST)
  .sort()
  .map((file) => {
    const raw = readFileSync(file);
    const gzip = gzipSync(raw, { level: 9 }).length;
    const brotli = brotliCompressSync(raw, {
      params: { [constants.BROTLI_PARAM_QUALITY]: 11 },
    }).length;
    return {
      file: relative(DIST, file),
      ext: extname(file),
      raw: raw.length,
      gzip,
      brotli,
    };
  });

const jsRows = rows.filter((row) => row.ext === '.js');
if (jsRows.length === 0) {
  console.error('No JavaScript files found in dist/.');
  process.exit(1);
}

const jsGzip = jsRows.reduce((sum, row) => sum + row.gzip, 0);

const nameWidth = Math.max(4, ...rows.map((row) => row.file.length));
const cell = (value) => formatBytes(value).padStart(10);
const line = (name, raw, gzip, brotli) =>
  `${name.padEnd(nameWidth)}  ${raw.padStart(10)}  ${gzip.padStart(10)}  ${brotli.padStart(10)}`;

console.log(line('File', 'Raw', 'Gzip', 'Brotli'));
for (const row of rows) {
  console.log(line(row.file, cell(row.raw), cell(row.gzip), cell(row.brotli)));
}
console.log(
  `JS gzip total: ${formatBytes(jsGzip)} / ${formatBytes(jsGzipBudgetBytes)} budget (${jsGzip} / ${jsGzipBudgetBytes} bytes)`,
);

const summary = [
  '### Bundle size',
  '',
  '| File | Raw | Gzip | Brotli |',
  '| --- | ---: | ---: | ---: |',
  ...rows.map(
    (row) =>
      `| \`${row.file}\` | ${formatBytes(row.raw)} | ${formatBytes(row.gzip)} | ${formatBytes(row.brotli)} |`,
  ),
  '',
  `**JS gzip total:** ${formatBytes(jsGzip)} / ${formatBytes(jsGzipBudgetBytes)} (${jsGzip} / ${jsGzipBudgetBytes} bytes)`,
  '',
  `Budget is \`jsGzipBudgetBytes\` in \`${BUDGET_PATH}\`.`,
  '',
].join('\n');

const summaryPath = process.env.GITHUB_STEP_SUMMARY;
if (summaryPath) {
  appendFileSync(summaryPath, summary);
}

if (jsGzip > jsGzipBudgetBytes) {
  console.error(
    `JS gzip ${jsGzip} bytes exceeds budget ${jsGzipBudgetBytes} bytes. Raise or tighten jsGzipBudgetBytes in ${BUDGET_PATH}.`,
  );
  process.exit(1);
}
