import { defineConfig } from 'vite';

export default defineConfig({
  // относительные пути нужны и для Capacitor, и для статического хостинга
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    chunkSizeWarningLimit: 2000,
  },
  server: {
    host: '0.0.0.0',
    port: 5174,
    strictPort: true,
    allowedHosts: true,
    // редактор берёт шаблоны и генератор текстуры из game/src/content
    fs: { allow: ['..'] },
  },
});
