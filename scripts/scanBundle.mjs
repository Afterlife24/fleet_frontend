// `npm run scan:bundle`: scans the built frontend (dist/) for server-only variable names, database URLs,
// password-like values and AWS credential patterns. Exits 1 on any finding. Prints file names and reasons only.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const SERVER_ONLY_NAMES = [
  'DATABASE_URL', 'MIGRATION_DATABASE_URL', 'TEST_DATABASE_URL', 'DATABASE_CA_FILE',
  'AWS_SECRET_ACCESS_KEY', 'AWS_ACCESS_KEY_ID', 'AWS_SESSION_TOKEN',
  'OIDC_CLIENT_SECRET', 'DEV_AUTH_USER_ID', 'ALLOW_DEV_AUTH', 'S3_BUCKET', 'LOCAL_STORAGE_ROOT',
];

const SECRET_PATTERNS = [
  { pattern: /postgres(?:ql)?:\/\/[^\s'"`]*:[^\s'"`@]+@/i, reason: 'database URL with password' },
  { pattern: /\bAKIA[0-9A-Z]{16}\b/, reason: 'AWS access key id' },
  { pattern: /\bASIA[0-9A-Z]{16}\b/, reason: 'AWS temporary access key id' },
  { pattern: /aws_secret_access_key\s*[:=]\s*['"]?[A-Za-z0-9/+=]{40}/i, reason: 'AWS secret access key' },
  { pattern: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/, reason: 'private key' },
  { pattern: /\b(?:password|passwd|pwd)\s*[:=]\s*['"][^'"\s]{6,}['"]/i, reason: 'password-like value' },
];

const TEXT_EXT = new Set(['.js', '.mjs', '.cjs', '.css', '.html', '.json', '.map', '.txt', '.svg', '.webmanifest']);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else out.push(full);
  }
  return out;
}

const distDir = path.resolve(import.meta.dirname, '..', 'dist');
if (!existsSync(path.join(distDir, 'index.html'))) {
  console.error('scan:bundle: dist/ has no index.html; run "npm run build" first');
  process.exit(2);
}
const findings = [];
const files = walk(distDir).filter((f) => TEXT_EXT.has(path.extname(f).toLowerCase()));
for (const file of files) {
  const content = readFileSync(file, 'utf8');
  const rel = path.relative(distDir, file);
  for (const name of SERVER_ONLY_NAMES) if (new RegExp(`\\b${name}\\b`).test(content)) findings.push(`${rel}: server-only variable name ${name}`);
  for (const s of SECRET_PATTERNS) if (s.pattern.test(content)) findings.push(`${rel}: ${s.reason}`);
}
if (findings.length > 0) {
  console.error(`scan:bundle: FAILED, ${findings.length} finding(s):`);
  for (const f of findings) console.error(`  ${f}`);
  process.exit(1);
}
console.log(`scan:bundle: OK, ${files.length} file(s) scanned, no secrets or server-only names found`);
