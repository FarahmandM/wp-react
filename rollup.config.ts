import type { Plugin, RollupOptions } from 'rollup';
import { readFileSync } from 'node:fs';
import { typescriptPaths } from 'rollup-plugin-typescript-paths';
import commonjs from '@rollup/plugin-commonjs';
import typescript from '@rollup/plugin-typescript';
import alias from '@rollup/plugin-alias';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';
import json from '@rollup/plugin-json';
import { dts } from 'rollup-plugin-dts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const pkg = JSON.parse(readFileSync(path.resolve(__dirname, 'package.json'), 'utf-8')) as {
  version: string;
};

const ALIAS_PREFIXES = ['@utils/', '@api/', '@components/', '@hooks/', '@models/', '@core/'];
const ALIASES = ['@queries'];

/**
 * Everything that is not our own source (relative paths, path aliases) is external:
 * dependencies are installed by npm, not copied into dist, so consumers' `npm audit`
 * sees them and they get security updates without a wp-react release.
 */
const external = (id: string, importer: string | undefined): boolean => {
  if (!importer) return false;
  if (ALIASES.includes(id) || ALIAS_PREFIXES.some((prefix) => id.startsWith(prefix))) return false;
  return !id.startsWith('.') && !path.isAbsolute(id) && !id.startsWith('\0');
};

/** Replaces the version placeholder in src/core/init.ts. */
const injectVersion = (): Plugin => ({
  name: 'inject-version',
  transform(code) {
    if (!code.includes('__WP_REACT_VERSION__')) return null;
    return { code: code.split('__WP_REACT_VERSION__').join(pkg.version), map: null };
  },
});

/**
 * The main entry holds hooks, providers and components, so it is a client module for React
 * Server Components. `server` stays a plain module that server code can call into.
 */
const useClientBanner = (chunk: { isEntry: boolean; name: string }) =>
  chunk.isEntry && chunk.name === 'index' ? "'use client';" : '';

const sharedPlugins = [
  alias({
    entries: [
      { find: /^@utils\/(.*)$/, replacement: path.resolve(__dirname, 'src/utils/$1') },
      { find: /^@api\/(.*)$/, replacement: path.resolve(__dirname, 'src/api/$1') },
      { find: /^@components\/(.*)$/, replacement: path.resolve(__dirname, 'src/components/$1') },
      { find: /^@hooks\/(.*)$/, replacement: path.resolve(__dirname, 'src/hooks/$1') },
      { find: /^@models\/(.*)$/, replacement: path.resolve(__dirname, 'src/types/$1') },
      { find: /^@core\/(.*)$/, replacement: path.resolve(__dirname, 'src/core/$1') },
      { find: /^@queries$/, replacement: path.resolve(__dirname, 'src/queries/index.ts') },
    ],
  }),
  nodeResolve({
    extensions: ['.ts', '.tsx', '.js', '.jsx'],
  }),
  typescriptPaths(),
  commonjs({
    include: /node_modules/,
    defaultIsModuleExports: true,
  }),
  json(),
  injectVersion(),
];

const config: RollupOptions[] = [
  {
    // `server` is a React-free entry (wp-react/server); code both use goes into shared chunks.
    input: { index: 'src/index.ts', server: 'src/server.ts' },
    output: [
      {
        dir: 'dist',
        entryFileNames: '[name].cjs',
        chunkFileNames: 'chunks/[name]-[hash].cjs',
        banner: useClientBanner,
        format: 'cjs',
        sourcemap: true,
        exports: 'named',
      },
      {
        dir: 'dist',
        entryFileNames: '[name].js',
        chunkFileNames: 'chunks/[name]-[hash].js',
        banner: useClientBanner,
        format: 'es',
        sourcemap: true,
      },
    ],
    plugins: [
      ...sharedPlugins,
      typescript({
        tsconfig: './tsconfig.build.json',
        declaration: false,
        declarationMap: false,
        outputToFilesystem: true,
      }),
    ],
    external,
  },
  {
    input: 'src/cli/index.ts',
    output: {
      file: 'dist/cli/index.js',
      format: 'es',
      sourcemap: true,
      inlineDynamicImports: true,
    },
    plugins: [
      ...sharedPlugins,
      typescript({
        tsconfig: './tsconfig.cli.json',
        outputToFilesystem: true,
      }),
    ],
    external,
  },
  {
    // One bundled declaration file per format, so types resolve under every
    // moduleResolution (bundler, node16/nodenext ESM and CJS).
    // Shared declarations go into a common chunk, so a WpRestClient from either entry
    // is the same type.
    input: { index: 'src/index.ts', server: 'src/server.ts' },
    output: [
      {
        dir: 'dist',
        entryFileNames: '[name].d.ts',
        chunkFileNames: 'chunks/[name]-[hash].d.ts',
        format: 'es',
      },
      {
        dir: 'dist',
        entryFileNames: '[name].d.cts',
        chunkFileNames: 'chunks/[name]-[hash].d.cts',
        format: 'es',
      },
    ],
    plugins: [dts({ tsconfig: './tsconfig.build.json' })],
    external,
  },
];

export default config;
