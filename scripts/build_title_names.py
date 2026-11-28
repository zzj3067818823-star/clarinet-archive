#!/usr/bin/env python3
"""Apply the reviewed Chinese title mapping and require complete coverage."""
from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / "src" / "lib" / "imslp-data.json"
MAPPING = ROOT / "scripts" / "title-names.json"
records = json.loads(DATA.read_text(encoding="utf-8"))
mapping = json.loads(MAPPING.read_text(encoding="utf-8"))

missing = sorted({record["originalTitle"] for record in records if not re.search(r"[\u3400-\u9fff]", record["title"]) and record["originalTitle"] not in mapping})
originals = {record["originalTitle"] for record in records}
unused = sorted(set(mapping) - originals)
if missing or unused:
    if missing:
        print("Missing mappings:")
        print("\n".join(missing))
    if unused:
        print("Unused mappings:")
        print("\n".join(unused))
    raise RuntimeError(f"Title mapping validation failed: {len(missing)} missing, {len(unused)} unused")

for record in records:
    if not re.search(r"[\u3400-\u9fff]", record["title"]):
        record["title"] = mapping[record["originalTitle"]]

assert all(re.search(r"[\u3400-\u9fff]", record["title"]) for record in records)
DATA.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"Applied {len(mapping)} Chinese titles; all {len(records)} records now have Chinese names")
