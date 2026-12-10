import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localLuminaEntry = path.resolve(__dirname, '../LuminaEngine/lumina/index.js');
const useLocalLumina =
  process.env.LUNITY_USE_LOCAL_ENGINE !== '0' && fs.existsSync(localLuminaEntry);

export default defineConfig({
  resolve: {
    alias: useLocalLumina
      ? {
          '@lumina-engine/core': localLuminaEntry,
        }
      : undefined,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
