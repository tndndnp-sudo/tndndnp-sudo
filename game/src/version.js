// Версия приложения подставляется сборщиком из package.json (define в vite.config.js).
// В обычном node (логические тесты) остаётся dev-значение.
export const APP_VERSION = typeof __APP_VERSION__ === 'undefined' ? '0.0.0-dev' : __APP_VERSION__;
