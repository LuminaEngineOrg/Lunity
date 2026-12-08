import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const host = process.env.TAURI_DEV_HOST;

const localLuminaEntry = path.resolve(__dirname, '../LuminaEngine/lumina/index.js');
const useLocalLumina =
  process.env.LUNITY_USE_LOCAL_ENGINE !== '0' && fs.existsSync(localLuminaEntry);

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  resolve: {
    alias: useLocalLumina
      ? {
          '@lumina-engine/core': localLuminaEntry,
        }
      : undefined,
  },
  server: {
    port: 1430,
    strictPort: true,
    host: host || false,
    fs: {
      strict: false,
    },
    hmr: host
      ? {
          protocol: 'ws',
          host,
          port: 1431,
        }
      : undefined,
    watch: {
      ignored: ['**/src-tauri/**'],
    },
  },
});

