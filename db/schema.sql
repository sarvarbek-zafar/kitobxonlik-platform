-- Kitobxonlik platformasi: Postgres (Neon) sxemasi.
-- Qayta ishga tushirish xavfsiz (IF NOT EXISTS).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Kitoblar
CREATE TABLE IF NOT EXISTS books (
    id          BIGSERIAL PRIMARY KEY,
    title       TEXT NOT NULL,
    title_key   TEXT NOT NULL UNIQUE,        -- normallashtirilgan nom (dublikatlarni oldini olish)
    author      TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Kitobdan parchalar (bitta kitobga bir nechta parcha)
CREATE TABLE IF NOT EXISTS excerpts (
    id          BIGSERIAL PRIMARY KEY,
    book_id     BIGINT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    text_raw    TEXT NOT NULL,               -- Excel'dagi asl matn (OCR xatolari bilan)
    text        TEXT NOT NULL,               -- tozalangan matn (o'yinda ko'rsatiladi)
    source      TEXT,                        -- masalan, import fayli nomi
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (book_id, text)
);
CREATE INDEX IF NOT EXISTS excerpts_book_idx ON excerpts(book_id);

-- Umumiy savollar jadvali: yangi savol turlari migratsiyasiz qo'shiladi.
--   type = 'excerpt_book' -> payload {}  (to'g'ri javob excerpt.book_id)
--   type = 'mcq'          -> payload {"question": "...", "options": [...], "answer": 0}  (keyingi fazalar)
CREATE TABLE IF NOT EXISTS questions (
    id          BIGSERIAL PRIMARY KEY,
    type        TEXT NOT NULL,
    excerpt_id  BIGINT REFERENCES excerpts(id) ON DELETE CASCADE,
    payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
    difficulty  SMALLINT,
    is_active   BOOLEAN NOT NULL DEFAULT true,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS questions_type_active_idx ON questions(type) WHERE is_active;
CREATE UNIQUE INDEX IF NOT EXISTS questions_excerpt_type_uq ON questions(excerpt_id, type) WHERE excerpt_id IS NOT NULL;

-- O'yinchilar. Hozircha anonim (brauzerdagi id + ism); keyin email (Google login) bog'lanadi.
CREATE TABLE IF NOT EXISTS players (
    id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    display_name  TEXT NOT NULL,
    email         TEXT UNIQUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Raundlar: mashq (practice) yoki vaqtli (timed) 10 savollik raund
CREATE TABLE IF NOT EXISTS rounds (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    player_id    UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    mode         TEXT NOT NULL CHECK (mode IN ('practice', 'timed')),
    total        SMALLINT NOT NULL,
    score        SMALLINT NOT NULL DEFAULT 0,
    started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    finished_at  TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS rounds_player_idx ON rounds(player_id);
CREATE INDEX IF NOT EXISTS rounds_leaderboard_idx ON rounds(mode, score DESC) WHERE finished_at IS NOT NULL;

-- Raunddagi har bir savol: berilgan variantlar va o'yinchi javobi
CREATE TABLE IF NOT EXISTS round_items (
    round_id     UUID NOT NULL REFERENCES rounds(id) ON DELETE CASCADE,
    position     SMALLINT NOT NULL,
    question_id  BIGINT NOT NULL REFERENCES questions(id),
    options      JSONB NOT NULL,             -- variantlar: book id lar ro'yxati
    correct      BIGINT NOT NULL,            -- to'g'ri book id (mijozga yuborilmaydi)
    chosen       BIGINT,
    is_correct   BOOLEAN,
    time_ms      INTEGER,
    answered_at  TIMESTAMPTZ,
    PRIMARY KEY (round_id, position)
);
