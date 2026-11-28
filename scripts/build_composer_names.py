#!/usr/bin/env python3
"""Build and apply the complete Chinese composer-name mapping."""
from __future__ import annotations

import json
import re
from pathlib import Path

from composer_translations import FULL_NAMES, transliterate

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src" / "lib" / "imslp-data.json"
MAPPING = ROOT / "scripts" / "composer-names.json"
records = json.loads(DATA.read_text(encoding="utf-8"))
saved_mapping = json.loads(MAPPING.read_text(encoding="utf-8")) if MAPPING.exists() else {}

mapping: dict[str, str] = {}
errors = []
for record in records:
    label = record["composer"]
    english = label.split(" / ")[-1]
    existing = saved_mapping.get(english) or (label.split(" / ")[0] if " / " in label else None)
    try:
        mapping[english] = FULL_NAMES.get(english) or existing or transliterate(english)
    except KeyError as error:
        errors.append(str(error))
if errors:
    raise RuntimeError("\n".join(errors))

missing = [name for name, chinese in mapping.items() if not re.search(r"[\u3400-\u9fff]", chinese)]
if missing:
    raise RuntimeError(f"Names still without Chinese: {missing}")

MAPPING.write_text(json.dumps(mapping, ensure_ascii=False, indent=2, sort_keys=True) + "\n", encoding="utf-8")
for record in records:
    english = record["composer"].split(" / ")[-1]
    record["composer"] = f"{mapping[english]} / {english}"
records.sort(key=lambda row: (row["composer"].split(" / ")[0], row["originalTitle"]))
DATA.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Applied Chinese names to {len(mapping)} composer labels across {len(records)} records")
