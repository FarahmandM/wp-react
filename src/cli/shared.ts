import fs from 'node:fs';
import path from 'node:path';

export async function ask<T = any>(questions: any[]): Promise<T> {
  const { default: inquirer } = await import('inquirer');
  return (await inquirer.prompt(questions)) as T;
}

/** Shows only enough of a secret to tell tokens apart. Never print full tokens. */
export function maskToken(token: unknown): string {
  if (typeof token !== 'string' || !token) return '(none)';
  if (token.length <= 12) return '****';
  return `${token.slice(0, 6)}…${token.slice(-4)} (${token.length} chars)`;
}

/** Text from a server for the terminal, without control characters that could change what it shows. */
export const printable = (value: unknown): string =>
  // eslint-disable-next-line no-control-regex
  String(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, '');

/** Inquirer validator: an absolute http(s) URL. */
export function validateHttpUrl(value: string): true | string {
  try {
    const url = new URL(value);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'Use an http(s) URL.';
    if (/["'\\\s]/.test(value)) return 'The URL must not contain quotes, backslashes or spaces.';
    return true;
  } catch {
    return 'Enter a full URL, e.g. https://example.com/wp-json';
  }
}

/** Warns when credentials would be sent over plain http to a non-local host. */
export function warnIfInsecure(value: string): void {
  try {
    const url = new URL(value);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    if (url.protocol === 'http:' && !local) {
      console.warn(`⚠️  ${value} uses http:// — credentials would be sent unencrypted.`);
    }
  } catch {
    /* validated elsewhere */
  }
}

export function validateTtl(value: string): true | string {
  return /^\d{1,10}$/.test(value) ? true : 'Enter a whole number of milliseconds.';
}

/** Only `.env` or `.env.<name>` in the current directory. */
export function validateEnvFileName(value: string): true | string {
  return /^\.env(\.[A-Za-z0-9_-]+)?$/.test(value)
    ? true
    : 'Use .env or .env.<name> (e.g. .env.production), in the current directory.';
}

const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/;

/**
 * Sets `vars` in the content of an env file, keeping every other line (other variables,
 * comments, blank lines) untouched. Existing keys are replaced in place; new keys are appended.
 */
export function updateEnvContent(content: string, vars: Record<string, string>): string {
  for (const [key, value] of Object.entries(vars)) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) throw new Error(`Invalid env key: ${key}`);
    if (/["\\\r\n]/.test(value)) {
      throw new Error(`Value for ${key} must not contain quotes, backslashes or newlines.`);
    }
  }

  const remaining = new Map(Object.entries(vars));
  const lines = content.length ? content.split(/\r?\n/) : [];
  const out = lines.map((line) => {
    const match = ENV_LINE.exec(line);
    if (!match || !remaining.has(match[1])) return line;
    const key = match[1];
    const value = remaining.get(key)!;
    remaining.delete(key);
    return `${key}="${value}"`;
  });

  // Drop a trailing empty line before appending, then end with a newline.
  while (out.length && out[out.length - 1] === '') out.pop();
  for (const [key, value] of remaining) out.push(`${key}="${value}"`);
  return out.join('\n') + '\n';
}

export function writeEnvFile(filePath: string, vars: Record<string, string>, dryRun = false) {
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf-8') : '';
  const result = updateEnvContent(existing, vars);

  if (dryRun) {
    console.log(`🧪 ${path.basename(filePath)} preview:\n${result}`);
    return;
  }

  // 0600 when creating; an existing file keeps its permissions.
  fs.writeFileSync(filePath, result, { encoding: 'utf-8', mode: 0o600 });
  console.log(`✅ ${path.basename(filePath)} updated at ${filePath}`);
}
