#!/usr/bin/env node
/**
 * Донастройка сгенерированного Capacitor-проекта Android:
 *  - альбомная ориентация и аппаратное ускорение для WebGL;
 *  - свои иконки и сплэш-картинки;
 *  - имя приложения и версия из package.json;
 *  - нативный плагин GryazUpdater: скачивание и установка APK прямо из приложения.
 *
 * Запускается в CI после `npx cap add android`, поэтому android/ в репозитории не хранится.
 *
 * Первый аргумент — каталог web-проекта относительно game/:
 *   node scripts/patch-android.mjs        # игра (game/)
 *   node scripts/patch-android.mjs demo   # витрина (game/demo/)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const projectRoot = path.resolve(root, process.argv[2] || '.');
const androidDir = path.join(projectRoot, 'android');
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');

const log = (...args) => console.log('[patch-android]', ...args);
const fail = (msg) => {
  console.error('[patch-android] ОШИБКА:', msg);
  process.exit(1);
};

if (!fs.existsSync(androidDir)) fail(`нет папки ${androidDir} — сначала выполните "npx cap add android"`);

// ---------- 1. манифест ----------
if (!fs.existsSync(manifestPath)) fail(`нет AndroidManifest.xml: ${manifestPath}`);
let manifest = fs.readFileSync(manifestPath, 'utf8');

const ensureActivityAttr = (attr, value) => {
  const re = /<activity\b([\s\S]*?)>/;
  const match = manifest.match(re);
  if (!match) {
    log('не найден тег <activity> — пропускаю', attr);
    return;
  }
  if (match[1].includes(attr)) return;
  const replaced = `<activity\n            ${attr}="${value}"${match[1]}>`;
  manifest = manifest.replace(re, replaced);
  log('добавлено', attr + '=' + value);
};

ensureActivityAttr('android:screenOrientation', 'sensorLandscape');
ensureActivityAttr('android:hardwareAccelerated', 'true');

// WebView должен уметь WebGL: разрешаем аппаратное ускорение на уровне приложения
if (!/android:hardwareAccelerated/.test(manifest)) {
  manifest = manifest.replace('<application', '<application\n        android:hardwareAccelerated="true"');
  log('добавлено android:hardwareAccelerated у <application>');
}

// ---------- 1.5 обновления из APK: разрешение + FileProvider ----------
const capacitorConfigPath = path.join(projectRoot, 'capacitor.config.json');
let appId = 'ru.svyaz.gryazarena';
let appName = 'Грязь Арена';
if (fs.existsSync(capacitorConfigPath)) {
  try {
    const capConfig = JSON.parse(fs.readFileSync(capacitorConfigPath, 'utf8'));
    appId = capConfig.appId || appId;
    appName = capConfig.appName || appName;
  } catch (err) {
    log('не смог прочитать capacitor.config.json — беру значения по умолчанию');
  }
}

if (!manifest.includes('android.permission.REQUEST_INSTALL_PACKAGES')) {
  manifest = manifest.replace(
    /<uses-permission[^>]*android:name="android.permission.INTERNET"[^>]*\/>/,
    (match) => `${match}\n    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />`,
  );
  if (!manifest.includes('REQUEST_INSTALL_PACKAGES')) {
    manifest = manifest.replace('</manifest>', '    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />\n</manifest>');
  }
  log('добавлено разрешение REQUEST_INSTALL_PACKAGES');
}

if (!manifest.includes('.fileprovider')) {
  const provider = [
    '        <provider',
    '            android:name="androidx.core.content.FileProvider"',
    '            android:authorities="${applicationId}.fileprovider"',
    '            android:exported="false"',
    '            android:grantUriPermissions="true">',
    '            <meta-data',
    '                android:name="android.support.FILE_PROVIDER_PATHS"',
    '                android:resource="@xml/file_paths" />',
    '        </provider>',
  ].join('\n');
  manifest = manifest.replace('</application>', `${provider}\n    </application>`);
  log('добавлен FileProvider для установки APK');
}

fs.writeFileSync(manifestPath, manifest);
log('манифест обновлён');

// ---------- 1.6 нативный плагин обновлений ----------
const nativeSrc = path.join(root, 'resources', 'native');
if (fs.existsSync(nativeSrc)) {
  const javaOutDir = path.join(androidDir, 'app', 'src', 'main', 'java', ...appId.split('.'));
  fs.mkdirSync(javaOutDir, { recursive: true });

  const javaSrcDir = path.join(nativeSrc, 'java');
  if (fs.existsSync(javaSrcDir)) {
    let copied = 0;
    for (const file of fs.readdirSync(javaSrcDir)) {
      if (!file.endsWith('.java')) continue;
      const code = fs.readFileSync(path.join(javaSrcDir, file), 'utf8').replace(/__PKG__/g, appId);
      fs.writeFileSync(path.join(javaOutDir, file), code);
      copied += 1;
    }
    log(`нативные классы: ${copied} (пакет ${appId})`);
  }

  const nativeResDir = path.join(nativeSrc, 'res');
  if (fs.existsSync(nativeResDir)) {
    const walkRes = (dir, rel = '') => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const from = path.join(dir, entry.name);
        const nextRel = path.join(rel, entry.name);
        if (entry.isDirectory()) {
          walkRes(from, nextRel);
          continue;
        }
        const to = path.join(resDir, nextRel);
        fs.mkdirSync(path.dirname(to), { recursive: true });
        fs.copyFileSync(from, to);
      }
    };
    walkRes(nativeResDir);
    log('скопированы ресурсы нативного плагина');
  }
} else {
  log('нет resources/native — обновление из APK будет открываться в браузере');
}

// ---------- 1.7 постоянная подпись: чтобы новый APK ставился поверх старого ----------
// Без фиксированного ключа каждый запуск CI подписывает APK новым debug-ключом,
// и Android отказывается обновлять приложение («Приложение не установлено»).
const keystoreSrc = path.join(nativeSrc, 'gryaz-debug.p12');
const KEY_ALIAS = 'gryaz';
const KEY_PASS = 'gryazarena';
if (fs.existsSync(keystoreSrc) && fs.existsSync(appGradlePath)) {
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
} else {
  log('нет gryaz-debug.p12 — APK будет подписан случайным debug-ключом (обновление поверх старой версии не встанет)');
}

// ---------- 2. иконки, сплэш, цвета ----------
const resourceSrc = path.join(root, 'resources', 'android');
if (fs.existsSync(resourceSrc)) {
  let copied = 0;
  const walk = (dir, relBase = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const from = path.join(dir, entry.name);
      const rel = path.join(relBase, entry.name);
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

// ---------- 3. имя приложения ----------
const stringsPath = path.join(resDir, 'values', 'strings.xml');
if (fs.existsSync(stringsPath)) {
  let strings = fs.readFileSync(stringsPath, 'utf8');
  strings = strings.replace(
    /<string name="app_name">[\s\S]*?<\/string>/,
    `<string name="app_name">${appName}</string>`,
  );
  fs.writeFileSync(stringsPath, strings);
  log('app_name обновлён');
}

// ---------- 4. версия ----------
if (fs.existsSync(appGradlePath)) {
  const version = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8')).version || '0.1.0';
  const versionCode = Number.parseInt(process.env.GITHUB_RUN_NUMBER || '1', 10) || 1;
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${version}"`);
  if (!gradle.includes('androidx.core:core:')) {
    gradle = gradle.replace(
      /dependencies\s*{/,
      'dependencies {\n    implementation "androidx.core:core:1.13.1"',
    );
    log('добавлена зависимость androidx.core (FileProvider)');
  }
  fs.writeFileSync(appGradlePath, gradle);
  log(`версия ${version} (code ${versionCode})`);
}

log('готово');
