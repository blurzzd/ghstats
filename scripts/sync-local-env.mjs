/**
 * Populates local `.dev.vars` (gitignored) from the already-authenticated
 * GitHub CLI (`gh auth token`) without printing or logging any secret values.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const DEV_VARS_PATH = resolve(process.cwd(), '.dev.vars');

function resolveGhToken() {
  const candidates = ['gh', 'C:\\Program Files\\GitHub CLI\\gh.exe'];
  for (const bin of candidates) {
    try {
      const output = execFileSync(bin, ['auth', 'token'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'pipe'],
      }).trim();
      if (output.length > 0) {
        return output;
      }
    } catch {
      // Try next candidate
    }
  }
  return null;
}

const token = resolveGhToken();
if (!token) {
  console.error(
    'Could not read token from GitHub CLI (`gh auth token`). Ensure you are authenticated with `gh auth status`.',
  );
  process.exit(1);
}

const lines = existsSync(DEV_VARS_PATH)
  ? readFileSync(DEV_VARS_PATH, 'utf8')
      .split(/\r?\n/)
      .filter((line) => !line.startsWith('GITHUB_TOKEN='))
  : [];

const updated = [
  '# Auto-generated local development secrets (gitignored — NEVER commit)',
  `GITHUB_TOKEN=${token}`,
  ...lines.filter((line) => line.trim().length > 0 && !line.startsWith('# Auto-generated')),
].join('\n');

writeFileSync(DEV_VARS_PATH, `${updated}\n`, { encoding: 'utf8', mode: 0o600 });
console.log('Successfully synced local GitHub CLI authentication into .dev.vars (gitignored).');
