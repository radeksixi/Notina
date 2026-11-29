import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const certKeyPath = path.resolve(__dirname, '.cert/lan-key.pem');
const certPemPath = path.resolve(__dirname, '.cert/lan-cert.pem');
const useLocalHttps =
  process.env.NOTINA_HTTPS === '1' &&
  fs.existsSync(certKeyPath) &&
  fs.existsSync(certPemPath);

const httpsConfig = useLocalHttps
  ? {
      key: fs.readFileSync(certKeyPath),
      cert: fs.readFileSync(certPemPath),
    }
  : undefined;

export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    https: httpsConfig,
  },
  preview: {
    host: true,
    port: 5173,
    https: httpsConfig,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 650,
    rollupOptions: {
      output: {
        manualChunks: {
          three: ['three'],
        },
      },
    },
  },
});
