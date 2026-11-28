#!/usr/bin/env python3
"""Report Chinese title coverage in the bundled catalogue."""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
records = json.loads((ROOT / "src/lib/imslp-data.json").read_text(encoding="utf-8"))
missing = [record for record in records if not re.search(r"[\u3400-\u9fff]", record["title"])]
unique = sorted({record["originalTitle"] for record in missing}, key=str.casefold)
prefixes = Counter(re.split(r"[,(:]", title, maxsplit=1)[0] for title in unique)
print(f"Records: {len(records)}")
print(f"Records without Chinese title: {len(missing)}")
print(f"Unique original titles without Chinese: {len(unique)}")
print("\nMost common title stems:")
for stem, count in prefixes.most_common(80):
    print(f"{count:3}\t{stem}")
print("\nMissing titles:")
for title in unique:
    print(title)
