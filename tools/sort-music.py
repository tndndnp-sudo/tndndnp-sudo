#!/usr/bin/env python3
"""sort-music.py — раскладка музыкальной библиотеки по папкам для флешки/магнитофона.

Что делает:
  * читает теги (mp3/flac/ogg/m4a/wma) через mutagen, при отсутствии тегов разбирает имя файла;
  * раскладывает треки по папкам (исполнитель / жанр / эпоха-язык / смешанно);
  * нумерует файлы и держит лимит треков в папке (дешёвые плееры не видят больше 99/999);
  * по желанию переписывает имена файлов и ID3-теги;
  * пишет m3u-плейлисты на каждую папку и общий;
  * собирает отчёт: дубликаты, файлы без тегов, битые/нечитаемые, счётчики по папкам.

Примеры:
  python3 sort-music.py src out --mode genre --max-per-folder 99
  python3 sort-music.py src out --mode mixed --ascii --fix-tags --dry-run

Зависимости: pip install mutagen  (без mutagen работает, но только по именам файлов)
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import os
import re
import shutil
import sys
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path

AUDIO_EXT = {".mp3", ".flac", ".ogg", ".oga", ".opus", ".m4a", ".aac", ".wma", ".wav", ".ape", ".wv"}
UNKNOWN_ARTIST = "Неизвестный исполнитель"
UNKNOWN_ERA = "Годы неизвестны"
OTHER = "Прочее"

# ---------------------------------------------------------------- теги

def _try_mutagen():
    try:
        import mutagen  # noqa: F401
        return mutagen
    except Exception:
        return None


MUTAGEN = _try_mutagen()


def read_tags(path: Path) -> dict:
    """Возвращает artist/title/album/year/genre/duration. Пустые значения — ''."""
    data = {"artist": "", "title": "", "album": "", "year": "", "genre": "", "duration": 0}
    if MUTAGEN is not None:
        try:
            f = MUTAGEN.File(str(path), easy=True)
            if f is not None and f.tags:
                for key, dest in (("artist", "artist"), ("title", "title"),
                                  ("album", "album"), ("genre", "genre")):
                    val = f.tags.get(key)
                    if val:
                        data[dest] = str(val[0]).strip()
                for key in ("date", "year", "originaldate"):
                    val = f.tags.get(key)
                    if val and re.search(r"(19|20)\d{2}", str(val[0])):
                        data["year"] = re.search(r"(19|20)\d{2}", str(val[0])).group(0)
                        break
                if getattr(f, "info", None) is not None:
                    data["duration"] = int(getattr(f.info, "length", 0) or 0)
        except Exception:
            pass
    return data


YEAR_IN_NAME = re.compile(r"(?<!\d)((?:19|20)\d{2})(?!\d)")


def parse_name(path: Path) -> dict:
    """Разбор «01. Исполнитель - Название (1998)» когда тегов нет."""
    stem = path.stem.replace("_", " ").strip()
    # ведущий год: «1998 - ...», «(1998) ...», «1998. ...»
    stem = re.sub(r"^\s*\(?((?:19|20)\d{2})\)?\s*[\.\-–—_)]\s*", "", stem)
    # ведущий номер трека: «01. ...», «01 - ...», «1) ...»
    stem = re.sub(r"^\s*\d{1,3}\s*[\.\-–—_)]\s*", "", stem).strip()
    artist = title = ""
    for sep in (" - ", " – ", " — ", "-"):
        if sep in stem:
            artist, title = stem.split(sep, 1)
            break
    if not title:
        title, artist = stem, ""
    year = ""
    m = YEAR_IN_NAME.search(stem)
    if m:
        year = m.group(1)
    return {"artist": artist.strip(), "title": title.strip(), "year": year}


# ---------------------------------------------------------------- имена

TRANSLIT = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh",
    "з": "z", "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o",
    "п": "p", "р": "r", "с": "s", "т": "t", "у": "u", "ф": "f", "х": "kh", "ц": "ts",
    "ч": "ch", "ш": "sh", "щ": "sch", "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu",
    "я": "ya",
}
BAD_CHARS = re.compile(r'[\\/:*?"<>|\x00-\x1f]')


def to_ascii(text: str) -> str:
    out = []
    for ch in text:
        low = ch.lower()
        if low in TRANSLIT:
            tr = TRANSLIT[low]
            out.append(tr.capitalize() if ch.isupper() and tr else tr)
        else:
            out.append(ch)
    return "".join(out)


ALLOWED_PUNCT = " -_.()[]&,!'#+№"


def clean(text: str, ascii_only: bool = False, limit: int = 90) -> str:
    text = BAD_CHARS.sub(" ", text or "")
    text = re.sub(r"\s+", " ", text).strip().strip(".")
    if ascii_only:
        text = to_ascii(text)
        text = unicodedata.normalize("NFKD", text)
        text = "".join(ch for ch in text if not unicodedata.combining(ch))
        text = "".join(ch if (ch.isascii() and (ch.isalnum() or ch in ALLOWED_PUNCT)) else " "
                       for ch in text)
    else:
        # сохраняем любые буквы (Kürşad, 蔡徐坤), выкидываем только мусорные символы
        text = "".join(ch if (ch.isalnum() or ch in ALLOWED_PUNCT) else " " for ch in text)
    text = re.sub(r"\s+", " ", text).strip(" .")
    if len(text) > limit:
        text = text[:limit].rstrip(" .")
    return text or "Без названия"


def has_cyrillic(text: str) -> bool:
    return bool(re.search(r"[А-Яа-яЁё]", text or ""))


JUNK = [
    re.compile(r"\(\s*(?:www\.)?[a-z0-9\-]+\.(?:net|com|ru|org|me|cc|io|biz|info)\s*\)", re.I),
    re.compile(r"\[\s*(?:www\.)?[a-z0-9\-]+\.(?:net|com|ru|org|me|cc|io|biz|info)\s*\]", re.I),
    re.compile(r"\b(?:hitmo|zaycev|mp3party|muzofond|hotplayer|muzmo|sefon)\b", re.I),
    re.compile(r"\s*\(\s*\d{1,2}\s*\)\s*$"),          # «(1)», «(2)» — копии файла
    re.compile(r"_{2,}"),
    re.compile(r"\s{2,}"),
]


NAME_ENCODINGS = ("utf-8", "cp1251", "cp866", "cp437", "utf-16-be", "utf-16-le", "latin-1")


def name_score(text: str) -> int:
    """Насколько строка похожа на нормальное имя, а не на кракозябры."""
    good = sum(1 for ch in text if ch.isalnum() or ch in " .-_()[]&,'")
    cyr = sum(1 for ch in text if "А" <= ch <= "я" or ch in "Ёё")
    bad = sum(1 for ch in text
              if ord(ch) > 0x250 and not ("А" <= ch <= "я" or ch in "Ёё"))
    # латиница и кириллица внутри одного слова — почти всегда признак битой кодировки
    mixed = 0
    for token in text.split():
        has_lat = any("a" <= ch.lower() <= "z" for ch in token)
        has_cyr = any("а" <= ch.lower() <= "я" or ch.lower() == "ё" for ch in token)
        if has_lat and has_cyr:
            mixed += 1
    return good + cyr * 2 - bad * 3 - mixed * 5


def decode_name(raw: bytes) -> str:
    """Угадывает кодировку имени файла из zip (cp866/cp1251/utf-8/перепутанный utf-16)."""
    best, best_score = None, None
    for enc in NAME_ENCODINGS:
        try:
            cand = raw.decode(enc)
        except Exception:
            continue
        score = name_score(cand)
        if best is None or score > best_score:
            best, best_score = cand, score
    return best if best is not None else raw.decode("utf-8", "replace")


def repair_name(text: str) -> str:
    """Чинит уже испорченное имя, если получается строка получше."""
    best, best_score = text, name_score(text)
    for src in ("latin-1", "cp437"):
        try:
            raw = text.encode(src)
        except Exception:
            continue
        cand = decode_name(raw)
        score = name_score(cand)
        if score > best_score:
            best, best_score = cand, score
    # байты UTF-16 прочитаны с другим порядком
    for enc, other in (("utf-16-le", "utf-16-be"), ("utf-16-be", "utf-16-le")):
        try:
            cand = text.encode(enc).decode(other)
        except Exception:
            continue
        score = name_score(cand)
        if score > best_score:
            best, best_score = cand, score
    return best


def cleanup(text: str) -> str:
    """Убирает следы качалок: «(hitmo.net)», «(1)», «___» и лишние пробелы."""
    out = repair_name(text or "")
    for pat in JUNK:
        out = pat.sub(" ", out)
    return re.sub(r"\s+", " ", out).strip(" -–—._")


# алфавитные группы: папки вида «05 А-Б»
LETTER_GROUPS = [
    ("01 0-9 A-F", "0123456789ABCDEF"),
    ("02 G-L", "GHIJKL"),
    ("03 M-R", "MNOPQR"),
    ("04 S-Z", "STUVWXYZ"),
    ("05 А-Б", "АБ"),
    ("06 В-Г", "ВГ"),
    ("07 Д-Е", "ДЕЁ"),
    ("08 Ж-З", "ЖЗ"),
    ("09 И-К", "ИЙК"),
    ("10 Л-М", "ЛМ"),
    ("11 Н-О", "НО"),
    ("12 П-Р", "ПР"),
    ("13 С-Т", "СТ"),
    ("14 У-Ц", "УФХЦ"),
    ("15 Ч-Ш", "ЧШ"),
    ("16 Щ-Я", "ЩЪЫЬЭЮЯ"),
]
LETTER_INDEX = {ch: name for name, chars in LETTER_GROUPS for ch in chars}


def bucket_letter(artist: str) -> str:
    name = cleanup(artist).strip()
    if not name or name == UNKNOWN_ARTIST:
        return "99 прочее"
    for ch in name:                      # первый осмысленный символ, а не кавычка/пробел
        if ch.isalnum():
            return LETTER_INDEX.get(ch.upper(), "99 прочее")
    return "99 прочее"


# ---------------------------------------------------------------- классификация

GENRE_RULES = [
    ("Шансон", ("шансон", "chanson", "блатн", "блат")),
    ("Русский рок", ("русский рок", "russian rock")),
    ("Рок и метал", ("rock", "metal", "punk", "гранж", "альтернатив", "рок", "метал", "панк")),
    ("Электроника и танцевальное", ("electronic", "electro", "house", "techno", "trance", "dance",
                                    "club", "edm", "dnb", "drum", "synth", "электрон", "танцев")),
    ("Хип-хоп и R&B", ("hip", "hop", "rap", "r&b", "rnb", "trap", "хип", "рэп")),
    ("Поп", ("pop", "поп", "диско", "disco")),
    ("Джаз и блюз", ("jazz", "blues", "soul", "funk", "джаз", "блюз", "соул", "фанк")),
    ("Классика и инструментал", ("classical", "classic", "instrumental", "piano", "orchestra",
                                 "классик", "инструментал", "оркестр", "фортепиано")),
    ("Саундтреки", ("soundtrack", "ost", "score", "саундтрек", "музыка из")),
    ("Фолк и этно", ("folk", "ethnic", "country", "фолк", "этно", "народн")),
]


def bucket_genre(tags: dict) -> str:
    hay = " ".join([tags.get("genre", ""), tags.get("album", ""), tags.get("artist", "")]).lower()
    for bucket, keys in GENRE_RULES:
        if any(k in hay for k in keys):
            return bucket
    return OTHER


def decade(year: str) -> str:
    if not year:
        return UNKNOWN_ERA
    y = int(year)
    return f"{(y // 10) * 10}-е"


def language_bucket(tags: dict) -> str:
    hay = " ".join([tags.get("artist", ""), tags.get("title", ""), tags.get("album", "")])
    return "Наше" if has_cyrillic(hay) else "Зарубежное"


# ---------------------------------------------------------------- сбор

@dataclass
class Track:
    src: Path
    artist: str
    title: str
    album: str
    year: str
    genre: str
    duration: int
    bucket: tuple[str, ...] = ()
    order: int = 0
    dupe_of: Path | None = None
    playlists: set = field(default_factory=set)


def scan(src: Path) -> list[Track]:
    tracks = []
    for path in sorted(src.rglob("*")):
        if not path.is_file() or path.suffix.lower() not in AUDIO_EXT:
            continue
        tags = read_tags(path)
        guess = parse_name(path)
        artist = cleanup(tags["artist"] or guess.get("artist", "")) or UNKNOWN_ARTIST
        title = cleanup(tags["title"] or guess.get("title", "")) or cleanup(path.stem)
        tracks.append(Track(
            src=path,
            artist=artist,
            title=title,
            album=tags["album"],
            year=tags["year"] or guess.get("year", ""),
            genre=tags["genre"],
            duration=tags["duration"],
        ))
    return tracks


def assign_buckets(tracks: list[Track], mode: str) -> None:
    for t in tracks:
        if mode == "artist":
            t.bucket = (clean(t.artist, ascii_only=ASCII, limit=60),)
        elif mode == "genre":
            genre = bucket_genre(vars(t))
            # без тегов жанр не угадать — такие треки идут по алфавиту, а не в общую свалку
            t.bucket = ((clean(bucket_letter(t.artist), ascii_only=ASCII, limit=60),)
                        if genre == OTHER else
                        (clean(genre, ascii_only=ASCII, limit=60),))
        elif mode == "era":
            t.bucket = (clean(f"{language_bucket(vars(t))} {decade(t.year)}", ascii_only=ASCII, limit=60),)
        elif mode == "letter":
            t.bucket = (clean(bucket_letter(t.artist), ascii_only=ASCII, limit=60),)
        else:  # mixed
            genre = bucket_genre(vars(t))
            if genre == OTHER or genre == "Поп":
                t.bucket = (clean("Сборники " + decade(t.year), ascii_only=ASCII, limit=60),)
            else:
                t.bucket = (clean(genre, ascii_only=ASCII, limit=60),)


def find_dupes(tracks: list[Track]) -> None:
    seen: dict[str, Track] = {}
    for t in tracks:
        key = re.sub(r"[^0-9a-zа-яё]+", "", (t.artist + t.title).lower())
        if key and key in seen:
            t.dupe_of = seen[key].src
        elif key:
            seen[key] = t


def target_name(track: Track) -> str:
    base = f"{track.artist} - {track.title}"
    return clean(base, ascii_only=ASCII, limit=76)


def plan(tracks: list[Track], max_per_folder: int) -> list[tuple[Track, Path]]:
    """Возвращает пары (трек, путь назначения)."""
    plan: list[tuple[Track, Path]] = []
    used: set[Path] = set()
    by_bucket: dict[tuple[str, ...], list[Track]] = {}
    for t in tracks:
        if t.dupe_of is None:
            by_bucket.setdefault(t.bucket, []).append(t)

    for bucket, items in by_bucket.items():
        items.sort(key=lambda x: (x.artist.lower(), x.album.lower(), x.title.lower()))
        for chunk_i in range(0, len(items), max_per_folder if max_per_folder > 0 else len(items)):
            chunk = items[chunk_i:chunk_i + (max_per_folder if max_per_folder > 0 else len(items))]
            folder = Path(*bucket)
            if max_per_folder > 0 and len(items) > max_per_folder:
                part = clean(f"{bucket[-1]} ({chunk_i // max_per_folder + 1})",
                             ascii_only=ASCII, limit=60)
                folder = Path(*bucket[:-1]) / part
            for i, t in enumerate(chunk, start=1):
                name = target_name(t)
                if NUMBERING:
                    name = f"{i:03d} - {name}"
                dest = OUT / folder / f"{name}{t.src.suffix.lower()}"
                n = 2
                while dest in used or dest.exists():
                    dest = OUT / folder / f"{name} ({n}){t.src.suffix.lower()}"
                    n += 1
                used.add(dest)
                plan.append((t, dest))
    return plan


def write_playlists(pairs: list[tuple[Track, Path]]) -> None:
    per_folder: dict[Path, list[Path]] = {}
    for _, dest in pairs:
        per_folder.setdefault(dest.parent, []).append(dest)
    for folder, files in per_folder.items():
        files = sorted(files)
        for name in ("playlist.m3u8", "playlist.m3u"):
            rel_root = os.path.relpath(folder, OUT)
            lines = ["#EXTM3U"]
            for f in files:
                lines.append(os.path.relpath(f, folder).replace(os.sep, "/"))
            target = OUT / rel_root / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text("\r\n".join(lines) + "\r\n", encoding="utf-8")
    all_lines = ["#EXTM3U"] + [os.path.relpath(d, OUT).replace(os.sep, "/") for _, d in
                               sorted(pairs, key=lambda p: str(p[1]))]
    (OUT / "all-tracks.m3u8").write_text("\r\n".join(all_lines) + "\r\n", encoding="utf-8")


def write_report(tracks: list[Track], pairs: list[tuple[Track, Path]]) -> None:
    folders: dict[str, int] = {}
    for _, dest in pairs:
        folders[str(dest.parent.relative_to(OUT))] = folders.get(str(dest.parent.relative_to(OUT)), 0) + 1
    total_size = sum(p[0].src.stat().st_size for p in pairs) / (1024 ** 3)

    with (OUT / "report.csv").open("w", newline="", encoding="utf-8-sig") as fh:
        w = csv.writer(fh, delimiter=";")
        w.writerow(["папка", "файл", "исполнитель", "название", "альбом", "год", "жанр",
                    "длительность", "дубликат_для"])
        for t, dest in pairs:
            w.writerow([dest.parent.relative_to(OUT), dest.name, t.artist, t.title, t.album,
                        t.year, t.genre, f"{t.duration // 60}:{t.duration % 60:02d}", ""])
        for t in tracks:
            if t.dupe_of:
                w.writerow(["_Дубликаты", t.src.name, t.artist, t.title, t.album, t.year,
                            t.genre, "", str(t.dupe_of)])

    no_tags = [t for t in tracks if not t.album and not t.genre]
    lines = [
        "# Отчёт по раскладке",
        "",
        f"- всего аудиофайлов: **{len(tracks)}**",
        f"- разложено: **{len(pairs)}**",
        f"- дубликатов: **{len(tracks) - len(pairs)}**",
        f"- без тегов (разобрано по имени файла): **{len(no_tags)}**",
        f"- объём: **{total_size:.2f} ГБ**",
        f"- лимит файлов в папке: **{MAX_PER_FOLDER if MAX_PER_FOLDER > 0 else 'без лимита'}**",
        "",
        "## Папки",
        "",
        "| папка | треков |",
        "| --- | --- |",
    ]
    for folder, count in sorted(folders.items()):
        lines.append(f"| {folder} | {count} |")
    if no_tags:
        lines += ["", "## Без тегов", ""]
        lines += [f"- {t.src.name} → {t.artist} — {t.title}" for t in no_tags[:200]]
    (OUT / "report.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


def fix_tags(track: Track, dest: Path) -> None:
    if MUTAGEN is None:
        return
    try:
        audio = MUTAGEN.File(str(dest), easy=True)
        if audio is None:
            return
        if audio.tags is None:
            audio.add_tags()
        audio.tags["artist"] = track.artist
        audio.tags["title"] = track.title
        if track.album:
            audio.tags["album"] = track.album
        if track.year:
            audio.tags["date"] = track.year
        if track.genre:
            audio.tags["genre"] = track.genre
        audio.save()
    except Exception as exc:  # noqa: BLE001
        print(f"  ! теги не записались для {dest.name}: {exc}", file=sys.stderr)


def main() -> int:
    global ASCII, OUT, NUMBERING, MAX_PER_FOLDER
    ap = argparse.ArgumentParser(description="Раскладка музыки по папкам для флешки/магнитофона")
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--mode", choices=("letter", "artist", "genre", "era", "mixed"), default="letter")
    ap.add_argument("--max-per-folder", type=int, default=99, help="0 — без лимита")
    ap.add_argument("--ascii", action="store_true", help="имена папок и файлов латиницей")
    ap.add_argument("--fix-tags", action="store_true", help="переписать ID3 по разобранным данным")
    ap.add_argument("--move", action="store_true", help="переносить вместо копирования")
    ap.add_argument("--dry-run", action="store_true", help="только показать план")
    args = ap.parse_args()

    ASCII = args.ascii
    OUT = Path(args.out).resolve()
    NUMBERING = args.max_per_folder >= 0
    MAX_PER_FOLDER = args.max_per_folder
    src = Path(args.src).resolve()

    if not src.is_dir():
        print(f"нет такой папки: {src}", file=sys.stderr)
        return 2
    if MUTAGEN is None:
        print("! mutagen не установлен — читаю только имена файлов (pip install mutagen)")

    tracks = scan(src)
    print(f"найдено треков: {len(tracks)}")
    assign_buckets(tracks, args.mode)
    find_dupes(tracks)
    pairs = plan(tracks, args.max_per_folder)
    print(f"к раскладке: {len(pairs)}, дубликатов: {len(tracks) - len(pairs)}")

    if args.dry_run:
        for t, dest in pairs[:50]:
            print(f"  {t.src.name}  →  {dest.relative_to(OUT)}")
        if len(pairs) > 50:
            print(f"  … и ещё {len(pairs) - 50}")
        return 0

    OUT.mkdir(parents=True, exist_ok=True)
    for i, (track, dest) in enumerate(pairs, start=1):
        dest.parent.mkdir(parents=True, exist_ok=True)
        if args.move:
            shutil.move(str(track.src), str(dest))
        else:
            shutil.copy2(str(track.src), str(dest))
        if args.fix_tags:
            fix_tags(track, dest)
        if i % 25 == 0 or i == len(pairs):
            print(f"  {i}/{len(pairs)}")

    dupes_dir = OUT / "_Дубликаты" if not ASCII else OUT / "_duplicates"
    for t in tracks:
        if t.dupe_of:
            dupes_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(str(t.src), str(dupes_dir / t.src.name))

    write_playlists(pairs)
    write_report(tracks, pairs)
    print(f"готово: {OUT}")
    return 0


if __name__ == "__main__":
    ASCII = False
    OUT = Path(".")
    NUMBERING = True
    MAX_PER_FOLDER = 99
    sys.exit(main())
