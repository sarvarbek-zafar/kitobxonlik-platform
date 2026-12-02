"""db/schema.sql ni bazaga qo'llaydi va natijani tekshiradi.

    python scripts/apply_schema.py

DATABASE_URL_UNPOOLED (Neon to'g'ridan-to'g'ri ulanishi) bo'lsa, o'sha ishlatiladi —
sxema o'zgarishlari uchun pooler'dan ko'ra to'g'ridan-to'g'ri ulanish ishonchliroq.
Aks holda DATABASE_URL. Qayta ishga tushirish xavfsiz.
"""
import os
import pathlib

import psycopg

ROOT = pathlib.Path(__file__).resolve().parent.parent
SCHEMA = ROOT / "db" / "schema.sql"
TABLES = ["books", "excerpts", "questions", "players", "sessions", "rounds", "round_items", "audit_log", "book_lists", "book_list_items"]

url = os.environ.get("DATABASE_URL_UNPOOLED") or os.environ.get("DATABASE_URL")
if not url:
    raise SystemExit("DATABASE_URL o'rnatilmagan (.env.local dan oling yoki export qiling)")

with psycopg.connect(url) as conn:
    conn.execute(SCHEMA.read_text(encoding="utf-8"))
    version = conn.execute("SHOW server_version").fetchone()[0]
    missing = [t for t in TABLES if conn.execute("SELECT to_regclass(%s)", (f"public.{t}",)).fetchone()[0] is None]
    counts = conn.execute(
        "SELECT (SELECT count(*) FROM books), (SELECT count(*) FROM excerpts), "
        "(SELECT count(*) FROM questions WHERE is_active), (SELECT count(*) FROM players)"
    ).fetchone()

if missing:
    raise SystemExit(f"Xato: jadvallar yaratilmadi: {', '.join(missing)}")
print(f"Sxema qo'llandi (Postgres {version}). Jadvallar: {len(TABLES)}/{len(TABLES)}.")
print(f"Kitoblar: {counts[0]}, parchalar: {counts[1]}, faol savollar: {counts[2]}, o'yinchilar: {counts[3]}")
if counts[0] < 4 or counts[2] == 0:
    print("Eslatma: o'yin uchun kamida 4 ta kitob va savollar kerak — scripts/import_excel.py bilan import qiling.")
