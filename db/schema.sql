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

-- O'yinchilar (ro'yxatdan o'tgan foydalanuvchilar)
CREATE TABLE IF NOT EXISTS players (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name         TEXT NOT NULL,
    last_name          TEXT NOT NULL,
    phone              TEXT NOT NULL UNIQUE,     -- +998XXXXXXXXX ko'rinishida
    email              TEXT NOT NULL UNIQUE,     -- kichik harflarda
    email_verified_at  TIMESTAMPTZ,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Emailga yuboriladigan bir martalik kirish kodlari (kodning o'zi emas, xeshi saqlanadi)
CREATE TABLE IF NOT EXISTS login_codes (
    id          BIGSERIAL PRIMARY KEY,
    player_id   UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    code_hash   TEXT NOT NULL,
    attempts    SMALLINT NOT NULL DEFAULT 0,
    expires_at  TIMESTAMPTZ NOT NULL,
    used_at     TIMESTAMPTZ,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_codes_player_idx ON login_codes(player_id, created_at DESC);

-- Sessiyalar (cookie'dagi tokenning xeshi)
CREATE TABLE IF NOT EXISTS sessions (
    token_hash  TEXT PRIMARY KEY,
    player_id   UUID NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    expires_at  TIMESTAMPTZ NOT NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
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
