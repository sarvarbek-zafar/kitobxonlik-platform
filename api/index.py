"""Kitobxonlik platformasi backend'i (FastAPI).

Vercel'da Python serverless funksiya sifatida ishlaydi; barcha yo'llar /api/py/ ostida.
Lokal: `npm run dev` (Next.js + uvicorn birga) yoki `uvicorn api.index:app --reload --port 8000`.
"""

import os
import random
from contextlib import contextmanager
from typing import Literal
from uuid import UUID

import psycopg
from fastapi import FastAPI, HTTPException
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
from pydantic import BaseModel, Field

ROUND_SIZE = 10
OPTIONS_PER_QUESTION = 4
TIMED_LIMIT_MS = 30_000  # vaqtli raundda bitta savolga 30 soniya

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

class PlayerIn(BaseModel):
    display_name: str = Field(min_length=1, max_length=40)
    player_id: UUID | None = None


class RoundIn(PlayerIn):
    mode: Literal["practice", "timed"] = "practice"


class AnswerIn(BaseModel):
    position: int = Field(ge=0)
    book_id: int
    time_ms: int | None = Field(default=None, ge=0)


# ---------- Yo'llar ----------

@app.get("/api/py/health")
def health():
    with db() as conn:
        row = conn.execute(
            "SELECT (SELECT count(*) FROM books) AS books, (SELECT count(*) FROM excerpts) AS excerpts"
        ).fetchone()
    return {"ok": True, **row}


def upsert_player(conn, p: PlayerIn) -> UUID:
    name = p.display_name.strip()
    if p.player_id:
        row = conn.execute(
            "UPDATE players SET display_name = %s WHERE id = %s RETURNING id", (name, p.player_id)
        ).fetchone()
        if row:
            return row["id"]
    return conn.execute(
        "INSERT INTO players (display_name) VALUES (%s) RETURNING id", (name,)
    ).fetchone()["id"]


@app.post("/api/py/rounds")
def create_round(body: RoundIn):
    with db() as conn:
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

        player_id = upsert_player(conn, body)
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
        "player_id": player_id,
        "mode": body.mode,
        "time_limit_ms": TIMED_LIMIT_MS if body.mode == "timed" else None,
        "items": items,
    }


@app.post("/api/py/rounds/{round_id}/answer")
def answer(round_id: UUID, body: AnswerIn):
    with db() as conn:
        item = conn.execute(
            """SELECT ri.options, ri.correct, ri.chosen, r.mode, r.finished_at, b.title AS correct_title
               FROM round_items ri
               JOIN rounds r ON r.id = ri.round_id
               JOIN books b ON b.id = ri.correct
               WHERE ri.round_id = %s AND ri.position = %s""",
            (round_id, body.position),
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
def finish(round_id: UUID):
    with db() as conn:
        row = conn.execute(
            """UPDATE rounds SET finished_at = COALESCE(finished_at, now())
               WHERE id = %s RETURNING score, total, mode""",
            (round_id,),
        ).fetchone()
    if not row:
        raise HTTPException(404, "Raund topilmadi")
    return row


@app.get("/api/py/leaderboard")
def leaderboard(mode: Literal["practice", "timed"] = "timed", limit: int = 20):
    limit = max(1, min(limit, 100))
    with db() as conn:
        rows = conn.execute(
            """SELECT p.display_name, max(r.score) AS best_score, count(*) AS rounds_played
               FROM rounds r JOIN players p ON p.id = r.player_id
               WHERE r.finished_at IS NOT NULL AND r.mode = %s
               GROUP BY p.id, p.display_name
               ORDER BY best_score DESC, rounds_played ASC
               LIMIT %s""",
            (mode, limit),
        ).fetchall()
    return {"mode": mode, "rows": rows}
