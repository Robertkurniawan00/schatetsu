"""
Schatetsu — Python Curriculum & SQLite Schema Integrity Runner
"""

import json
import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BASE_DIR / "data"
SCHEMA_PATH = BASE_DIR / "db" / "schatetsu_schema.sql"


def validate() -> None:
    files = [
        "hiragana.json",
        "katakana.json",
        "vocabulary.json",
        "kanji.json",
        "grammar.json",
        "characters.json",
        "textbooks.json",
        "jlpt_levels.json",
        "campaign_levels.json",
    ]
    counts = {}
    for name in files:
        data = json.loads((DATA_DIR / name).read_text(encoding="utf-8"))
        assert isinstance(data, list) and len(data) > 0, f"{name} invalid"
        counts[name] = len(data)

    conn = sqlite3.connect(":memory:")
    conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
    tables = [
        row[0]
        for row in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()
    ]
    conn.close()

    print("=== PYTHON CURRICULUM & SQLITE REPORT ===")
    print(f"JSON datasets verified: {len(counts)} ({sum(counts.values())} entries)")
    print(f"SQLite tables verified: {len(tables)} ({', '.join(tables)})")


if __name__ == "__main__":
    validate()
