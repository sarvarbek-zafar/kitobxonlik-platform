"""Kitobxonlik platformasi backend'i (FastAPI).

Vercel'da Python serverless funksiya sifatida ishlaydi; barcha yo'llar /api/py/ ostida.
Lokal: `npm run dev` (Next.js + uvicorn birga) yoki `uvicorn api.index:app --reload --port 8000`.
"""

import hashlib
import hmac
import os
import random
import re
import secrets
from contextlib import contextmanager
from typing import Literal
from uuid import UUID

import psycopg
from fastapi import FastAPI, HTTPException, Request, Response
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

ROUND_SIZE = 10
OPTIONS_PER_QUESTION = 4
TIMED_LIMIT_MS = 30_000  # vaqtli raundda bitta savolga 30 soniya

SESSION_COOKIE = "kx_session"
SESSION_DAYS = 30
MAX_FAILED_LOGINS = 5      # ketma-ket noto'g'ri urinishlar
LOCK_MINUTES = 15          # shundan so'ng akkaunt vaqtincha bloklanadi
PASSWORD_MIN = 8

app = FastAPI(
    title="Kitobxonlik API",
    docs_url="/api/py/docs",
    openapi_url="/api/py/openapi.json",
)


@contextmanager
def db():
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise HTTPException(500, "DATABASE_URL o'rnatilmagan")
    # Serverless uchun: har so'rovda qisqa ulanish (Neon'ning pooled URL'i bilan ishlating).
    # prepare_threshold=None — PgBouncer (transaction mode) bilan mos bo'lishi uchun.
    with psycopg.connect(url, row_factory=dict_row, prepare_threshold=None) as conn:
        yield conn


# ---------- Modellar ----------

class RegisterIn(BaseModel):
    first_name: str = Field(min_length=1, max_length=50)
    last_name: str = Field(min_length=1, max_length=50)
    phone: str = Field(min_length=7, max_length=25)
    email: str = Field(min_length=5, max_length=120)
    login: str = Field(min_length=3, max_length=30)
    password: str = Field(min_length=1, max_length=128)


class LoginIn(BaseModel):
    login: str = Field(min_length=1, max_length=120)   # login yoki email
    password: str = Field(min_length=1, max_length=128)


class ChangePasswordIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=1, max_length=128)


class RoundIn(BaseModel):
    mode: Literal["practice", "timed"] = "practice"


class AnswerIn(BaseModel):
    position: int = Field(ge=0)
    book_id: int
    time_ms: int | None = Field(default=None, ge=0)


@app.get("/api/py/health")
def health():
    with db() as conn:
        row = conn.execute(
            "SELECT (SELECT count(*) FROM books) AS books, (SELECT count(*) FROM excerpts) AS excerpts"
        ).fetchone()
    return {"ok": True, **row}


# ---------- Avtorizatsiya ----------

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


def norm_email(email: str) -> str:
    e = email.strip().lower()
    if not EMAIL_RE.match(e):
        raise HTTPException(422, "Email manzili noto'g'ri")
    return e


def norm_phone(phone: str) -> str:
    """O'zbekiston raqami: +998XXXXXXXXX. 9 xonali (90 123 45 67) yozilsa, 998 qo'shiladi."""
    d = re.sub(r"\D", "", phone)
    if len(d) == 9:
        d = "998" + d
    if len(d) != 12 or not d.startswith("998"):
        raise HTTPException(422, "Telefon raqami noto'g'ri. Masalan: +998 90 123 45 67")
    return "+" + d


def norm_name(name: str, label: str) -> str:
    n = re.sub(r"\s+", " ", name).strip()
    if not n:
        raise HTTPException(422, f"{label} kiritilmagan")
    return n


LOGIN_RE = re.compile(r"^[a-z0-9_.]{3,30}$")


def norm_login(login: str) -> str:
    v = login.strip().lower()
    if not LOGIN_RE.match(v):
        raise HTTPException(422, "Login 3-30 ta belgidan iborat bo'lsin: lotin harflari, raqamlar, _ yoki .")
    return v


def check_password(pw: str) -> None:
    if len(pw) < PASSWORD_MIN:
        raise HTTPException(422, f"Parol kamida {PASSWORD_MIN} ta belgidan iborat bo'lsin")
    if pw.isdigit() or pw.isalpha():
        raise HTTPException(422, "Parolda ham harf, ham raqam bo'lsin")


# Parol xeshi: scrypt (Python standart kutubxonasi), har parolga alohida tasodifiy "tuz".
SCRYPT_N, SCRYPT_R, SCRYPT_P = 2**14, 8, 1


def hash_password(pw: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(pw.encode(), salt=salt, n=SCRYPT_N, r=SCRYPT_R, p=SCRYPT_P, dklen=32)
    return f"scrypt${SCRYPT_N}${SCRYPT_R}${SCRYPT_P}${salt.hex()}${dk.hex()}"


def verify_password(pw: str, stored: str) -> bool:
    try:
        algo, n, r, p, salt, dk = stored.split("$")
        if algo != "scrypt":
            return False
        calc = hashlib.scrypt(pw.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p), dklen=len(dk) // 2)
        return hmac.compare_digest(calc.hex(), dk)
    except (ValueError, TypeError):
        return False


# Bazada mavjud bo'lmagan login uchun ham shuncha vaqt sarflash (login borligini vaqtdan bilib bo'lmasin)
_DUMMY_HASH = hash_password("dummy-password-1")


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def start_session(conn, response: Response, player_id) -> None:
    token = secrets.token_urlsafe(32)
    conn.execute(
        "INSERT INTO sessions (token_hash, player_id, expires_at) "
        "VALUES (%s, %s, now() + make_interval(days => %s))",
        (_token_hash(token), player_id, SESSION_DAYS),
    )
    conn.execute("DELETE FROM sessions WHERE player_id = %s AND expires_at < now()", (player_id,))
    response.set_cookie(
        SESSION_COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True, samesite="lax",
        secure=os.environ.get("VERCEL") == "1", path="/",
    )


PLAYER_COLS = "id, first_name, last_name, phone, email, login"


@app.post("/api/py/auth/register")
def register(body: RegisterIn, response: Response):
    first, last = norm_name(body.first_name, "Ism"), norm_name(body.last_name, "Familiya")
    email, phone, login = norm_email(body.email), norm_phone(body.phone), norm_login(body.login)
    check_password(body.password)
    with db() as conn:
        taken = conn.execute(
            "SELECT login = %s AS l, email = %s AS e, phone = %s AS p FROM players "
            "WHERE login = %s OR email = %s OR phone = %s",
            (login, email, phone, login, email, phone),
        ).fetchall()
        if any(t["l"] for t in taken):
            raise HTTPException(409, "Bu login band. Boshqasini tanlang.")
        if any(t["e"] for t in taken):
            raise HTTPException(409, "Bu email bilan allaqachon ro'yxatdan o'tilgan. \"Kirish\" bo'limidan foydalaning.")
        if any(t["p"] for t in taken):
            raise HTTPException(409, "Bu telefon raqami boshqa akkauntga bog'langan.")
        try:
            player = conn.execute(
                f"""INSERT INTO players (first_name, last_name, phone, email, login, password_hash)
                    VALUES (%s, %s, %s, %s, %s, %s) RETURNING {PLAYER_COLS}""",
                (first, last, phone, email, login, hash_password(body.password)),
            ).fetchone()
        except psycopg.errors.UniqueViolation:
            raise HTTPException(409, "Bu login, email yoki telefon allaqachon ro'yxatdan o'tgan.")
        start_session(conn, response, player["id"])
    return {"player": player}


@app.post("/api/py/auth/login")
def login(body: LoginIn, response: Response):
    ident = body.login.strip().lower()
    bad = HTTPException(401, "Login yoki parol noto'g'ri")
    with db() as conn:
        row = conn.execute(
            f"""SELECT {PLAYER_COLS}, password_hash, failed_logins,
                       locked_until > now() AS locked
                FROM players WHERE login = %s OR email = %s""",
            (ident, ident),
        ).fetchone()
        if not row:
            verify_password(body.password, _DUMMY_HASH)
            raise bad
        if row["locked"]:
            raise HTTPException(429, f"Juda ko'p noto'g'ri urinish. {LOCK_MINUTES} daqiqadan so'ng qayta urinib ko'ring.")
        if not verify_password(body.password, row["password_hash"]):
            # Blok qo'yilganda hisoblagich nolga qaytadi: blok tugagach yana 5 ta urinish beriladi
            # (aks holda blokdan keyingi birinchi xatoning o'zi yana 15 daqiqaga bloklardi).
            conn.execute(
                """UPDATE players SET
                       failed_logins = CASE WHEN failed_logins + 1 >= %s THEN 0 ELSE failed_logins + 1 END,
                       locked_until  = CASE WHEN failed_logins + 1 >= %s
                                            THEN now() + make_interval(mins => %s) END
                   WHERE id = %s""",
                (MAX_FAILED_LOGINS, MAX_FAILED_LOGINS, LOCK_MINUTES, row["id"]),
            )
            conn.commit()  # xatoda ulanish rollback qiladi, hisoblagich saqlanib qolsin
            raise bad
        conn.execute("UPDATE players SET failed_logins = 0, locked_until = NULL WHERE id = %s", (row["id"],))
        start_session(conn, response, row["id"])
    player = {k: row[k] for k in ("id", "first_name", "last_name", "phone", "email", "login")}
    return {"player": player}


def current_player(request: Request, conn, required: bool = True):
    token = request.cookies.get(SESSION_COOKIE)
    player = None
    if token:
        player = conn.execute(
            f"SELECT p.{PLAYER_COLS.replace(', ', ', p.')} FROM sessions s JOIN players p ON p.id = s.player_id "
            "WHERE s.token_hash = %s AND s.expires_at > now()",
            (_token_hash(token),),
        ).fetchone()
    if required and not player:
        raise HTTPException(401, "Avval tizimga kiring")
    return player


@app.post("/api/py/auth/change-password")
def change_password(body: ChangePasswordIn, request: Request, response: Response):
    with db() as conn:
        player = current_player(request, conn)
        stored = conn.execute("SELECT password_hash FROM players WHERE id = %s", (player["id"],)).fetchone()
        if not verify_password(body.current_password, stored["password_hash"]):
            raise HTTPException(400, "Joriy parol noto'g'ri")
        check_password(body.new_password)
        if body.new_password == body.current_password:
            raise HTTPException(422, "Yangi parol joriy paroldan farq qilsin")
        conn.execute(
            "UPDATE players SET password_hash = %s WHERE id = %s",
            (hash_password(body.new_password), player["id"]),
        )
        # Boshqa qurilmalardagi sessiyalar yopiladi, joriy qurilmaga yangi sessiya beriladi.
        conn.execute("DELETE FROM sessions WHERE player_id = %s", (player["id"],))
        start_session(conn, response, player["id"])
    return {"ok": True}


@app.get("/api/py/auth/me")
def me(request: Request):
    with db() as conn:
        return {"player": current_player(request, conn, required=False)}


@app.post("/api/py/auth/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        with db() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = %s", (_token_hash(token),))
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@app.get("/api/py/me/stats")
def my_stats(request: Request):
    with db() as conn:
        p = current_player(request, conn)
        summary = conn.execute(
            """SELECT count(*) AS rounds, COALESCE(sum(score), 0) AS correct, COALESCE(sum(total), 0) AS total,
                      COALESCE(max(score) FILTER (WHERE mode = 'timed'), 0) AS best_timed
               FROM rounds WHERE player_id = %s AND finished_at IS NOT NULL""",
            (p["id"],),
        ).fetchone()
        recent = conn.execute(
            """SELECT mode, score, total, finished_at FROM rounds
               WHERE player_id = %s AND finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 10""",
            (p["id"],),
        ).fetchall()
    return {"summary": summary, "recent": recent}


# ---------- O'yin ----------

@app.post("/api/py/rounds")
def create_round(body: RoundIn, request: Request):
    with db() as conn:
        player = current_player(request, conn)
        books = conn.execute("SELECT id, title FROM books").fetchall()
        if len(books) < OPTIONS_PER_QUESTION:
            raise HTTPException(409, "Bazada kamida 4 ta kitob bo'lishi kerak. Avval datasetni import qiling.")
        titles = {b["id"]: b["title"] for b in books}

        qs = conn.execute(
            """SELECT q.id, e.text, e.book_id
               FROM questions q JOIN excerpts e ON e.id = q.excerpt_id
               WHERE q.type = 'excerpt_book' AND q.is_active
               ORDER BY random() LIMIT %s""",
            (ROUND_SIZE,),
        ).fetchall()
        if not qs:
            raise HTTPException(409, "Savollar yo'q. Avval datasetni import qiling.")

        player_id = player["id"]
        round_id = conn.execute(
            "INSERT INTO rounds (player_id, mode, total) VALUES (%s, %s, %s) RETURNING id",
            (player_id, body.mode, len(qs)),
        ).fetchone()["id"]

        items = []
        all_ids = list(titles)
        for pos, q in enumerate(qs):
            distractors = random.sample([i for i in all_ids if i != q["book_id"]], OPTIONS_PER_QUESTION - 1)
            options = distractors + [q["book_id"]]
            random.shuffle(options)
            conn.execute(
                """INSERT INTO round_items (round_id, position, question_id, options, correct)
                   VALUES (%s, %s, %s, %s, %s)""",
                (round_id, pos, q["id"], Jsonb(options), q["book_id"]),
            )
            items.append({
                "position": pos,
                "excerpt": q["text"],
                "options": [{"book_id": o, "title": titles[o]} for o in options],
            })

    return {
        "round_id": round_id,
        "mode": body.mode,
        "time_limit_ms": TIMED_LIMIT_MS if body.mode == "timed" else None,
        "items": items,
    }


@app.post("/api/py/rounds/{round_id}/answer")
def answer(round_id: UUID, body: AnswerIn, request: Request):
    with db() as conn:
        player = current_player(request, conn)
        item = conn.execute(
            """SELECT ri.options, ri.correct, ri.chosen, r.mode, r.finished_at, b.title AS correct_title
               FROM round_items ri
               JOIN rounds r ON r.id = ri.round_id
               JOIN books b ON b.id = ri.correct
               WHERE ri.round_id = %s AND ri.position = %s AND r.player_id = %s""",
            (round_id, body.position, player["id"]),
        ).fetchone()
        if not item:
            raise HTTPException(404, "Savol topilmadi")
        if item["finished_at"] or item["chosen"] is not None:
            raise HTTPException(409, "Bu savolga allaqachon javob berilgan")
        if body.book_id not in item["options"]:
            raise HTTPException(400, "Noto'g'ri variant")

        late = item["mode"] == "timed" and (body.time_ms is None or body.time_ms > TIMED_LIMIT_MS)
        is_correct = body.book_id == item["correct"] and not late
        conn.execute(
            """UPDATE round_items SET chosen = %s, is_correct = %s, time_ms = %s, answered_at = now()
               WHERE round_id = %s AND position = %s""",
            (body.book_id, is_correct, body.time_ms, round_id, body.position),
        )
        if is_correct:
            conn.execute("UPDATE rounds SET score = score + 1 WHERE id = %s", (round_id,))

    return {
        "is_correct": is_correct,
        "late": late,
        "correct_book_id": item["correct"],
        "correct_title": item["correct_title"],
    }


@app.post("/api/py/rounds/{round_id}/finish")
def finish(round_id: UUID, request: Request):
    with db() as conn:
        player = current_player(request, conn)
        row = conn.execute(
            """UPDATE rounds SET finished_at = COALESCE(finished_at, now())
               WHERE id = %s AND player_id = %s RETURNING score, total, mode""",
            (round_id, player["id"]),
        ).fetchone()
    if not row:
        raise HTTPException(404, "Raund topilmadi")
    return row


@app.get("/api/py/leaderboard")
def leaderboard(mode: Literal["practice", "timed"] = "timed", limit: int = 20):
    limit = max(1, min(limit, 100))
    with db() as conn:
        rows = conn.execute(
            """SELECT p.first_name || ' ' || left(p.last_name, 1) || '.' AS display_name, max(r.score) AS best_score, count(*) AS rounds_played
               FROM rounds r JOIN players p ON p.id = r.player_id
               WHERE r.finished_at IS NOT NULL AND r.mode = %s
               GROUP BY p.id
               ORDER BY best_score DESC, rounds_played ASC
               LIMIT %s""",
            (mode, limit),
        ).fetchall()
    return {"mode": mode, "rows": rows}
