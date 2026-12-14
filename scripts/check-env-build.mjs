/* global console, process */
// Bundlers (Create React App, webpack DefinePlugin, Vite `define`) find `process.env.NAME`
// expressions in the code and replace them with the values from .env at build time. Check that
// the built files still contain those expressions, and simulate such a bundler on them.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const NAMES = [
  'REACT_APP_WP_REST_URL',
  'REACT_APP_WP_GRAPHQL_URL',
  'REACT_APP_JWT_AUTH_URL',
  'REACT_APP_JWT_REFRESH_URL',
  'REACT_APP_CACHE_TTL',
  'NODE_ENV',
];
const files = ['dist', 'dist/chunks']
  .flatMap((dir) => fs.readdirSync(dir).map((f) => path.join(dir, f)))
  .filter((f) => /\.(c?js)$/.test(f));
const code = files.map((f) => fs.readFileSync(f, 'utf8')).join('\n');

const missing = NAMES.filter((name) => !code.includes(`process.env.${name}`));
if (missing.length) {
  console.error(
    `❌ The build does not contain: ${missing.map((n) => `process.env.${n}`).join(', ')}`
  );
  process.exit(1);
}

// Create React App replaces the whole `process.env` with an object literal, so an arrow function
// returning `process.env…` directly would become `() => {…}.NAME`, which does not parse.
const arrow = code.match(/=>\s*process\.env\b.{0,40}/);
if (arrow) {
  console.error(`❌ Use a block body for env reads (breaks Create React App): ${arrow[0]}`);
  process.exit(1);
}

// Simulate a bundler: replace the expressions with literals and run getEnvConfig without `process`.
const source = fs.readFileSync('src/core/config.ts', 'utf8');
const body = source.match(/export const getEnvConfig = \(\): WpConfig => \(\{([\s\S]*?)\}\);/)?.[1];
if (!body) {
  console.error('❌ getEnvConfig not found in src/core/config.ts');
  process.exit(1);
}
const replaced = body.replace(/process\.env\.([A-Z_]+)/g, (_, name) =>
  JSON.stringify(`value:${name}`)
);
const sandbox = {
  readEnv: (read) => {
    try {
      const v = read();
      return typeof v === 'string' ? v : undefined;
    } catch {
      return undefined;
    }
  },
  parseTtl: (v) => v,
};
const result = vm.runInNewContext(`({${replaced}})`, sandbox);
if (result.restUrl !== 'value:REACT_APP_WP_REST_URL' || typeof sandbox.process !== 'undefined') {
  console.error('❌ Replaced env variables are not read when `process` is not defined:', result);
  process.exit(1);
}
console.log('✅ REACT_APP_* variables can be replaced by bundlers');
