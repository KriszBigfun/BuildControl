import { defineConfig } from 'vitest/config';
import { viteSingleFile } from 'vite-plugin-singlefile';

// `vite build` writes one self-contained dist/index.html that also runs from disk.
export default defineConfig({
  test: { include: ['tests/**/*.test.ts'], setupFiles: ['tests/kit.setup.ts'] },
  plugins: [viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 20_000 },
});
