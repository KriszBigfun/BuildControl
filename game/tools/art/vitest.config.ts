import { defineConfig } from 'vitest/config';
export default defineConfig({ test: { include: ['tools/art/*.spec.ts'], setupFiles: ['tests/kit.setup.ts'] } });
