#!/usr/bin/env python3
"""unzip-songs.py — распаковка zip с музыкой с починкой русских имён.

Обычный `unzip` ломает имена из старых zip (cp866/cp1251): на выходе получаются
«Áóëàíîâà Òàíÿ» или «㠄㰄䌄䀄». Скрипт угадывает кодировку по каждой записи
и раскладывает файлы с читаемыми именами. Вложенные zip тоже распаковывает.

  python3 tools/unzip-songs.py archive.zip /tmp/in
"""

from __future__ import annotations

import importlib.util
import sys
import zipfile
from pathlib import Path

_spec = importlib.util.spec_from_file_location(
    "sort_music", Path(__file__).with_name("sort-music.py"))
sort_music = importlib.util.module_from_spec(_spec)
sys.modules["sort_music"] = sort_music
_spec.loader.exec_module(sort_music)

AUDIO_EXT = {".mp3", ".flac", ".ogg", ".oga", ".opus", ".m4a", ".aac", ".wma", ".wav", ".ape", ".wv"}


def safe_parts(name: str) -> list[str]:
    parts = []
    for part in name.replace("\\", "/").split("/"):
        part = part.strip().strip(".")
        if not part or part in ("..", "."):
            continue
        parts.append("".join(ch for ch in part if ch.isprintable()).strip())
    return [p for p in parts if p]


def extract(zip_path: Path, out_dir: Path, depth: int = 0, stats: dict | None = None) -> dict:
    stats = stats if stats is not None else {"files": 0, "repaired": 0, "nested": 0}
    with zipfile.ZipFile(zip_path, metadata_encoding="cp437") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            if info.flag_bits & 0x800:
                raw = info.filename.encode("utf-8", "replace")   # в архиве честный UTF-8
                name = info.filename
            else:
                raw = info.filename.encode("cp437", "replace")
                name = sort_music.decode_name(raw)
                if name != info.filename:
                    stats["repaired"] += 1
            parts = safe_parts(name)
            if not parts:
                continue
            dest = out_dir.joinpath(*parts)
            dest.parent.mkdir(parents=True, exist_ok=True)
            with zf.open(info) as src, open(dest, "wb") as dst:
                while True:
                    chunk = src.read(1 << 20)
                    if not chunk:
                        break
                    dst.write(chunk)
            stats["files"] += 1
            if dest.suffix.lower() == ".zip" and depth < 3:
                stats["nested"] += 1
                extract(dest, dest.with_suffix("").with_name(dest.stem + "_extracted"), depth + 1, stats)
    return stats


def main() -> int:
    if len(sys.argv) < 3:
        print(__doc__)
        return 2
    src, out = Path(sys.argv[1]), Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    total = {"files": 0, "repaired": 0, "nested": 0}
    zips = [src] if src.is_file() else sorted(src.rglob("*.zip"))
    for z in zips:
        st = extract(z, out, 0, total)
        print(f"{z.name}: файлов {st['files']}, починено имён {st['repaired']}, вложенных zip {st['nested']}")
    print(f"итого файлов: {total['files']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
