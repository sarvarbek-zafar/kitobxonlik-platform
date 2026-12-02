"""Kitobxonlik platformasi backend'i (FastAPI).

Vercel'da Python serverless funksiya sifatida ishlaydi; barcha yo'llar /api/py/ ostida.
Lokal: `npm run dev` (Next.js + uvicorn birga) yoki `uvicorn api.index:app --reload --port 8000`.
"""

import hashlib
import hmac
import json
import os
import random
import re
import secrets
import urllib.request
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
CODE_TTL_MIN = 10
CODE_MAX_ATTEMPTS = 5
CODE_RESEND_SECONDS = 60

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


class EmailIn(BaseModel):
    email: str = Field(min_length=5, max_length=120)


class VerifyIn(EmailIn):
    code: str = Field(min_length=6, max_length=6)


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


def _hash(value: str) -> str:
    key = os.environ.get("AUTH_SECRET", "").encode()
    return hmac.new(key, value.encode(), hashlib.sha256).hexdigest()


def dev_mode() -> bool:
    return os.environ.get("AUTH_DEV_MODE") == "1"


def send_code_email(to: str, first_name: str, code: str) -> None:
    api_key = os.environ.get("RESEND_API_KEY")
    if not api_key:
        if dev_mode():
            print(f"[AUTH_DEV_MODE] {to} uchun kod: {code}")
            return
        raise HTTPException(500, "Email xizmati sozlanmagan (RESEND_API_KEY)")
    sender = os.environ.get("EMAIL_FROM", "Kitobxon <onboarding@resend.dev>")
    html = (
        f"<p>Assalomu alaykum, {first_name}!</p>"
        f"<p>Kitobxon platformasiga kirish kodingiz: <b style='font-size:22px;letter-spacing:4px'>{code}</b></p>"
        f"<p>Kod {CODE_TTL_MIN} daqiqa amal qiladi. Agar siz so'ramagan bo'lsangiz, bu xatni e'tiborsiz qoldiring.</p>"
    )
    req = urllib.request.Request(
        "https://api.resend.com/emails",
        data=json.dumps({"from": sender, "to": [to], "subject": f"Kirish kodi: {code}", "html": html}).encode(),
        headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
        method="POST",
    )
    try:
        urllib.request.urlopen(req, timeout=10).read()
    except Exception as e:  # noqa: BLE001
        print("Resend xatosi:", e)
        raise HTTPException(502, "Kodni emailga yuborib bo'lmadi. Birozdan so'ng qayta urinib ko'ring.")


def issue_code(conn, player) -> dict:
    last = conn.execute(
        "SELECT created_at > now() - make_interval(secs => %s) AS recent FROM login_codes "
        "WHERE player_id = %s ORDER BY created_at DESC LIMIT 1",
        (CODE_RESEND_SECONDS, player["id"]),
    ).fetchone()
    if last and last["recent"]:
        raise HTTPException(429, f"Kod yaqinda yuborildi. {CODE_RESEND_SECONDS} soniyadan so'ng qayta so'rang.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    conn.execute(
        "INSERT INTO login_codes (player_id, code_hash, expires_at) "
        "VALUES (%s, %s, now() + make_interval(mins => %s))",
        (player["id"], _hash(f"{player['id']}:{code}"), CODE_TTL_MIN),
    )
    send_code_email(player["email"], player["first_name"], code)
    out = {"sent": True, "email": player["email"]}
    if dev_mode() and not os.environ.get("RESEND_API_KEY"):
        out["dev_code"] = code  # faqat lokal ishlab chiqish uchun
    return out


PLAYER_COLS = "id, first_name, last_name, phone, email"


@app.post("/api/py/auth/register")
def register(body: RegisterIn):
    first, last = norm_name(body.first_name, "Ism"), norm_name(body.last_name, "Familiya")
    email, phone = norm_email(body.email), norm_phone(body.phone)
    with db() as conn:
        existing = conn.execute(
            "SELECT id, email_verified_at FROM players WHERE email = %s", (email,)
        ).fetchone()
        if existing and existing["email_verified_at"]:
            raise HTTPException(409, "Bu email bilan allaqachon ro'yxatdan o'tilgan. \"Kirish\" bo'limidan foydalaning.")
        phone_owner = conn.execute("SELECT id FROM players WHERE phone = %s", (phone,)).fetchone()
        if phone_owner and (not existing or phone_owner["id"] != existing["id"]):
            raise HTTPException(409, "Bu telefon raqami boshqa akkauntga bog'langan.")
        if existing:  # tasdiqlanmagan ro'yxatdan o'tish: ma'lumotlarni yangilaymiz
            player = conn.execute(
                f"UPDATE players SET first_name=%s, last_name=%s, phone=%s WHERE id=%s RETURNING {PLAYER_COLS}",
                (first, last, phone, existing["id"]),
            ).fetchone()
        else:
            player = conn.execute(
                f"INSERT INTO players (first_name, last_name, phone, email) VALUES (%s,%s,%s,%s) RETURNING {PLAYER_COLS}",
                (first, last, phone, email),
            ).fetchone()
        return issue_code(conn, player)


@app.post("/api/py/auth/request-code")
def request_code(body: EmailIn):
    email = norm_email(body.email)
    with db() as conn:
        player = conn.execute(
            f"SELECT {PLAYER_COLS} FROM players WHERE email = %s AND email_verified_at IS NOT NULL", (email,)
        ).fetchone()
        if not player:
            raise HTTPException(404, "Bu email bilan ro'yxatdan o'tilmagan. Avval ro'yxatdan o'ting.")
        return issue_code(conn, player)


@app.post("/api/py/auth/verify")
def verify(body: VerifyIn, response: Response):
    email = norm_email(body.email)
    with db() as conn:
        player = conn.execute(f"SELECT {PLAYER_COLS} FROM players WHERE email = %s", (email,)).fetchone()
        if not player:
            raise HTTPException(400, "Kod noto'g'ri")
        lc = conn.execute(
            "SELECT id, code_hash, attempts FROM login_codes "
            "WHERE player_id = %s AND used_at IS NULL AND expires_at > now() "
            "ORDER BY created_at DESC LIMIT 1",
            (player["id"],),
        ).fetchone()
        if not lc or lc["attempts"] >= CODE_MAX_ATTEMPTS:
            raise HTTPException(400, "Kod eskirgan. Yangi kod so'rang.")
        if not hmac.compare_digest(lc["code_hash"], _hash(f"{player['id']}:{body.code.strip()}")):
            conn.execute("UPDATE login_codes SET attempts = attempts + 1 WHERE id = %s", (lc["id"],))
            raise HTTPException(400, "Kod noto'g'ri")
        conn.execute("UPDATE login_codes SET used_at = now() WHERE id = %s", (lc["id"],))
        conn.execute(
            "UPDATE players SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = %s",
            (player["id"],),
        )
        token = secrets.token_urlsafe(32)
        conn.execute(
            "INSERT INTO sessions (token_hash, player_id, expires_at) "
            "VALUES (%s, %s, now() + make_interval(days => %s))",
            (_hash(token), player["id"], SESSION_DAYS),
        )
    response.set_cookie(
        SESSION_COOKIE, token, max_age=SESSION_DAYS * 86400, httponly=True, samesite="lax",
        secure=not dev_mode(), path="/",
    )
    return {"player": player}


def current_player(request: Request, conn, required: bool = True):
    token = request.cookies.get(SESSION_COOKIE)
    player = None
    if token:
        player = conn.execute(
            f"SELECT p.{PLAYER_COLS.replace(', ', ', p.')} FROM sessions s JOIN players p ON p.id = s.player_id "
            "WHERE s.token_hash = %s AND s.expires_at > now()",
            (_hash(token),),
        ).fetchone()
    if required and not player:
        raise HTTPException(401, "Avval tizimga kiring")
    return player


@app.get("/api/py/auth/me")
def me(request: Request):
    with db() as conn:
        return {"player": current_player(request, conn, required=False)}


@app.post("/api/py/auth/logout")
def logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        with db() as conn:
            conn.execute("DELETE FROM sessions WHERE token_hash = %s", (_hash(token),))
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
