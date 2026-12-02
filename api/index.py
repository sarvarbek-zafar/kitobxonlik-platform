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
TIMED_LIMIT_MS = 30_000     # vaqtli raundda bitta savolga 30 soniya
PRACTICE_LIMIT_MS = 75_000  # mashqda bitta parchaga 75 soniya (javob yozib kiritiladi)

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
    book_id: int | None = None                           # vaqtli raund: tanlangan variant
    text: str | None = Field(default=None, max_length=200)  # mashq: yozilgan asar nomi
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


PLAYER_COLS = "id, first_name, last_name, phone, email, login, role"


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
            f"""SELECT {PLAYER_COLS}, password_hash, failed_logins, blocked_at,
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
        if row["blocked_at"]:
            # Parol to'g'ri bo'lgandagina aytiladi (aks holda login borligini bilib olish mumkin bo'lardi)
            raise HTTPException(403, "Akkauntingiz bloklangan. Tanlov tashkilotchisiga murojaat qiling.")
        conn.execute("UPDATE players SET failed_logins = 0, locked_until = NULL WHERE id = %s", (row["id"],))
        start_session(conn, response, row["id"])
    player = {k: row[k] for k in PLAYER_COLS.split(", ")}
    return {"player": player}


def current_player(request: Request, conn, required: bool = True):
    token = request.cookies.get(SESSION_COOKIE)
    player = None
    if token:
        player = conn.execute(
            f"SELECT p.{PLAYER_COLS.replace(', ', ', p.')} FROM sessions s JOIN players p ON p.id = s.player_id "
            "WHERE s.token_hash = %s AND s.expires_at > now() AND p.blocked_at IS NULL",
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


# ---------- Matnni tozalash (Excel importi va admin panel uchun umumiy) ----------

def clean_text(s: str) -> str:
    """OCR matnini yengil tozalash: qatordagi bo'g'in ko'chirishlarini birlashtirish, bo'shliqlar."""
    s = s.replace("\u00ad", "")                      # yumshoq defis
    s = re.sub(r"(\w)-\s*\n\s*(\w)", r"\1\2", s)      # "сўз-\nлар" -> "сўзлар"
    s = re.sub(r"\s+", " ", s)
    s = re.sub(r"\s+([,.;:!?»)])", r"\1", s)
    s = re.sub(r"([«(])\s+", r"\1", s)
    return s.strip()


def title_key(title: str) -> str:
    """Kitob nomining dublikatga qarshi kaliti (books.title_key)."""
    t = title.lower()
    t = re.sub(r"[«»\"“”„'‘’`ʻʼ]", "", t)
    t = re.sub(r"\s+", " ", t)
    return t.strip(" .")


def clean_title(title: str) -> str:
    t = re.sub(r"\s+", " ", title).strip()
    return t.strip("«»\"“” ")


# ---------- Asar nomini tekshirish (mashq) ----------
# 1) Normallashtirish (regex): katta-kichik harf, o‘/oʻ/o'/o` apostroflari, tirnoq va tinish belgilari,
#    ortiqcha bo'shliqlar, kirill yozuvi (lotinga o'giriladi).
# 2) Harf xatolari: Levenshtein masofasi (bitta harf tushib qolgan/ortiqcha/almashgan).
# 3) Chala yozilgan nom: so'zlar tartib bilan nomning so'zlariga (yoki ularning boshiga) mos kelsa.
# Javob boshqa asarga ham bir xil darajada mos kelsa, qabul qilinmaydi (noaniq).

_CYR = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "yo", "ж": "j", "з": "z", "и": "i",
    "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r", "с": "s", "т": "t",
    "у": "u", "ф": "f", "х": "x", "ц": "s", "ч": "ch", "ш": "sh", "щ": "sh", "ъ": "", "ы": "i", "ь": "",
    "э": "e", "ю": "yu", "я": "ya", "ў": "o", "қ": "q", "ғ": "g", "ҳ": "h",
}
_APOS_RE = re.compile(r"[‘’ʻʼ`´'′]")  # ‘ ’ ʻ ʼ ` ´ ' ′
_PARENS_RE = re.compile(r"\([^)]*\)")
_NONALNUM_RE = re.compile(r"[^a-z0-9]+")


def norm_title(s: str) -> str:
    s = "".join(_CYR.get(ch, ch) for ch in s.lower())
    s = _APOS_RE.sub("", s)                 # o‘zbek -> ozbek (ikkala tomonda bir xil)
    return _NONALNUM_RE.sub(" ", s).strip()  # tirnoq, vergul, «…», tire -> bo'shliq


def _lev(a: str, b: str, cap: int) -> int:
    """Levenshtein masofasi; cap dan oshsa cap+1 qaytaradi (tezlik uchun)."""
    if abs(len(a) - len(b)) > cap:
        return cap + 1
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i] + [0] * len(b)
        for j, cb in enumerate(b, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb))
        if min(cur) > cap:
            return cap + 1
        prev = cur
    return prev[-1]


def _tol(n: int) -> int:
    """Uzunlikka qarab ruxsat etilgan harf xatolari soni."""
    return 0 if n <= 3 else 1 if n <= 8 else 2 if n <= 18 else 3


def _word_ok(aw: str, tw: str) -> bool:
    if aw == tw or _lev(aw, tw, _tol(len(tw))) <= _tol(len(tw)):
        return True
    if len(aw) >= 3 and len(aw) < len(tw):  # so'zning boshi yozilgan: "temirchi" ~ "temirchining"
        head = tw[: len(aw)]
        return aw == head or (len(aw) >= 5 and _lev(aw, head, 1) <= 1)
    return False


def title_match(answer: str, title: str) -> tuple[int, float]:
    """(daraja, aniqlik): 3 — aynan, 2 — harf xatosi bilan, 1 — chala, 0 — mos emas."""
    best = (0, 0.0)
    a = norm_title(answer)
    if len(a.replace(" ", "")) < 3:
        return best
    variants = {norm_title(title), norm_title(_PARENS_RE.sub(" ", title))} - {""}
    for t in variants:
        if a == t:
            return (3, 1.0)
        a_ns, t_ns = a.replace(" ", ""), t.replace(" ", "")
        d = _lev(a_ns, t_ns, _tol(len(t_ns)))
        if d <= _tol(len(t_ns)):
            best = max(best, (2, 1 - d / max(len(t_ns), 1)))
            continue
        # chala: javobdagi har bir so'z nomdagi so'zlarga tartib bilan mos kelishi kerak
        aw, tw, j = a.split(), t.split(), 0
        for w in aw:
            while j < len(tw) and not _word_ok(w, tw[j]):
                j += 1
            if j == len(tw):
                break
            j += 1
        else:
            coverage = len(a_ns) / max(len(t_ns), 1)
            # 0.3: "Sohil" -> "Sohil yaqin, yaqin…" (5/15) kabi birinchi so'z bilan berilgan javob ham o'tadi
            if len(a_ns) >= 4 and coverage >= 0.3:
                best = max(best, (1, min(coverage, 1.0)))
    return best


def judge_answer(answer: str, correct_id: int, books: dict[int, str]) -> tuple[bool, str]:
    """Javobni barcha asarlar bilan solishtiradi. Qaytaradi: (to'g'rimi, holat)."""
    scores = {bid: title_match(answer, t) for bid, t in books.items()}
    mine = scores.get(correct_id, (0, 0.0))
    if mine[0] == 0:
        return False, "wrong"
    rivals = [s for bid, s in scores.items() if bid != correct_id]
    if any(s > mine for s in rivals):
        return False, "wrong"          # boshqa asarga ko'proq mos keladi
    if any(s[0] == mine[0] and (s[0] == 1 or s == mine) for s in rivals):
        return False, "ambiguous"      # bir nechta asarga bir xil mos keladi
    return True, {3: "exact", 2: "typo", 1: "partial"}[mine[0]]


# ---------- O'yin ----------

@app.post("/api/py/rounds")
def create_round(body: RoundIn, request: Request):
    with db() as conn:
        player = current_player(request, conn)
        books = conn.execute("SELECT id, title FROM books WHERE is_active").fetchall()
        if len(books) < OPTIONS_PER_QUESTION:
            raise HTTPException(409, "Bazada kamida 4 ta kitob bo'lishi kerak. Avval datasetni import qiling.")
        titles = {b["id"]: b["title"] for b in books}

        qs = conn.execute(
            """SELECT q.id, e.text, e.book_id
               FROM questions q JOIN excerpts e ON e.id = q.excerpt_id JOIN books b ON b.id = e.book_id
               WHERE q.type = 'excerpt_book' AND q.is_active AND b.is_active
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
            if body.mode == "practice":
                options = []  # mashqda variantlar yo'q: javob yozib kiritiladi
            else:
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
        "time_limit_ms": TIMED_LIMIT_MS if body.mode == "timed" else PRACTICE_LIMIT_MS,
        "items": items,
    }


@app.post("/api/py/rounds/{round_id}/answer")
def answer(round_id: UUID, body: AnswerIn, request: Request):
    with db() as conn:
        player = current_player(request, conn)
        item = conn.execute(
            """SELECT ri.options, ri.correct, ri.answered_at, r.mode, r.finished_at, b.title AS correct_title
               FROM round_items ri
               JOIN rounds r ON r.id = ri.round_id
               JOIN books b ON b.id = ri.correct
               WHERE ri.round_id = %s AND ri.position = %s AND r.player_id = %s""",
            (round_id, body.position, player["id"]),
        ).fetchone()
        if not item:
            raise HTTPException(404, "Savol topilmadi")
        if item["finished_at"] or item["answered_at"] is not None:
            raise HTTPException(409, "Bu savolga allaqachon javob berilgan")

        limit = TIMED_LIMIT_MS if item["mode"] == "timed" else PRACTICE_LIMIT_MS
        late = body.time_ms is None or body.time_ms > limit
        match = None
        if item["mode"] == "timed":
            if body.book_id is None or body.book_id not in item["options"]:
                raise HTTPException(400, "Noto'g'ri variant")
            chosen = body.book_id
            is_correct = chosen == item["correct"] and not late
        else:
            text = (body.text or "").strip()
            books = {r["id"]: r["title"] for r in conn.execute("SELECT id, title FROM books").fetchall()}
            ok, match = judge_answer(text, item["correct"], books) if text else (False, "empty")
            # chosen: javob mos kelgan asar (to'g'ri bo'lsa — to'g'ri asar), aks holda NULL
            chosen = item["correct"] if ok else None
            is_correct = ok and not late

        conn.execute(
            """UPDATE round_items SET chosen = %s, is_correct = %s, time_ms = %s, answered_at = now()
               WHERE round_id = %s AND position = %s""",
            (chosen, is_correct, body.time_ms, round_id, body.position),
        )
        if is_correct:
            conn.execute("UPDATE rounds SET score = score + 1 WHERE id = %s", (round_id,))

    return {
        "is_correct": is_correct,
        "late": late,
        "match": match,  # mashqda: exact | typo | partial | ambiguous | wrong | empty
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
               WHERE r.finished_at IS NOT NULL AND r.mode = %s AND p.blocked_at IS NULL
               GROUP BY p.id
               ORDER BY best_score DESC, rounds_played ASC
               LIMIT %s""",
            (mode, limit),
        ).fetchall()
    return {"mode": mode, "rows": rows}


# =====================================================================
# ---------- Admin panel ----------
# =====================================================================
# Barcha /api/py/admin/* so'rovlari serverda rol bo'yicha tekshiriladi (require_admin):
# oddiy foydalanuvchi API'ga to'g'ridan-to'g'ri murojaat qilsa ham 403 oladi.
# Har bir o'zgartirish audit_log jadvaliga yoziladi.

PAGE_SIZE = 50
MIN_EXCERPT_LEN = 40
IMPORT_MAX_BYTES = 4 * 1024 * 1024  # Vercel so'rov hajmi chegarasi ~4.5 MB


def require_admin(request: Request, conn):
    player = current_player(request, conn)
    if player["role"] != "admin":
        raise HTTPException(403, "Bu bo'lim faqat admin uchun")
    return player


def audit(conn, actor, action: str, entity: str, entity_id=None, details: dict | None = None) -> None:
    conn.execute(
        "INSERT INTO audit_log (actor_id, actor_name, action, entity, entity_id, details) VALUES (%s,%s,%s,%s,%s,%s)",
        (actor["id"], f"{actor['first_name']} {actor['last_name']} (@{actor['login']})", action, entity,
         None if entity_id is None else str(entity_id), Jsonb(details or {})),
    )


_LIKE_ESC = str.maketrans({"\\": "\\\\", "%": "\\%", "_": "\\_"})


def _like(q: str | None) -> str | None:
    """Qidiruv uchun ILIKE naqshi; foydalanuvchi kiritgan % va _ oddiy belgi sifatida qidiriladi."""
    q = (q or "").strip()
    return "%" + q.translate(_LIKE_ESC) + "%" if q else None


def _page(page: int) -> tuple[int, int]:
    page = max(1, page)
    return PAGE_SIZE, (page - 1) * PAGE_SIZE


# ---------- Admin: statistika ----------

@app.get("/api/py/admin/stats")
def admin_stats(request: Request):
    with db() as conn:
        require_admin(request, conn)
        totals = conn.execute(
            """SELECT
                 (SELECT count(*) FROM players)                                        AS players,
                 (SELECT count(*) FROM players WHERE blocked_at IS NOT NULL)           AS blocked,
                 (SELECT count(DISTINCT player_id) FROM rounds
                   WHERE started_at > now() - interval '7 days')                       AS active_7d,
                 (SELECT count(*) FROM books)                                          AS books,
                 (SELECT count(*) FROM books WHERE NOT is_active)                      AS books_hidden,
                 (SELECT count(*) FROM excerpts)                                       AS excerpts,
                 (SELECT count(*) FROM questions WHERE NOT is_active)                  AS excerpts_hidden,
                 (SELECT count(*) FROM rounds WHERE finished_at IS NOT NULL AND mode = 'timed')    AS rounds_test,
                 (SELECT count(*) FROM rounds WHERE finished_at IS NOT NULL AND mode = 'practice') AS rounds_written,
                 (SELECT count(*) FROM round_items WHERE answered_at IS NOT NULL)      AS answers,
                 (SELECT round(100.0 * avg(is_correct::int), 1) FROM round_items
                   WHERE answered_at IS NOT NULL)                                      AS correct_pct"""
        ).fetchone()
        daily = conn.execute(
            """SELECT d::date AS day, count(r.id) AS rounds, count(DISTINCT r.player_id) AS players
               FROM generate_series(current_date - 13, current_date, interval '1 day') d
               LEFT JOIN rounds r ON r.started_at::date = d::date
               GROUP BY d ORDER BY d"""
        ).fetchall()
        hardest = conn.execute(
            """SELECT e.id, b.title AS book, left(e.text, 140) AS excerpt,
                      count(*) AS asked, round(100.0 * avg(ri.is_correct::int), 0) AS correct_pct
               FROM round_items ri
               JOIN questions q ON q.id = ri.question_id
               JOIN excerpts e ON e.id = q.excerpt_id
               JOIN books b ON b.id = e.book_id
               WHERE ri.answered_at IS NOT NULL
               GROUP BY e.id, b.title HAVING count(*) >= 3
               ORDER BY avg(ri.is_correct::int), count(*) DESC LIMIT 10"""
        ).fetchall()
        books = conn.execute(
            """SELECT b.title AS book, count(ri.*) AS asked,
                      round(100.0 * avg(ri.is_correct::int), 0) AS correct_pct
               FROM books b
               LEFT JOIN excerpts e ON e.book_id = b.id
               LEFT JOIN questions q ON q.excerpt_id = e.id
               LEFT JOIN round_items ri ON ri.question_id = q.id AND ri.answered_at IS NOT NULL
               GROUP BY b.id ORDER BY correct_pct NULLS LAST, b.title"""
        ).fetchall()
    return {"totals": totals, "daily": daily, "hardest": hardest, "books": books}


# ---------- Admin: kitoblar ----------

class BookIn(BaseModel):
    title: str = Field(min_length=1, max_length=200)
    author: str | None = Field(default=None, max_length=120)


class BookPatch(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    author: str | None = Field(default=None, max_length=120)
    is_active: bool | None = None


class MergeIn(BaseModel):
    into_id: int


def _book_or_404(conn, book_id: int):
    b = conn.execute("SELECT id, title, author, is_active FROM books WHERE id = %s", (book_id,)).fetchone()
    if not b:
        raise HTTPException(404, "Kitob topilmadi")
    return b


def _title_taken(conn, key: str, except_id: int | None = None):
    return conn.execute(
        "SELECT id, title FROM books WHERE title_key = %s AND id IS DISTINCT FROM %s", (key, except_id)
    ).fetchone()


@app.get("/api/py/admin/books")
def admin_books(request: Request, q: str | None = None):
    with db() as conn:
        require_admin(request, conn)
        rows = conn.execute(
            """SELECT b.id, b.title, b.author, b.is_active, b.created_at,
                      count(DISTINCT e.id) AS excerpts,
                      count(DISTINCT e.id) FILTER (WHERE q.is_active) AS active_excerpts,
                      EXISTS (SELECT 1 FROM round_items ri
                              WHERE ri.correct = b.id OR ri.options @> to_jsonb(b.id)) AS used
               FROM books b
               LEFT JOIN excerpts e ON e.book_id = b.id
               LEFT JOIN questions q ON q.excerpt_id = e.id
               WHERE %(q)s::text IS NULL OR b.title ILIKE %(q)s OR b.author ILIKE %(q)s
               GROUP BY b.id ORDER BY b.title""",
            {"q": _like(q)},
        ).fetchall()
    return {"rows": rows}


@app.post("/api/py/admin/books")
def admin_book_create(body: BookIn, request: Request):
    title = clean_title(body.title)
    if not title:
        raise HTTPException(422, "Kitob nomi kiritilmagan")
    with db() as conn:
        admin = require_admin(request, conn)
        if dup := _title_taken(conn, title_key(title)):
            raise HTTPException(409, f"Bunday kitob bor: «{dup['title']}»")
        row = conn.execute(
            "INSERT INTO books (title, title_key, author) VALUES (%s, %s, %s) RETURNING id, title, author, is_active",
            (title, title_key(title), (body.author or "").strip() or None),
        ).fetchone()
        audit(conn, admin, "book.create", "book", row["id"], {"title": title})
    return row


@app.patch("/api/py/admin/books/{book_id}")
def admin_book_update(book_id: int, body: BookPatch, request: Request):
    with db() as conn:
        admin = require_admin(request, conn)
        old = _book_or_404(conn, book_id)
        changes = {}
        if body.title is not None:
            title = clean_title(body.title)
            if not title:
                raise HTTPException(422, "Kitob nomi kiritilmagan")
            if title != old["title"]:
                if dup := _title_taken(conn, title_key(title), book_id):
                    raise HTTPException(409, f"Bunday nomli kitob bor: «{dup['title']}». Ularni birlashtirish mumkin.")
                conn.execute("UPDATE books SET title = %s, title_key = %s WHERE id = %s", (title, title_key(title), book_id))
                changes["title"] = [old["title"], title]
        if body.author is not None:
            author = body.author.strip() or None
            if author != old["author"]:
                conn.execute("UPDATE books SET author = %s WHERE id = %s", (author, book_id))
                changes["author"] = [old["author"], author]
        if body.is_active is not None and body.is_active != old["is_active"]:
            if not body.is_active:
                left = conn.execute("SELECT count(*) AS n FROM books WHERE is_active AND id <> %s", (book_id,)).fetchone()["n"]
                if left < OPTIONS_PER_QUESTION:
                    raise HTTPException(409, f"O'yin uchun kamida {OPTIONS_PER_QUESTION} ta faol kitob qolishi kerak")
            conn.execute("UPDATE books SET is_active = %s WHERE id = %s", (body.is_active, book_id))
            changes["is_active"] = [old["is_active"], body.is_active]
        if changes:
            action = "book.update" if set(changes) - {"is_active"} else ("book.show" if body.is_active else "book.hide")
            audit(conn, admin, action, "book", book_id, {"title": old["title"], **changes})
        return _book_or_404(conn, book_id)


@app.post("/api/py/admin/books/{book_id}/merge")
def admin_book_merge(book_id: int, body: MergeIn, request: Request):
    """book_id dagi barcha parchalar into_id ga o'tkaziladi, book_id o'chiriladi.
    Ikkala kitobda bir xil parcha bo'lsa, eski raundlar maqsaddagi parchaga bog'lanadi."""
    if body.into_id == book_id:
        raise HTTPException(422, "Kitobni o'ziga birlashtirib bo'lmaydi")
    with db() as conn:
        admin = require_admin(request, conn)
        src, dst = _book_or_404(conn, book_id), _book_or_404(conn, body.into_id)
        dups = conn.execute(
            """SELECT se.id AS src_excerpt, sq.id AS src_q, dq.id AS dst_q
               FROM excerpts se
               JOIN excerpts de ON de.book_id = %s AND md5(de.text) = md5(se.text)
               LEFT JOIN questions sq ON sq.excerpt_id = se.id AND sq.type = 'excerpt_book'
               LEFT JOIN questions dq ON dq.excerpt_id = de.id AND dq.type = 'excerpt_book'
               WHERE se.book_id = %s""",
            (dst["id"], src["id"]),
        ).fetchall()
        for d in dups:
            if d["src_q"] and d["dst_q"]:
                conn.execute("UPDATE round_items SET question_id = %s WHERE question_id = %s", (d["dst_q"], d["src_q"]))
            conn.execute("DELETE FROM excerpts WHERE id = %s", (d["src_excerpt"],))
        moved = conn.execute(
            "UPDATE excerpts SET book_id = %s, updated_at = now() WHERE book_id = %s RETURNING id", (dst["id"], src["id"])
        ).fetchall()
        conn.execute("UPDATE round_items SET correct = %s WHERE correct = %s", (dst["id"], src["id"]))
        conn.execute(
            """UPDATE round_items SET options = (
                   SELECT jsonb_agg(CASE WHEN v = to_jsonb(%s::bigint) THEN to_jsonb(%s::bigint) ELSE v END)
                   FROM jsonb_array_elements(options) v)
               WHERE options @> to_jsonb(%s::bigint)""",
            (src["id"], dst["id"], src["id"]),
        )
        conn.execute("DELETE FROM books WHERE id = %s", (src["id"],))
        audit(conn, admin, "book.merge", "book", dst["id"],
              {"from": src["title"], "into": dst["title"], "moved": len(moved), "duplicates": len(dups)})
    return {"ok": True, "moved": len(moved), "duplicates": len(dups)}


@app.delete("/api/py/admin/books/{book_id}")
def admin_book_delete(book_id: int, request: Request):
    with db() as conn:
        admin = require_admin(request, conn)
        b = _book_or_404(conn, book_id)
        n = conn.execute("SELECT count(*) AS n FROM excerpts WHERE book_id = %s", (book_id,)).fetchone()["n"]
        if n:
            raise HTTPException(409, f"Kitobda {n} ta parcha bor. Avval ularni o'chiring yoki kitobni yashiring.")
        if conn.execute(
            "SELECT 1 FROM round_items WHERE correct = %s OR options @> to_jsonb(%s::bigint) LIMIT 1", (book_id, book_id)
        ).fetchone():
            raise HTTPException(409, "Bu kitob o'yinlarda ishlatilgan — o'chirib bo'lmaydi, faqat yashirish mumkin.")
        conn.execute("DELETE FROM books WHERE id = %s", (book_id,))
        audit(conn, admin, "book.delete", "book", book_id, {"title": b["title"]})
    return {"ok": True}


# ---------- Admin: parchalar ----------

class ExcerptIn(BaseModel):
    book_id: int
    text: str = Field(min_length=1, max_length=20000)


class ExcerptPatch(BaseModel):
    book_id: int | None = None
    text: str | None = Field(default=None, min_length=1, max_length=20000)
    is_active: bool | None = None


EXCERPT_SELECT = """
    SELECT e.id, e.book_id, b.title AS book, e.text, e.source, e.created_at, e.updated_at,
           COALESCE(q.is_active, false) AS is_active, q.id AS question_id,
           (SELECT count(*) FROM round_items ri WHERE ri.question_id = q.id AND ri.answered_at IS NOT NULL) AS asked,
           (SELECT count(*) FROM round_items ri WHERE ri.question_id = q.id AND ri.is_correct) AS correct
    FROM excerpts e
    JOIN books b ON b.id = e.book_id
    LEFT JOIN questions q ON q.excerpt_id = e.id AND q.type = 'excerpt_book'
"""


def _excerpt_or_404(conn, excerpt_id: int):
    row = conn.execute(EXCERPT_SELECT + " WHERE e.id = %s", (excerpt_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Parcha topilmadi")
    return row


def _clean_excerpt(text: str) -> str:
    t = clean_text(text)
    if len(t) < MIN_EXCERPT_LEN:
        raise HTTPException(422, f"Parcha juda qisqa (kamida {MIN_EXCERPT_LEN} belgi)")
    return t


def _excerpt_dup(conn, book_id: int, text: str, except_id: int | None = None):
    return conn.execute(
        "SELECT id FROM excerpts WHERE book_id = %s AND md5(text) = md5(%s) AND id IS DISTINCT FROM %s",
        (book_id, text, except_id),
    ).fetchone()


@app.get("/api/py/admin/excerpts")
def admin_excerpts(request: Request, q: str | None = None, book_id: int | None = None,
                   status: Literal["all", "active", "hidden"] = "all", page: int = 1):
    limit, offset = _page(page)
    where = ["(%(q)s::text IS NULL OR e.text ILIKE %(q)s OR b.title ILIKE %(q)s)",
             "(%(book)s::bigint IS NULL OR e.book_id = %(book)s)"]
    if status == "active":
        where.append("q.is_active")
    elif status == "hidden":
        where.append("NOT COALESCE(q.is_active, false)")
    params = {"q": _like(q), "book": book_id}
    with db() as conn:
        require_admin(request, conn)
        total = conn.execute(
            f"""SELECT count(*) AS n FROM excerpts e JOIN books b ON b.id = e.book_id
                LEFT JOIN questions q ON q.excerpt_id = e.id AND q.type = 'excerpt_book'
                WHERE {' AND '.join(where)}""",
            params,
        ).fetchone()["n"]
        rows = conn.execute(
            EXCERPT_SELECT + f" WHERE {' AND '.join(where)} ORDER BY e.id DESC LIMIT %(limit)s OFFSET %(offset)s",
            {**params, "limit": limit, "offset": offset},
        ).fetchall()
    return {"rows": rows, "total": total, "page": max(1, page), "page_size": PAGE_SIZE}


@app.post("/api/py/admin/excerpts")
def admin_excerpt_create(body: ExcerptIn, request: Request):
    text = _clean_excerpt(body.text)
    with db() as conn:
        admin = require_admin(request, conn)
        book = _book_or_404(conn, body.book_id)
        if _excerpt_dup(conn, book["id"], text):
            raise HTTPException(409, "Bu kitobda aynan shunday parcha bor")
        eid = conn.execute(
            "INSERT INTO excerpts (book_id, text_raw, text, source) VALUES (%s, %s, %s, 'admin') RETURNING id",
            (book["id"], body.text, text),
        ).fetchone()["id"]
        conn.execute("INSERT INTO questions (type, excerpt_id) VALUES ('excerpt_book', %s)", (eid,))
        audit(conn, admin, "excerpt.create", "excerpt", eid, {"book": book["title"], "text": text[:120]})
        return _excerpt_or_404(conn, eid)


@app.patch("/api/py/admin/excerpts/{excerpt_id}")
def admin_excerpt_update(excerpt_id: int, body: ExcerptPatch, request: Request):
    with db() as conn:
        admin = require_admin(request, conn)
        old = _excerpt_or_404(conn, excerpt_id)
        new_book = old["book_id"]
        changes = {}
        if body.book_id is not None and body.book_id != old["book_id"]:
            new_book = _book_or_404(conn, body.book_id)["id"]
        new_text = _clean_excerpt(body.text) if body.text is not None else old["text"]
        if new_text != old["text"] or new_book != old["book_id"]:
            if _excerpt_dup(conn, new_book, new_text, excerpt_id):
                raise HTTPException(409, "Bu kitobda aynan shunday parcha bor")
            if new_book != old["book_id"]:
                # O'yinlarda ishlatilgan parcha boshqa kitobga ko'chirilsa, eski javoblar ham yangi kitobga bog'lanadi
                if old["question_id"]:
                    conn.execute(
                        "UPDATE round_items SET correct = %s WHERE question_id = %s", (new_book, old["question_id"])
                    )
                changes["book_id"] = [old["book_id"], new_book]
            if new_text != old["text"]:
                changes["text"] = [old["text"][:120], new_text[:120]]
            conn.execute(
                "UPDATE excerpts SET book_id = %s, text = %s, updated_at = now() WHERE id = %s",
                (new_book, new_text, excerpt_id),
            )
        if body.is_active is not None and body.is_active != old["is_active"]:
            if old["question_id"]:
                conn.execute("UPDATE questions SET is_active = %s WHERE id = %s", (body.is_active, old["question_id"]))
            else:
                conn.execute(
                    "INSERT INTO questions (type, excerpt_id, is_active) VALUES ('excerpt_book', %s, %s)",
                    (excerpt_id, body.is_active),
                )
            changes["is_active"] = [old["is_active"], body.is_active]
        if changes:
            action = "excerpt.update" if set(changes) - {"is_active"} else ("excerpt.show" if body.is_active else "excerpt.hide")
            audit(conn, admin, action, "excerpt", excerpt_id, {"book": old["book"], **changes})
        return _excerpt_or_404(conn, excerpt_id)


@app.delete("/api/py/admin/excerpts/{excerpt_id}")
def admin_excerpt_delete(excerpt_id: int, request: Request):
    with db() as conn:
        admin = require_admin(request, conn)
        e = _excerpt_or_404(conn, excerpt_id)
        if conn.execute(
            """SELECT 1 FROM round_items ri JOIN questions q ON q.id = ri.question_id
               WHERE q.excerpt_id = %s LIMIT 1""",
            (excerpt_id,),
        ).fetchone():
            raise HTTPException(409, "Bu parcha o'yinlarda ishlatilgan — o'chirib bo'lmaydi, faqat yashirish mumkin.")
        conn.execute("DELETE FROM excerpts WHERE id = %s", (excerpt_id,))
        audit(conn, admin, "excerpt.delete", "excerpt", excerpt_id, {"book": e["book"], "text": e["text"][:120]})
    return {"ok": True}


# ---------- Admin: Excel importi ----------

def _read_xlsx(data: bytes):
    from io import BytesIO

    from openpyxl import load_workbook  # faqat import paytida yuklanadi (boshqa so'rovlar tezroq)

    try:
        wb = load_workbook(BytesIO(data), read_only=True, data_only=True)
    except Exception:
        raise HTTPException(422, "Faylni o'qib bo'lmadi. .xlsx formatidagi Excel fayl yuklang.")
    ws = wb.worksheets[0]
    rows = ws.iter_rows(values_only=True)
    header = [str(h).strip() if h is not None else "" for h in next(rows, [])]
    return header, [list(r) for r in rows]


def _guess_col(header: list[str], words: tuple[str, ...], default: int) -> int:
    for i, h in enumerate(header):
        if any(w in h.lower() for w in words):
            return i
    return default


@app.post("/api/py/admin/import")
async def admin_import(request: Request, commit: bool = False, excerpt_col: int | None = None,
                       title_col: int | None = None, filename: str = "import.xlsx"):
    """So'rov tanasi — xom .xlsx fayl. commit=false: faqat oldindan ko'rish; commit=true: saqlash."""
    with db() as conn:  # ruxsat fayl o'qilishidan OLDIN tekshiriladi
        require_admin(request, conn)
    data = await request.body()
    if not data:
        raise HTTPException(422, "Fayl yuborilmadi")
    if len(data) > IMPORT_MAX_BYTES:
        raise HTTPException(413, "Fayl juda katta (4 MB dan oshmasin). Uni bir necha qismga bo'ling.")
    header, rows = _read_xlsx(data)
    if not header:
        raise HTTPException(422, "Faylning birinchi qatorida ustun sarlavhalari bo'lishi kerak")
    ei = excerpt_col if excerpt_col is not None else _guess_col(header, ("parcha", "matn", "text", "excerpt"), 0)
    ti = title_col if title_col is not None else _guess_col(header, ("asar", "kitob", "nomi", "title", "book"), 1)
    if not (0 <= ei < len(header) and 0 <= ti < len(header)) or ei == ti:
        raise HTTPException(422, "Parcha va asar nomi ustunlari to'g'ri tanlanmagan")
    source = re.sub(r"[^\w.\- ]", "", filename)[:100] or "import.xlsx"

    with db() as conn:
        admin = require_admin(request, conn)
        existing = {r["title_key"]: r for r in conn.execute("SELECT id, title, title_key FROM books").fetchall()}
        items, skipped, seen = [], [], set()
        for n, row in enumerate(rows, start=2):
            raw = row[ei] if ei < len(row) else None
            title = row[ti] if ti < len(row) else None
            if raw is None and title is None:
                continue
            if not raw or not str(raw).strip():
                skipped.append({"row": n, "reason": "parcha bo'sh"})
                continue
            if not title or not str(title).strip():
                skipped.append({"row": n, "reason": "asar nomi bo'sh"})
                continue
            raw, title = str(raw), clean_title(str(title))
            text = clean_text(raw)
            if len(text) < MIN_EXCERPT_LEN:
                skipped.append({"row": n, "reason": f"parcha juda qisqa ({len(text)} belgi)"})
                continue
            key = (title_key(title), hashlib.md5(text.encode()).hexdigest())
            if key in seen:
                skipped.append({"row": n, "reason": "faylda takrorlangan"})
                continue
            seen.add(key)
            items.append({"row": n, "title": title, "key": key[0], "raw": raw, "text": text})

        # Bazada allaqachon bor parchalar
        in_db = set()
        if items:
            found = conn.execute(
                """SELECT b.title_key, md5(e.text) AS h FROM excerpts e JOIN books b ON b.id = e.book_id
                   WHERE md5(e.text) = ANY(%s)""",
                ([hashlib.md5(i["text"].encode()).hexdigest() for i in items],),
            ).fetchall()
            in_db = {(f["title_key"], f["h"]) for f in found}
        new_items = [i for i in items if (i["key"], hashlib.md5(i["text"].encode()).hexdigest()) not in in_db]

        # Kitoblar: yangi va mavjud; yangi kitob nomi mavjudiga o'xshasa — ogohlantirish
        books = {}
        for i in items:
            b = books.setdefault(i["key"], {"title": i["title"], "new": i["key"] not in existing, "excerpts": 0, "new_excerpts": 0})
            b["excerpts"] += 1
        for i in new_items:
            books[i["key"]]["new_excerpts"] += 1
        for k, b in books.items():
            if b["new"]:
                similar = [e["title"] for e in existing.values() if title_match(b["title"], e["title"])[0] >= 1
                           or title_match(e["title"], b["title"])[0] >= 1]
                if similar:
                    b["similar"] = similar[:3]

        summary = {
            "header": header, "excerpt_col": ei, "title_col": ti,
            "rows": len(items) + len(skipped), "valid": len(items), "skipped": skipped[:200],
            "skipped_count": len(skipped), "already_in_db": len(items) - len(new_items),
            "new_excerpts": len(new_items), "new_books": sum(1 for b in books.values() if b["new"]),
            "books": sorted(books.values(), key=lambda b: (not b["new"], b["title"])),
            "sample": [{"row": i["row"], "title": i["title"], "text": i["text"][:200]} for i in new_items[:5]],
            "committed": False,
        }
        if not commit:
            return summary

        book_ids = {k: v["id"] for k, v in existing.items()}
        for i in new_items:
            if i["key"] not in book_ids:
                book_ids[i["key"]] = conn.execute(
                    """INSERT INTO books (title, title_key) VALUES (%s, %s)
                       ON CONFLICT (title_key) DO UPDATE SET title_key = EXCLUDED.title_key RETURNING id""",
                    (i["title"], i["key"]),
                ).fetchone()["id"]
            eid = conn.execute(
                """INSERT INTO excerpts (book_id, text_raw, text, source) VALUES (%s, %s, %s, %s)
                   ON CONFLICT (book_id, md5(text)) DO NOTHING RETURNING id""",
                (book_ids[i["key"]], i["raw"], i["text"], source),
            ).fetchone()
            if eid:
                conn.execute(
                    "INSERT INTO questions (type, excerpt_id) VALUES ('excerpt_book', %s) ON CONFLICT DO NOTHING",
                    (eid["id"],),
                )
        audit(conn, admin, "import", "import", None,
              {"file": source, "new_books": summary["new_books"], "new_excerpts": summary["new_excerpts"],
               "skipped": summary["skipped_count"], "already_in_db": summary["already_in_db"]})
    summary["committed"] = True
    return summary


# ---------- Admin: foydalanuvchilar ----------

class UserPatch(BaseModel):
    role: Literal["user", "admin"] | None = None
    blocked: bool | None = None
    unlock: bool | None = None  # ko'p xato urinishdan keyingi vaqtinchalik blokni olib tashlash


USER_SELECT = """
    SELECT p.id, p.first_name, p.last_name, p.login, p.phone, p.email, p.role, p.blocked_at, p.created_at,
           (p.locked_until > now()) IS TRUE AS locked,
           (SELECT count(*) FROM rounds r WHERE r.player_id = p.id AND r.finished_at IS NOT NULL) AS rounds,
           (SELECT max(score) FROM rounds r WHERE r.player_id = p.id AND r.finished_at IS NOT NULL AND r.mode = 'timed') AS best_test,
           (SELECT max(score) FROM rounds r WHERE r.player_id = p.id AND r.finished_at IS NOT NULL AND r.mode = 'practice') AS best_written,
           (SELECT max(started_at) FROM rounds r WHERE r.player_id = p.id) AS last_played
    FROM players p
"""


@app.get("/api/py/admin/users")
def admin_users(request: Request, q: str | None = None, role: Literal["all", "user", "admin"] = "all",
                status: Literal["all", "active", "blocked"] = "all", page: int = 1):
    limit, offset = _page(page)
    where = ["""(%(q)s::text IS NULL OR p.first_name ILIKE %(q)s OR p.last_name ILIKE %(q)s
                 OR p.login ILIKE %(q)s OR p.email ILIKE %(q)s OR p.phone ILIKE %(q)s)"""]
    if role != "all":
        where.append("p.role = %(role)s")
    if status == "active":
        where.append("p.blocked_at IS NULL")
    elif status == "blocked":
        where.append("p.blocked_at IS NOT NULL")
    params = {"q": _like(q), "role": role}
    with db() as conn:
        require_admin(request, conn)
        total = conn.execute(f"SELECT count(*) AS n FROM players p WHERE {' AND '.join(where)}", params).fetchone()["n"]
        rows = conn.execute(
            USER_SELECT + f" WHERE {' AND '.join(where)} ORDER BY p.created_at DESC LIMIT %(limit)s OFFSET %(offset)s",
            {**params, "limit": limit, "offset": offset},
        ).fetchall()
    return {"rows": rows, "total": total, "page": max(1, page), "page_size": PAGE_SIZE}


def _user_or_404(conn, user_id: UUID):
    row = conn.execute(USER_SELECT + " WHERE p.id = %s", (user_id,)).fetchone()
    if not row:
        raise HTTPException(404, "Foydalanuvchi topilmadi")
    return row


@app.patch("/api/py/admin/users/{user_id}")
def admin_user_update(user_id: UUID, body: UserPatch, request: Request):
    with db() as conn:
        admin = require_admin(request, conn)
        u = _user_or_404(conn, user_id)
        who = f"{u['first_name']} {u['last_name']} (@{u['login']})"
        if user_id == admin["id"] and (body.role == "user" or body.blocked):
            raise HTTPException(409, "O'zingizni bloklay yoki admin huquqidan mahrum qila olmaysiz")
        if body.role is not None and body.role != u["role"]:
            conn.execute("UPDATE players SET role = %s WHERE id = %s", (body.role, user_id))
            audit(conn, admin, "user.role", "user", user_id, {"user": who, "role": [u["role"], body.role]})
        if body.blocked is not None and body.blocked != bool(u["blocked_at"]):
            if body.blocked:
                conn.execute("UPDATE players SET blocked_at = now() WHERE id = %s", (user_id,))
                conn.execute("DELETE FROM sessions WHERE player_id = %s", (user_id,))  # darhol tizimdan chiqariladi
                audit(conn, admin, "user.block", "user", user_id, {"user": who})
            else:
                conn.execute("UPDATE players SET blocked_at = NULL WHERE id = %s", (user_id,))
                audit(conn, admin, "user.unblock", "user", user_id, {"user": who})
        if body.unlock and u["locked"]:
            conn.execute("UPDATE players SET failed_logins = 0, locked_until = NULL WHERE id = %s", (user_id,))
            audit(conn, admin, "user.unlock", "user", user_id, {"user": who})
        return _user_or_404(conn, user_id)


@app.post("/api/py/admin/users/{user_id}/reset-password")
def admin_user_reset_password(user_id: UUID, request: Request):
    with db() as conn:
        admin = require_admin(request, conn)
        u = _user_or_404(conn, user_id)
        letters, digits = "abcdefghjkmnpqrstuvwxyz", "23456789"  # o'xshash belgilar (0/o, 1/l/i) yo'q
        while True:
            temp = "".join(secrets.choice(letters + digits) for _ in range(10))
            if any(c in letters for c in temp) and any(c in digits for c in temp):
                break
        conn.execute(
            "UPDATE players SET password_hash = %s, failed_logins = 0, locked_until = NULL WHERE id = %s",
            (hash_password(temp), user_id),
        )
        conn.execute("DELETE FROM sessions WHERE player_id = %s", (user_id,))
        audit(conn, admin, "user.reset_password", "user", user_id,
              {"user": f"{u['first_name']} {u['last_name']} (@{u['login']})"})
    return {"temp_password": temp}


# ---------- Admin: jurnal ----------

@app.get("/api/py/admin/audit")
def admin_audit(request: Request, entity: Literal["all", "book", "excerpt", "user", "import"] = "all", page: int = 1):
    limit, offset = _page(page)
    with db() as conn:
        require_admin(request, conn)
        params = {"entity": None if entity == "all" else entity, "limit": limit, "offset": offset}
        total = conn.execute(
            "SELECT count(*) AS n FROM audit_log WHERE %(entity)s::text IS NULL OR entity = %(entity)s", params
        ).fetchone()["n"]
        rows = conn.execute(
            """SELECT id, actor_name, action, entity, entity_id, details, created_at FROM audit_log
               WHERE %(entity)s::text IS NULL OR entity = %(entity)s
               ORDER BY id DESC LIMIT %(limit)s OFFSET %(offset)s""",
            params,
        ).fetchall()
    return {"rows": rows, "total": total, "page": max(1, page), "page_size": PAGE_SIZE}
