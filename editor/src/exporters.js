// Сохранение .txt на телефон и чтение .txt обратно.
//
// В APK (Capacitor) файл пишется во временную папку и отдаётся в системное
// «Поделиться» — оттуда его можно отправить в Telegram/чат или сохранить
// в «Файлы». В обычном браузере работает скачивание ссылкой.

const isNative = () => {
  const cap = globalThis.Capacitor;
  return !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
};

async function saveNative(text, name) {
  const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
    import('@capacitor/filesystem'),
    import('@capacitor/share'),
  ]);

  const { uri } = await Filesystem.writeFile({
    path: name,
    data: text,
    directory: Directory.Cache,
    encoding: Encoding.UTF8,
  });

  await Share.share({
    title: name,
    text: 'Контент для «Грязь: Арена»',
    url: uri,
    files: [uri],
    dialogTitle: 'Куда сохранить .txt?',
  });

  return 'share';
}

function saveBrowser(text, name) {
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'download';
}

/**
 * Сохраняет текст в файл. Возвращает способ: 'share' | 'download'.
 * @param {string} text
 * @param {string} name
 */
export async function saveTextFile(text, name) {
  if (isNative()) {
    try {
      return await saveNative(text, name);
    } catch (err) {
      // пользователь мог просто закрыть «Поделиться» — не считаем это ошибкой
      if (err && /cancel/i.test(String(err.message || ''))) return 'cancel';
      throw err;
    }
  }
  return saveBrowser(text, name);
}

/** Копирует текст в буфер обмена (запасной способ «отдать» файл). */
export async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (err) {
    /* ниже — запасной путь */
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', 'readonly');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand && document.execCommand('copy');
    area.remove();
    return !!ok;
  } catch (err) {
    return false;
  }
}

/** Читает выбранный в файловой системе .txt. */
export function readTextFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('Файл не выбран'));
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      reject(new Error('Файл слишком большой (больше 2 МБ)'));
      return;
    }
    if (typeof file.text === 'function') {
      file.text().then(resolve, reject);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Не получилось прочитать файл'));
    reader.readAsText(file);
  });
}
