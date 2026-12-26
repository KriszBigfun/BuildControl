import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { existsSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';

/** Some hosts hand out .bin files only as downloads, so the finished page gets its packs (public/art/*.bin) as text: a JSON file with one base64 string. geo/kit.ts reads them. */
const packs = { name: 'packs-as-text', closeBundle() { const d = new URL('./dist/art/', import.meta.url); if (existsSync(d)) for (const f of readdirSync(d)) if (f.endsWith('.bin')) { writeFileSync(new URL(f.replace('.bin', '.json'), d), JSON.stringify(readFileSync(new URL(f, d)).toString('base64'))); unlinkSync(new URL(f, d)); } } };

// `vite build` writes one self-contained dist/index.html that also runs from disk.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/kit.setup.ts'] },
  plugins: [viteSingleFile(), packs],
  build: { target: 'es2022', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 20_000 },
});
