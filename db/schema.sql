-- =====================================================================
-- Kitobxon platformasi — Postgres (Neon) sxemasi
-- =====================================================================
-- Qanday qo'llanadi:
--   * Neon konsoli → SQL Editor → shu faylni to'liq qo'yib "Run", yoki
--   * python scripts/apply_schema.py   (DATABASE_URL bilan)
-- Qayta ishga tushirish xavfsiz: hamma joyda IF NOT EXISTS; mavjud ma'lumot o'chmaydi.
-- Avvalgi (email-kodli) sxema qo'llangan bazani ham avtomatik yangilaydi (pastdagi 2-bo'lim).
-- Tekshirish: db/check.sql
-- =====================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;   -- gen_random_uuid() (PG13+ da o'rnatilgan, zarar qilmaydi)


-- ---------------------------------------------------------------------
-- 1. Jadvallar
-- ---------------------------------------------------------------------

-- Kitoblar
CREATE TABLE IF NOT EXISTS books (
    id          BIGSERIAL PRIMARY KEY,
    title       TEXT NOT NULL,
    title_key   TEXT NOT NULL UNIQUE,        -- normallashtirilgan nom (dublikatlarni oldini olish)
    author      TEXT,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Kitobdan parchalar (bitta kitobga bir nechta parcha).
-- Dublikatga qarshi yagonalik matnning o'zida emas, uning md5 xeshida (pastdagi indeks):
-- uzun parcha (~2 000+ belgi) to'g'ridan-to'g'ri btree indeksga sig'maydi va importni buzadi.
CREATE TABLE IF NOT EXISTS excerpts (
    id          BIGSERIAL PRIMARY KEY,
    book_id     BIGINT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    text_raw    TEXT NOT NULL,               -- Excel'dagi asl matn (OCR xatolari bilan)
    text        TEXT NOT NULL,               -- tozalangan matn (o'yinda ko'rsatiladi)
    source      TEXT,                        -- masalan, import fayli nomi
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Umumiy savollar jadvali: yangi savol turlari migratsiyasiz qo'shiladi.
--   type = 'excerpt_book'   -> payload {}  (to'g'ri javob excerpt.book_id)
--   type = 'excerpt_answer' -> payload {"answer": "Tangribaliq", "alts": ["..."]}
--                              (parcha ichidagi savolga javob; faqat yozma javobda, kitob — excerpt.book_id)
--   type = 'mcq'          -> payload {"question": "...", "options": [...], "answer": 0}  (keyingi fazalar)
CREATE TABLE IF NOT EXISTS questions (
    id          BIGSERIAL PRIMARY KEY,
    type        TEXT NOT NULL,
    excerpt_id  BIGINT REFERENCES excerpts(id) ON DELETE CASCADE,
    payload     JSONB NOT NULL DEFAULT '{}'::jsonb,
    difficulty  SMALLINT,
    is_active   BOOLEAN NOT NULL DEFAULT true,  -- o'chirish o'rniga false qiling (eski raundlar buzilmaydi)
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- O'yinchilar. Parolning o'zi saqlanmaydi: faqat scrypt xeshi (tasodifiy tuz bilan).
CREATE TABLE IF NOT EXISTS players (
    id             UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    first_name     TEXT NOT NULL,
    last_name      TEXT NOT NULL,
    phone          TEXT NOT NULL UNIQUE,     -- +998XXXXXXXXX ko'rinishida
    email          TEXT NOT NULL UNIQUE,     -- kichik harflarda (tasdiqlanmaydi)
    login          TEXT NOT NULL,            -- kichik harflarda, a-z 0-9 _ . (yagonaligi 3-bo'limdagi indeksda)
    password_hash  TEXT NOT NULL,            -- scrypt$N$r$p$tuz$xesh
    failed_logins  SMALLINT NOT NULL DEFAULT 0,
    locked_until   TIMESTAMPTZ,              -- ketma-ket xato urinishlardan so'ng vaqtincha blok
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Sessiyalar (cookie'dagi tokenning faqat SHA-256 xeshi)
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


-- ---------------------------------------------------------------------
-- 2. Avvalgi sxemalardan yangilash (yangi bazada hech narsa qilmaydi)
-- ---------------------------------------------------------------------

-- 2a. Email-kodli avtorizatsiyadan login/parolga o'tish.
--     Eski akkauntlarda parol yo'q — ular kira olmaydi va telefon/emailni band qilib turadi,
--     shuning uchun o'chiriladi (ularning raundlari ham). Bu faqat ishga tushirishdan oldingi sinov bazasiga tegishli.
ALTER TABLE players ADD COLUMN IF NOT EXISTS login TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE players ADD COLUMN IF NOT EXISTS failed_logins SMALLINT NOT NULL DEFAULT 0;
ALTER TABLE players ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ;
DELETE FROM players WHERE password_hash IS NULL OR login IS NULL;
ALTER TABLE players ALTER COLUMN login SET NOT NULL;
ALTER TABLE players ALTER COLUMN password_hash SET NOT NULL;
ALTER TABLE players DROP COLUMN IF EXISTS email_verified_at;
DROP TABLE IF EXISTS login_codes;

-- 2b. Login yagonaligi: 3-bo'limdagi players_login_uq indeksiga o'tkaziladi (dublikat indeks bo'lmasin).
ALTER TABLE players DROP CONSTRAINT IF EXISTS players_login_key;

-- 2c. Parchalar: matn bo'yicha UNIQUE cheklovi o'rniga md5 indeksi (uzun matnlar uchun).
ALTER TABLE excerpts DROP CONSTRAINT IF EXISTS excerpts_book_id_text_key;

-- 2d. Rollar va boshqaruv (admin panel).
--     role: 'user' — oddiy o'yinchi (hamma yangi akkauntlar), 'admin' — admin panelga kiradi.
--     Birinchi adminni qo'lda tayinlang:  UPDATE players SET role = 'admin' WHERE login = 'sizning_login';
ALTER TABLE players ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE players ADD COLUMN IF NOT EXISTS blocked_at TIMESTAMPTZ;   -- NULL emas = bloklangan (kira olmaydi, reytingda yo'q)
ALTER TABLE books   ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;  -- false = o'yindan yashirilgan
ALTER TABLE excerpts ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ;

-- Admin amallari jurnali: kim, qachon, nimani o'zgartirdi
CREATE TABLE IF NOT EXISTS audit_log (
    id          BIGSERIAL PRIMARY KEY,
    actor_id    UUID REFERENCES players(id) ON DELETE SET NULL,
    actor_name  TEXT NOT NULL,                -- o'yinchi o'chirilsa ham ism qolsin
    action      TEXT NOT NULL,                -- masalan: book.update, excerpt.hide, user.block
    entity      TEXT NOT NULL,                -- book | excerpt | summary | user | import
    entity_id   TEXT,
    details     JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);


-- 2e. Tanlov ro'yxatlari (nizom, 5-ilova) va toifalar.
--     Bitta kitob bir nechta ro'yxatda bo'lishi mumkin (masalan, "Qoraqalpoqnoma": 15–19 va oila).
CREATE TABLE IF NOT EXISTS book_lists (
    code     TEXT PRIMARY KEY,                 -- yk_10_14 | yk_15_19 | yk_20_30 | oila
    contest  TEXT NOT NULL,                    -- "Yosh kitobxon" | "Yosh kitobxon oila"
    title    TEXT NOT NULL,                    -- toifa nomi: "10–14 yosh", "Oila"
    sort     SMALLINT NOT NULL DEFAULT 0
);
INSERT INTO book_lists (code, contest, title, sort) VALUES
    ('yk_10_14', 'Yosh kitobxon', '10–14 yosh', 1),
    ('yk_15_19', 'Yosh kitobxon', '15–19 yosh', 2),
    ('yk_20_30', 'Yosh kitobxon', '20–30 yosh', 3),
    ('oila',     'Yosh kitobxon oila', 'Oila', 4)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS book_list_items (
    list_code  TEXT NOT NULL REFERENCES book_lists(code) ON DELETE CASCADE,
    book_id    BIGINT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    position   SMALLINT,                       -- nizomdagi tartib raqami
    PRIMARY KEY (list_code, book_id)
);

ALTER TABLE books ADD COLUMN IF NOT EXISTS genre TEXT;                                   -- roman, qissa, doston...
ALTER TABLE books ADD COLUMN IF NOT EXISTS aliases TEXT[] NOT NULL DEFAULT '{}';         -- yozma javobda ham qabul qilinadigan nomlar
ALTER TABLE books ADD COLUMN IF NOT EXISTS in_mutolaa BOOLEAN NOT NULL DEFAULT false;    -- "Mutolaa"da mavjud

-- Foydalanuvchi toifasi: bir marta o'zi tanlaydi, keyin faqat admin o'zgartiradi.
ALTER TABLE players ADD COLUMN IF NOT EXISTS list_code TEXT REFERENCES book_lists(code);
ALTER TABLE players ADD COLUMN IF NOT EXISTS list_chosen_at TIMESTAMPTZ;

-- Raund qaysi toifa ro'yxati bo'yicha o'ynalgan va "xatolar ustida ishlash" rejimimi
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS list_code TEXT REFERENCES book_lists(code);
ALTER TABLE rounds ADD COLUMN IF NOT EXISTS focus BOOLEAN NOT NULL DEFAULT false;


-- 2f. Asar xulosalari: bitta kitobga bir nechta xulosa (qisqa mazmun, g'oya, obrazlar ...).
--     Matndagi xatboshilar (bo'sh qator) saqlanadi.
CREATE TABLE IF NOT EXISTS summaries (
    id          BIGSERIAL PRIMARY KEY,
    book_id     BIGINT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
    title       TEXT,                          -- ixtiyoriy sarlavha: "Qisqa mazmun", "Asosiy g'oya"
    body        TEXT NOT NULL,
    source      TEXT,                          -- muallif yoki manba (ixtiyoriy)
    position    INT NOT NULL DEFAULT 0,        -- kitob ichidagi tartib
    is_active   BOOLEAN NOT NULL DEFAULT true, -- false — foydalanuvchilarga ko'rinmaydi
    created_by  UUID REFERENCES players(id) ON DELETE SET NULL,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ,
    CONSTRAINT summaries_body_len CHECK (char_length(body) BETWEEN 20 AND 60000),
    CONSTRAINT summaries_title_len CHECK (title IS NULL OR char_length(title) <= 200)
);
CREATE INDEX IF NOT EXISTS summaries_book_idx ON summaries (book_id, position, id);
-- bitta kitobda aynan bir xil matn ikki marta saqlanmasin (Excel qayta yuklanganda)
CREATE UNIQUE INDEX IF NOT EXISTS summaries_book_body_md5_uq ON summaries (book_id, md5(body));

-- ---------------------------------------------------------------------
-- 3. Indekslar
-- ---------------------------------------------------------------------

CREATE INDEX IF NOT EXISTS excerpts_book_idx ON excerpts(book_id);
CREATE UNIQUE INDEX IF NOT EXISTS excerpts_book_text_md5_uq ON excerpts(book_id, md5(text));

CREATE INDEX IF NOT EXISTS questions_type_active_idx ON questions(type) WHERE is_active;
CREATE UNIQUE INDEX IF NOT EXISTS questions_excerpt_type_uq ON questions(excerpt_id, type) WHERE excerpt_id IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS players_login_uq ON players(login);
CREATE INDEX IF NOT EXISTS sessions_player_idx ON sessions(player_id);   -- chiqish / parol o'zgartirishda
CREATE INDEX IF NOT EXISTS sessions_expires_idx ON sessions(expires_at); -- eskirganlarini tozalash

DROP INDEX IF EXISTS rounds_player_idx;  -- eski (faqat player_id) indeks, quyidagisi uni qoplaydi
CREATE INDEX IF NOT EXISTS rounds_player_recent_idx ON rounds(player_id, finished_at DESC);  -- profil: so'nggi raundlar
CREATE INDEX IF NOT EXISTS rounds_leaderboard_idx ON rounds(mode, score DESC) WHERE finished_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS round_items_question_idx ON round_items(question_id);
CREATE INDEX IF NOT EXISTS round_items_correct_idx ON round_items(correct);
CREATE INDEX IF NOT EXISTS audit_log_created_idx ON audit_log(created_at DESC);
CREATE INDEX IF NOT EXISTS book_list_items_book_idx ON book_list_items(book_id);
CREATE INDEX IF NOT EXISTS rounds_list_leaderboard_idx ON rounds(list_code, mode, score DESC) WHERE finished_at IS NOT NULL AND NOT focus;


-- ---------------------------------------------------------------------
-- 4. Ma'lumot to'g'riligi cheklovlari (ilova ham tekshiradi; bu — oxirgi himoya chizig'i)
-- ---------------------------------------------------------------------
-- NOT VALID: mavjud qatorlarni tekshirmasdan qo'shiladi (eski bazada qayta ishga tushirish yiqilmasin),
-- yangi va o'zgartirilgan qatorlar esa albatta tekshiriladi.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'players_phone_format') THEN
        ALTER TABLE players ADD CONSTRAINT players_phone_format CHECK (phone ~ '^\+998[0-9]{9}$') NOT VALID;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'players_login_format') THEN
        ALTER TABLE players ADD CONSTRAINT players_login_format CHECK (login ~ '^[a-z0-9_.]{3,30}$') NOT VALID;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'players_email_lower') THEN
        ALTER TABLE players ADD CONSTRAINT players_email_lower CHECK (email = lower(email)) NOT VALID;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'players_failed_logins_nonneg') THEN
        ALTER TABLE players ADD CONSTRAINT players_failed_logins_nonneg CHECK (failed_logins >= 0) NOT VALID;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'rounds_score_range') THEN
        ALTER TABLE rounds ADD CONSTRAINT rounds_score_range CHECK (score >= 0 AND score <= total) NOT VALID;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'players_role_known') THEN
        ALTER TABLE players ADD CONSTRAINT players_role_known CHECK (role IN ('user', 'admin')) NOT VALID;
    END IF;
    -- 'excerpt_answer' qo'shilgan: eski cheklov (unda bu tur yo'q) yangisi bilan almashtiriladi
    IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'questions_type_known'
               AND pg_get_constraintdef(oid) NOT LIKE '%excerpt_answer%') THEN
        ALTER TABLE questions DROP CONSTRAINT questions_type_known;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'questions_type_known') THEN
        ALTER TABLE questions ADD CONSTRAINT questions_type_known
            CHECK (type IN ('excerpt_book', 'excerpt_answer', 'mcq')) NOT VALID;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'questions_answer_payload') THEN
        ALTER TABLE questions ADD CONSTRAINT questions_answer_payload
            CHECK (type <> 'excerpt_answer' OR coalesce(payload->>'answer', '') <> '') NOT VALID;
    END IF;
END $$;


-- ---------------------------------------------------------------------
-- 5. Xizmat funksiyasi: eskirgan sessiyalarni tozalash
-- ---------------------------------------------------------------------
-- Ilova kirishda o'yinchining eskirgan sessiyalarini o'zi o'chiradi; to'liq tozalash uchun
-- vaqti-vaqti bilan:  SELECT cleanup_expired_sessions();
CREATE OR REPLACE FUNCTION cleanup_expired_sessions() RETURNS integer
LANGUAGE sql AS $$
    WITH d AS (DELETE FROM sessions WHERE expires_at < now() RETURNING 1)
    SELECT count(*)::int FROM d;
$$;


-- ---------------------------------------------------------------------
-- 6. Bir martalik tuzatish: "Javob (Kitob)" nomi bilan import qilingan parchalar
-- ---------------------------------------------------------------------
-- Avvalgi import "Tangribaliq (Botir Tangriqut)" katagini butunligicha KITOB NOMI deb saqlagan.
-- Bunday soxta "kitob"ning parchalari haqiqiy kitobga ("Botir Tangriqut") ko'chiriladi va
-- savol turi 'excerpt_answer' (javob: "Tangribaliq") bo'ladi; bo'shab qolgan soxta kitob o'chiriladi.
-- Faqat BARCHA parchalari savolga o'xshagan ("____" yoki "... toping!") kitoblarga tegadi,
-- shuning uchun "Asar (qissa)" kabi oddiy nomlar o'zgarmaydi. Qayta ishga tushirish xavfsiz.
DO $$
DECLARE
    fb      RECORD;
    parts   TEXT[];
    tkey    TEXT;
    target  BIGINT;
    n_books INT := 0;
    n_q     INT := 0;
    cnt     INT;
BEGIN
    FOR fb IN
        SELECT b.id, btrim(r.m[1]) AS ans, btrim(r.m[2]) AS inner_title
        FROM books b CROSS JOIN LATERAL regexp_match(b.title, '^\s*(.+?)\s*\(([^()]+)\)\s*$') AS r(m)
        WHERE r.m IS NOT NULL
          AND EXISTS (SELECT 1 FROM excerpts e WHERE e.book_id = b.id)
          AND NOT EXISTS (SELECT 1 FROM excerpts e WHERE e.book_id = b.id AND e.text !~* '_{2,}|toping\s*[!?.]')
    LOOP
        -- kitob kaliti: api/index.py dagi title_key() bilan bir xil
        tkey := btrim(regexp_replace(regexp_replace(lower(fb.inner_title), '[«»"“”„''‘’`ʻʼ]', '', 'g'), '\s+', ' ', 'g'), ' .');
        SELECT id INTO target FROM books
         WHERE id <> fb.id
           AND (title_key = tkey OR EXISTS (
                SELECT 1 FROM unnest(aliases) a
                 WHERE btrim(regexp_replace(regexp_replace(lower(a), '[«»"“”„''‘’`ʻʼ]', '', 'g'), '\s+', ' ', 'g'), ' .') = tkey))
         ORDER BY (title_key = tkey) DESC, id LIMIT 1;
        IF target IS NULL THEN
            INSERT INTO books (title, title_key) VALUES (fb.inner_title, tkey) RETURNING id INTO target;
        END IF;
        -- soxta kitob qaysi toifa ro'yxatlarida bo'lsa, haqiqiysi ham o'sha ro'yxatlarda bo'lsin
        INSERT INTO book_list_items (list_code, book_id)
             SELECT list_code, target FROM book_list_items WHERE book_id = fb.id
        ON CONFLICT DO NOTHING;

        parts := ARRAY(SELECT btrim(x) FROM regexp_split_to_table(fb.ans, '\s*[/;]\s*') AS x WHERE btrim(x) <> '');
        UPDATE questions q
           SET type = 'excerpt_answer',
               payload = jsonb_build_object('answer', parts[1], 'alts', to_jsonb(coalesce(parts[2:], '{}'::text[])))
          FROM excerpts e
         WHERE q.excerpt_id = e.id AND e.book_id = fb.id AND q.type = 'excerpt_book'
           AND NOT EXISTS (SELECT 1 FROM excerpts d WHERE d.book_id = target AND md5(d.text) = md5(e.text));
        GET DIAGNOSTICS cnt = ROW_COUNT;
        n_q := n_q + cnt;
        UPDATE excerpts e SET book_id = target, updated_at = now()
         WHERE e.book_id = fb.id
           AND NOT EXISTS (SELECT 1 FROM excerpts d WHERE d.book_id = target AND md5(d.text) = md5(e.text));
        -- o'ynalgan raundlar statistikasi ham haqiqiy kitobga o'tadi
        UPDATE round_items SET correct = target WHERE correct = fb.id;
        UPDATE round_items SET chosen = target WHERE chosen = fb.id;
        IF NOT EXISTS (SELECT 1 FROM excerpts WHERE book_id = fb.id) THEN
            DELETE FROM books WHERE id = fb.id;
            n_books := n_books + 1;
        END IF;
        target := NULL;
    END LOOP;
    IF n_q > 0 OR n_books > 0 THEN
        RAISE NOTICE 'Javobli savolga aylantirildi: % ta parcha; o''chirilgan soxta kitoblar: %', n_q, n_books;
    END IF;
END $$;
