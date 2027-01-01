#!/usr/bin/env node
/**
 * Донастройка сгенерированного Capacitor-проекта Android для редактора:
 *  - обе ориентации и аппаратное ускорение (в редакторе есть 3D-превью);
 *  - свои иконки и сплэши;
 *  - имя приложения «Грязь Редактор» и версия из package.json;
 *  - подпись тем же постоянным ключом, что и игра, чтобы APK ставился поверх.
 *
 * Запускается в CI после `npx cap add android`, поэтому android/ в репозиторий не попадает.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const androidDir = path.join(root, 'android');
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');

const log = (...args) => console.log('[patch-android]', ...args);
const fail = (msg) => {
  console.error('[patch-android] ОШИБКА:', msg);
  process.exit(1);
};

if (!fs.existsSync(androidDir)) fail(`нет папки ${androidDir} — сначала выполните "npx cap add android"`);
if (!fs.existsSync(manifestPath)) fail(`нет AndroidManifest.xml: ${manifestPath}`);

// ---------- 1. манифест ----------
let manifest = fs.readFileSync(manifestPath, 'utf8');

const ensureActivityAttr = (attr, value) => {
  const re = /<activity\b([\s\S]*?)>/;
  const match = manifest.match(re);
  if (!match) {
    log('не найден тег <activity> — пропускаю', attr);
    return;
  }
  if (match[1].includes(attr)) {
    manifest = manifest.replace(re, (full, attrs) => `<activity${attrs.replace(new RegExp(`${attr}="[^"]*"`), `${attr}="${value}"`)}>`);
    return;
  }
  manifest = manifest.replace(re, `<activity\n            ${attr}="${value}"${match[1]}>`);
  log('добавлено', `${attr}=${value}`);
};

// редактор удобен и в портрете, и в альбоме
ensureActivityAttr('android:screenOrientation', 'fullUser');
ensureActivityAttr('android:hardwareAccelerated', 'true');

if (!/android:hardwareAccelerated/.test(manifest)) {
  manifest = manifest.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  log('добавлено android:hardwareAccelerated у <application>');
}

// WebView должен сохранять проект (localStorage) без ограничений на размер
if (!/android:allowBackup/.test(manifest)) {
  manifest = manifest.replace('<application', '<application\n        android:allowBackup="true"');
}

fs.writeFileSync(manifestPath, manifest);
log('манифест обновлён');

// ---------- 2. постоянная подпись ----------
// Тот же ключ, что у игры: пакеты разные, так что приложения живут рядом,
// а обновление редактора ставится поверх старой версии.
const KEY_ALIAS = 'gryaz';
const KEY_PASS = 'gryazarena';
const keystoreCandidates = [
  path.join(root, 'resources', 'native', 'gryaz-debug.p12'),
  path.resolve(root, '..', 'game', 'resources', 'native', 'gryaz-debug.p12'),
];
const keystoreSrc = keystoreCandidates.find((file) => fs.existsSync(file));

if (keystoreSrc && fs.existsSync(appGradlePath)) {
  fs.copyFileSync(keystoreSrc, path.join(androidDir, 'app', 'gryaz-debug.p12'));
  let gradle = fs.readFileSync(appGradlePath, 'utf8');

  if (!gradle.includes('signingConfigs')) {
    const signing = [
      '    signingConfigs {',
      '        gryaz {',
      "            storeFile file('gryaz-debug.p12')",
      "            storeType 'PKCS12'",
      `            storePassword '${KEY_PASS}'`,
      `            keyAlias '${KEY_ALIAS}'`,
      `            keyPassword '${KEY_PASS}'`,
      '        }',
      '    }',
    ].join('\n');
    gradle = gradle.replace(/android\s*{/, (match) => `${match}\n${signing}`);
    log('добавлен signingConfig с постоянным ключом');
  }

  if (!/signingConfig signingConfigs\.gryaz/.test(gradle)) {
    if (/buildTypes\s*{/.test(gradle)) {
      gradle = gradle.replace(
        /buildTypes\s*{/,
        (match) => `${match}\n        debug {\n            signingConfig signingConfigs.gryaz\n        }`,
      );
    } else {
      gradle = gradle.replace(
        /android\s*{/,
        (match) => `${match}\n    buildTypes {\n        debug {\n            signingConfig signingConfigs.gryaz\n        }\n    }`,
      );
    }
    log('debug-сборка подписывается постоянным ключом');
  }

  fs.writeFileSync(appGradlePath, gradle);
  log('ключ взят из', path.relative(root, keystoreSrc));
} else {
  log('нет gryaz-debug.p12 — APK будет подписан случайным debug-ключом');
}

// ---------- 3. иконки, сплэш, цвета ----------
const resourceSrc = path.join(root, 'resources', 'android');
if (fs.existsSync(resourceSrc)) {
  let copied = 0;
  const walk = (dir, relBase = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const from = path.join(dir, entry.name);
      const rel = relBase ? path.join(relBase, entry.name) : entry.name;
      if (entry.isDirectory()) {
        walk(from, rel);
        continue;
      }
      const to = path.join(resDir, rel);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      copied += 1;
    }
  };
  walk(resourceSrc);
  log(`скопировано ресурсов: ${copied}`);
} else {
  log('нет resources/android — оставляю стандартные иконки');
}

// ---------- 4. имя приложения ----------
const stringsPath = path.join(resDir, 'values', 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let strings = fs.readFileSync(stringsPath, 'utf8');
  strings = strings.replace(/<string name="app_name">[\s\S]*?<\/string>/, '<string name="app_name">Грязь Редактор</string>');
  strings = strings.replace(/<string name="title_activity_main">[\s\S]*?<\/string>/, '<string name="title_activity_main">Грязь Редактор</string>');
  fs.writeFileSync(stringsPath, strings);
  log('app_name обновлён');
}

// ---------- 5. версия ----------
if (fs.existsSync(appGradlePath)) {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  const version = pkg.version || '1.0.0';
  const versionCode = Number.parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10) || 1;
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);
  // плагины @capacitor/share и @capacitor/filesystem требуют androidx.core
  if (!gradle.includes('androidx.core:core:')) {
    gradle = gradle.replace(/dependencies\s*{/, 'dependencies {\n    implementation "androidx.core:core:1.13.1"');
    log('добавлена зависимость androidx.core');
  }
  fs.writeFileSync(appGradlePath, gradle);
  log(`версия ${version} (code ${versionCode})`);
}

log('готово');
