#!/usr/bin/env node
/**
 * Генерация иконок и сплэшей редактора из «кубика на сетке».
 * Требует ImageMagick (convert). Запускается вручную:
 *
 *     node scripts/make-icons.mjs
 *
 * Результат кладётся в resources/android (его копирует scripts/patch-android.mjs
 * при сборке APK). В репозитории PNG-ы уже лежат, скрипт нужен для правок.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outRoot = path.join(root, 'resources', 'android');
const tmp = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'gryaz-icons-'));

const run = (args) => execFileSync('convert', args, { stdio: 'inherit' });
const scale = (src, size, dest) => {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  run([src, '-filter', 'Lanczos', '-resize', `${size}x${size}`, '-depth', '8', dest]);
};

const BG_TOP = '#1b2547';
const BG_BOTTOM = '#05060d';

// ---------- 1. сетка ----------
const grid = path.join(tmp, 'grid.png');
run([
  '-size', '1024x1024', 'xc:none',
  '-stroke', '#35f0ff', '-strokewidth', '7', '-fill', 'none',
  '-draw', 'line 128,0 128,1024 line 320,0 320,1024 line 512,0 512,1024 line 704,0 704,1024 line 896,0 896,1024',
  '-draw', 'line 0,128 1024,128 line 0,320 1024,320 line 0,512 1024,512 line 0,704 1024,704 line 0,896 1024,896',
  '-channel', 'A', '-evaluate', 'multiply', '0.24', '+channel',
  grid,
]);

// ---------- 2. куб-конструктор и плюс ----------
const cube = path.join(tmp, 'cube.png');
run([
  '-size', '1024x1024', 'xc:none',
  '-fill', '#35f0ff', '-stroke', 'none', '-draw', 'polygon 512,238 750,375 512,512 274,375',
  '-fill', '#8f3ce0', '-draw', 'polygon 274,375 512,512 512,790 274,653',
  '-fill', '#ff2f7d', '-draw', 'polygon 750,375 750,653 512,790 512,512',
  '-fill', 'white', '-draw', 'roundrectangle 736,742 940,802 30,30',
  '-fill', 'white', '-draw', 'roundrectangle 808,670 868,874 30,30',
  cube,
]);

const glow = path.join(tmp, 'glow.png');
run([cube, '-blur', '0x22', glow]);

// ---------- 3. полная иконка ----------
const icon = path.join(tmp, 'icon.png');
run(['-size', '1024x1024', `gradient:${BG_TOP}-${BG_BOTTOM}`, grid, '-composite', glow, '-composite', cube, '-composite', '-alpha', 'off', '-depth', '8', icon]);

// ---------- 4. передний план адаптивной иконки ----------
const foreground = path.join(tmp, 'foreground.png');
run([cube, '-resize', '62%', '-background', 'none', '-gravity', 'center', '-extent', '1024x1024', '-depth', '8', foreground]);

fs.mkdirSync(outRoot, { recursive: true });
fs.copyFileSync(icon, path.join(outRoot, 'icon-source.png'));
fs.copyFileSync(foreground, path.join(outRoot, 'icon-foreground-source.png'));

// ---------- 5. mipmap ----------
const densities = [
  ['mdpi', 48, 108],
  ['hdpi', 72, 162],
  ['xhdpi', 96, 216],
  ['xxhdpi', 144, 324],
  ['xxxhdpi', 192, 432],
];

for (const [density, iconSize, fgSize] of densities) {
  const dir = path.join(outRoot, `mipmap-${density}`);
  fs.mkdirSync(dir, { recursive: true });
  scale(icon, iconSize, path.join(dir, 'ic_launcher.png'));
  scale(icon, iconSize, path.join(dir, 'ic_launcher_round_tmp.png'));
  run([
    path.join(dir, 'ic_launcher_round_tmp.png'),
    '-alpha', 'set',
    '(', '+clone', '-fill', 'black', '-colorize', '100', '-draw', `circle ${iconSize / 2},${iconSize / 2} ${iconSize / 2},1`, ')',
    '-compose', 'DstIn', '-composite',
    '-depth', '8',
    path.join(dir, 'ic_launcher_round.png'),
  ]);
  fs.rmSync(path.join(dir, 'ic_launcher_round_tmp.png'));
  scale(foreground, fgSize, path.join(dir, 'ic_launcher_foreground.png'));
}

// ---------- 6. сплэш ----------
const splashes = [
  ['drawable-port-mdpi', 320, 480],
  ['drawable-port-hdpi', 480, 800],
  ['drawable-port-xhdpi', 720, 1280],
  ['drawable-port-xxhdpi', 960, 1600],
  ['drawable-port-xxxhdpi', 1280, 1920],
  ['drawable-land-mdpi', 480, 320],
  ['drawable-land-hdpi', 800, 480],
  ['drawable-land-xhdpi', 1280, 720],
  ['drawable-land-xxhdpi', 1600, 960],
  ['drawable-land-xxxhdpi', 1920, 1280],
  ['drawable', 960, 640],
];

for (const [dir, width, height] of splashes) {
  const target = path.join(outRoot, dir);
  fs.mkdirSync(target, { recursive: true });
  const logoSize = Math.round(Math.min(width, height) * 0.5);
  const logo = path.join(tmp, `logo-${width}x${height}.png`);
  scale(cube, logoSize, logo);
  run([
    '-size', `${width}x${height}`, `gradient:${BG_TOP}-${BG_BOTTOM}`,
    logo, '-gravity', 'center', '-composite',
    '-depth', '8',
    path.join(target, 'splash.png'),
  ]);
}

// ---------- 7. цвет фона адаптивной иконки ----------
const valuesDir = path.join(outRoot, 'values');
fs.mkdirSync(valuesDir, { recursive: true });
fs.writeFileSync(
  path.join(valuesDir, 'ic_launcher_background.xml'),
  '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#0A0B12</color>\n</resources>\n',
);

fs.rmSync(tmp, { recursive: true, force: true });
console.log('[make-icons] иконки и сплэши обновлены в', outRoot);
