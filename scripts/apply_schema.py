"""db/schema.sql ni DATABASE_URL dagi bazaga qo'llaydi.

    python scripts/apply_schema.py
"""
import os
import pathlib

import psycopg

SCHEMA = pathlib.Path(__file__).resolve().parent.parent / "db" / "schema.sql"

url = os.environ.get("DATABASE_URL")
if not url:
    raise SystemExit("DATABASE_URL o'rnatilmagan (.env.local dan oling yoki export qiling)")

with psycopg.connect(url) as conn:
    conn.execute(SCHEMA.read_text(encoding="utf-8"))
print("Sxema qo'llandi.")
