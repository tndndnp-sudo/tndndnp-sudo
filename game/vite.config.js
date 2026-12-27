import { defineConfig } from 'vite';

export default defineConfig({
  // относительные пути нужны и для Capacitor (он отдаёт файлы из своего webview-сервера),
  // и для обычного статического хостинга в подпапке
  base: './',
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
  },
  server: {
    host: '0.0.0.0',
    port: 5173,
    strictPort: true,
    // чтобы работал предпросмотр на внешнем домене (e2b.app и подобные)
    allowedHosts: true,
  },
});
