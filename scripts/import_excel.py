"""Excel datasetni (parcha + kitob nomi) bazaga import qiladi.

    python scripts/import_excel.py data/dataset.xlsx
    python scripts/import_excel.py data/dataset.xlsx --excerpt-col Parcha --title-col Kitob

Ustun nomlari berilmasa, birinchi ustun parcha, ikkinchisi kitob nomi deb olinadi.
Qayta ishga tushirish xavfsiz: mavjud kitob va parchalar takrorlanmaydi.
"""
import argparse
import os
import pathlib
import re
import sys

import psycopg
from openpyxl import load_workbook


def clean_text(s: str) -> str:
    """OCR matnini yengil tozalash: qatordagi bo'g'in ko'chirishlarini birlashtirish, bo'shliqlar."""
    s = s.replace("­", "")                      # yumshoq defis
    s = re.sub(r"(\w)-\s*\n\s*(\w)", r"\1\2", s)      # "сўз-\nлар" -> "сўзлар"
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s+([,.;:!?»)])", r"\1", s)
    s = re.sub(r"([«(])\s+", r"\1", s)
    return s.strip()


def title_key(title: str) -> str:
    t = title.lower()
    t = re.sub(r"[«»\"“”„'‘’`ʻʼ]", "", t)
    t = re.sub(r"\s+", " ", t)
    return t.strip(" .")


def clean_title(title: str) -> str:
    t = re.sub(r"\s+", " ", title).strip()
    return t.strip("«»\"“” ")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("xlsx", type=pathlib.Path)
    ap.add_argument("--sheet", default=None)
    ap.add_argument("--excerpt-col", default=None, help="parcha ustuni nomi (sarlavha)")
    ap.add_argument("--title-col", default=None, help="kitob nomi ustuni nomi (sarlavha)")
    ap.add_argument("--min-length", type=int, default=40, help="bundan qisqa parchalar o'tkazib yuboriladi")
    args = ap.parse_args()

    url = os.environ.get("DATABASE_URL")
    if not url:
        sys.exit("DATABASE_URL o'rnatilmagan")

    wb = load_workbook(args.xlsx, read_only=True, data_only=True)
    ws = wb[args.sheet] if args.sheet else wb.worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() if h is not None else "" for h in next(rows)]

    def col(name, default):
        if name is None:
            return default
        if name not in header:
            sys.exit(f"'{name}' ustuni topilmadi. Mavjud: {header}")
        return header.index(name)

    ei, ti = col(args.excerpt_col, 0), col(args.title_col, 1)

    stats = {"rows": 0, "skipped": 0, "books_new": 0, "excerpts_new": 0}
    with psycopg.connect(url) as conn:
        for row in rows:
            stats["rows"] += 1
            raw = row[ei] if ei < len(row) else None
            title = row[ti] if ti < len(row) else None
            if not raw or not title:
                stats["skipped"] += 1
                continue
            raw, title = str(raw), clean_title(str(title))
            text = clean_text(raw)
            if len(text) < args.min_length:
                stats["skipped"] += 1
                continue

            book = conn.execute(
                """INSERT INTO books (title, title_key) VALUES (%s, %s)
                   ON CONFLICT (title_key) DO NOTHING RETURNING id""",
                (title, title_key(title)),
            ).fetchone()
            if book:
                stats["books_new"] += 1
                book_id = book[0]
            else:
                book_id = conn.execute(
                    "SELECT id FROM books WHERE title_key = %s", (title_key(title),)
                ).fetchone()[0]

            exc = conn.execute(
                """INSERT INTO excerpts (book_id, text_raw, text, source) VALUES (%s, %s, %s, %s)
                   ON CONFLICT (book_id, text) DO NOTHING RETURNING id""",
                (book_id, raw, text, args.xlsx.name),
            ).fetchone()
            if exc:
                stats["excerpts_new"] += 1
                conn.execute(
                    "INSERT INTO questions (type, excerpt_id) VALUES ('excerpt_book', %s) ON CONFLICT DO NOTHING",
                    (exc[0],),
                )

    print(
        f"Qatorlar: {stats['rows']}, o'tkazib yuborildi: {stats['skipped']}, "
        f"yangi kitoblar: {stats['books_new']}, yangi parchalar: {stats['excerpts_new']}"
    )


if __name__ == "__main__":
    main()
