// Сборка игры с подменённым WebGLRenderer — чтобы гонять DOM-тесты в jsdom.
import { defineConfig } from 'vite';
import pkg from '../package.json' with { type: 'json' };

const shim = new URL('./three-shim.mjs', import.meta.url).pathname;

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  base: './',
  logLevel: 'warn',
  plugins: [
    {
      name: 'three-shim',
      enforce: 'pre',
      resolveId(source, importer) {
        if (source === 'three' && !String(importer || '').includes('three-shim')) return shim;
        return null;
      },
    },
  ],
  build: {
    outDir: './tests/.tmp',
    emptyOutDir: true,
    target: 'es2020',
    rollupOptions: {
      input: './src/main.js',
      output: { entryFileNames: 'game.mjs', format: 'es', inlineDynamicImports: true },
    },
  },
});
