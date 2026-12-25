/* global console, process */
// The npm package does not contain `src`, so every source map must include the source text.
// Without it, webpack's source-map-loader (Create React App) warns about each missing file.
import fs from 'node:fs';
import path from 'node:path';

const maps = fs
  .readdirSync('dist', { recursive: true })
  .filter((f) => f.endsWith('.map'))
  .map((f) => path.join('dist', f));

const broken = maps.filter((file) => {
  const { sources, sourcesContent } = JSON.parse(fs.readFileSync(file, 'utf8'));
  return sources.some((_, i) => typeof sourcesContent?.[i] !== 'string');
});
if (!maps.length || broken.length) {
  console.error(`❌ Source maps without source text: ${broken.join(', ') || 'no maps in dist'}`);
  process.exit(1);
}
console.log(`✅ All ${maps.length} source maps include their source text`);
