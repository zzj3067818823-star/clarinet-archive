#!/usr/bin/env python3
"""Report composer translation coverage in the bundled catalogue."""
import json
import re
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
records = json.loads((ROOT / "src/lib/imslp-data.json").read_text(encoding="utf-8"))
counts = Counter(record["composer"] for record in records)
missing = sorted((name for name in counts if not re.search(r"[\u3400-\u9fff]", name)), key=str.casefold)
print(f"Records: {len(records)}")
print(f"Unique composer labels: {len(counts)}")
print(f"Labels without Chinese: {len(missing)}")
print(f"Records without Chinese composer name: {sum(counts[name] for name in missing)}")
for name in missing:
    print(f"{counts[name]:3}\t{name}")
