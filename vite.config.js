import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  server: { port: 5188 },
  build: { chunkSizeWarningLimit: 1200 },
});
