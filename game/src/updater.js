// Обновление игры прямо из APK: смотрим новые релизы на GitHub и ставим APK
// через нативный плагин GryazUpdater (он скачивает файл и вызывает системный
// установщик). Если плагина нет (браузер / dev-режим) — просто открываем ссылку.

export const REPO = 'tndndnp-sudo/tndndnp-sudo';
// per_page=100 — в репозитории бывают и другие релизы, игровые не должны теряться
export const RELEASES_API = `https://api.github.com/repos/${REPO}/releases?per_page=100`;
export const RELEASES_PAGE = `https://github.com/${REPO}/releases/latest`;

/** '1.2.3' | 'v1.2.3' -> [1,2,3]; мусор -> [0,0,0] */
export function versionParts(value) {
  const text = String(value == null ? '' : value)
    .trim()
    .replace(/^v/i, '');
  const match = text.match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return [0, 0, 0];
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** Сравнение версий: -1 / 0 / 1 */
export function compareVersions(a, b) {
  const pa = versionParts(a);
  const pb = versionParts(b);
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1;
    if (pa[i] < pb[i]) return -1;
  }
  return 0;
}

/** APK-ассет релиза (или null). */
export function pickApkAsset(release) {
  if (!release || !Array.isArray(release.assets)) return null;
  const apk = release.assets.find((asset) => asset && /\.apk$/i.test(String(asset.name || '')));
  if (!apk || !apk.browser_download_url) return null;
  return apk;
}

/**
 * Самый свежий релиз новее текущей версии, у которого есть APK.
 *
 * В репозитории живут несколько приложений (игра и витрина), поэтому канал
 * задаётся префиксом тега: у витрины теги вида `demo-v0.1.0`, у игры — `v0.6.0`.
 *
 * @param {Array} releases ответ GitHub API
 * @param {string} currentVersion установленная версия
 * @param {{tagPrefix?: string}} [options] канал обновлений
 */
export function pickUpdate(releases, currentVersion, options = {}) {
  if (!Array.isArray(releases)) return null;
  const tagPrefix = options.tagPrefix || '';
  let best = null;
  for (const release of releases) {
    if (!release || release.draft) continue;
    const raw = String(release.tag_name || release.name || '').trim();
    if (tagPrefix && !raw.toLowerCase().startsWith(tagPrefix.toLowerCase())) continue;
    const version = tagPrefix ? raw.slice(tagPrefix.length) : raw;
    if (!/^v?\d+\.\d+\.\d+/.test(version)) continue;
    if (compareVersions(version, currentVersion) <= 0) continue;
    const asset = pickApkAsset(release);
    if (!asset) continue;
    if (best && compareVersions(version, best.version) <= 0) continue;
    best = {
      version: String(version).replace(/^v/i, ''),
      tag: raw,
      url: asset.browser_download_url,
      name: asset.name,
      size: Number(asset.size) || 0,
      notes: String(release.body || '').trim(),
      page: release.html_url || RELEASES_PAGE,
      publishedAt: release.published_at || '',
    };
  }
  return best;
}

export function formatSize(bytes) {
  const value = Number(bytes) || 0;
  if (value <= 0) return '';
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} КБ`;
  return `${(value / (1024 * 1024)).toFixed(1)} МБ`;
}

/** Есть ли нативный мост Capacitor (то есть запущено из APK). */
export function getCapacitor() {
  if (typeof window === 'undefined') return null;
  const cap = window.Capacitor;
  if (!cap) return null;
  if (typeof cap.isNativePlatform === 'function') return cap.isNativePlatform() ? cap : null;
  return cap.Plugins ? cap : null;
}

export function getNativeUpdater() {
  const cap = getCapacitor();
  const plugin = cap && cap.Plugins && cap.Plugins.GryazUpdater;
  return plugin && typeof plugin.install === 'function' ? plugin : null;
}

/**
 * Состояние проверки/скачивания обновления + UI-колбэк.
 * Всё общение с сетью и нативным плагином заперто здесь, чтобы main.js
 * оставался про игру.
 */
export class Updater {
  constructor({ currentVersion = '0.0.0', onChange = null, fetchImpl = null, tagPrefix = '' } = {}) {
    this.currentVersion = String(currentVersion);
    this.tagPrefix = String(tagPrefix);
    this.onChange = onChange;
    this.fetchImpl = fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
    this.status = 'idle';
    this.message = 'Нажмите «Проверить»';
    this.update = null;
    this.progress = 0;
    this.busy = false;
    this.native = !!getNativeUpdater();
  }

  set(patch) {
    Object.assign(this, patch);
    if (this.onChange) this.onChange(this);
    return this;
  }

  /** Проверка новых релизов. Возвращает найденное обновление или null. */
  async check({ quiet = false } = {}) {
    if (this.busy) return null;
    if (!this.fetchImpl) {
      this.set({ status: 'error', message: 'Нет доступа к сети' });
      return null;
    }

    this.set({ busy: true, status: 'checking', message: quiet ? 'Проверяем обновления…' : 'Проверяем GitHub…' });

    try {
      const res = await this.fetchImpl(RELEASES_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      });
      if (!res || !res.ok) {
        throw new Error(`GitHub ответил ${res ? res.status : '—'}`);
      }
      const data = await res.json();
      const next = pickUpdate(data, this.currentVersion, { tagPrefix: this.tagPrefix });
      if (!next) {
        this.set({
          busy: false,
          status: 'latest',
          update: null,
          progress: 0,
          message: `Версия v${this.currentVersion} — самая свежая`,
        });
        return null;
      }
      const size = formatSize(next.size);
      this.set({
        busy: false,
        status: 'available',
        update: next,
        progress: 0,
        message: `Доступна v${next.version}${size ? ` · ${size}` : ''}`,
      });
      return next;
    } catch (err) {
      this.set({
        busy: false,
        status: 'error',
        message: `Не удалось проверить: ${err && err.message ? err.message : err}`,
      });
      return null;
    }
  }

  /** Скачать и поставить обновление (нативно) или открыть ссылку. */
  async install() {
    if (!this.update) return false;
    const { url, version } = this.update;
    const plugin = getNativeUpdater();

    if (plugin) {
      this.set({ busy: true, status: 'downloading', progress: 0, message: 'Скачивание 0%' });
      let listener = null;
      try {
        if (typeof plugin.addListener === 'function') {
          listener = await plugin.addListener('progress', (event) => {
            const value = Math.max(0, Math.min(1, Number(event && event.progress) || 0));
            this.set({ progress: value, message: `Скачивание ${Math.round(value * 100)}%` });
          });
        }
        await plugin.install({ url, version });
        this.set({
          busy: false,
          status: 'installing',
          progress: 1,
          message: 'Скачано. Подтвердите установку в системном окне.',
        });
        return true;
      } catch (err) {
        this.set({
          busy: false,
          status: 'external',
          message: 'Нативный установщик недоступен — открываю загрузку в браузере',
        });
        this.openExternal(url);
        return false;
      } finally {
        if (listener && typeof listener.remove === 'function') {
          try {
            await listener.remove();
          } catch (err) {
            /* слушатель уже мог быть снят */
          }
        }
      }
    }

    this.set({ status: 'external', busy: false, message: 'Открываю загрузку APK…' });
    this.openExternal(url);
    return false;
  }

  openExternal(url) {
    if (typeof window === 'undefined' || !url) return;
    try {
      const opened = window.open(url, '_system');
      if (opened) return;
    } catch (err) {
      /* window.open может быть заблокирован */
    }
    try {
      window.location.href = url;
    } catch (err) {
      /* остаётся ссылка в интерфейсе */
    }
  }
}
