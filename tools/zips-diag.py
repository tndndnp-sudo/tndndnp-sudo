#!/usr/bin/env python3
"""Диагностика имён внутри zip: почему получаются «?»."""
import sys
import zipfile
from pathlib import Path

out = Path(sys.argv[2]) if len(sys.argv) > 2 else Path("/tmp/diag.txt")
lines = []
zips = sorted(Path(sys.argv[1]).rglob("*.zip"))
for z in zips:
    with zipfile.ZipFile(z, metadata_encoding="cp437") as zf:
        for info in zf.infolist():
            if info.is_dir():
                continue
            flagged = bool(info.flag_bits & 0x800)
            raw = info.filename.encode("utf-8", "replace") if flagged else info.filename.encode("cp437", "replace")
            lines.append(f"{z.name} | flag={int(flagged)} | name={info.filename!r} | raw={raw[:48].hex()}")
lines.append(f"всего записей: {len(lines)}")
out.write_text("\n".join(lines[:400] + lines[-2:]), encoding="utf-8")
print(out)
