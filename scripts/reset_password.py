"""Foydalanuvchi parolini admin tomonidan tiklash (email orqali tiklash yo'q).

    python scripts/reset_password.py <login yoki email>

Yangi vaqtinchalik parol yaratiladi va ekranga chiqariladi. Uni foydalanuvchiga bering:
u kirgach, Profil sahifasida o'z parolini o'rnatadi. Foydalanuvchining barcha sessiyalari
yopiladi va bloklash (agar bo'lsa) olib tashlanadi.
"""
import os
import pathlib
import secrets
import sys

import psycopg

# Parol xeshi saytdagi bilan aynan bir xil bo'lishi uchun api/index.py dagi funksiya ishlatiladi.
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent))
from api.index import hash_password  # noqa: E402

if len(sys.argv) != 2:
    raise SystemExit(__doc__)

url = os.environ.get("DATABASE_URL")
if not url:
    raise SystemExit("DATABASE_URL o'rnatilmagan (.env.local dan oling yoki export qiling)")

ident = sys.argv[1].strip().lower()

# O'qishda adashmaslik uchun o'xshash belgilar (0/o, 1/l/i) chiqarilgan.
# Sayt talabiga ko'ra parolda ham harf, ham raqam bo'lishi shart.
letters, digits = "abcdefghjkmnpqrstuvwxyz", "23456789"
while True:
    temp = "".join(secrets.choice(letters + digits) for _ in range(10))
    if any(c in letters for c in temp) and any(c in digits for c in temp):
        break

with psycopg.connect(url) as conn:
    row = conn.execute(
        "UPDATE players SET password_hash = %s, failed_logins = 0, locked_until = NULL "
        "WHERE login = %s OR email = %s RETURNING id, first_name, last_name, login",
        (hash_password(temp), ident, ident),
    ).fetchone()
    if not row:
        raise SystemExit(f"Foydalanuvchi topilmadi: {ident}")
    conn.execute("DELETE FROM sessions WHERE player_id = %s", (row[0],))

print(f"{row[1]} {row[2]} (@{row[3]}) uchun vaqtinchalik parol: {temp}")
