import { defineConfig } from 'vite';

// Relative base so the built game runs from any folder, including an unzipped entry.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
  server: { port: 5173, strictPort: false },
});
