-- =====================================================================
-- Kitobxon: bazani tekshirish (Neon SQL Editor'da "Run")
-- Faqat o'qiydi, hech narsani o'zgartirmaydi.
-- =====================================================================

-- 1. Kerakli jadvallar bormi? (10 qatorning hammasida mavjud = true bo'lishi kerak)
SELECT t AS jadval, to_regclass('public.' || t) IS NOT NULL AS mavjud
FROM unnest(ARRAY['books','excerpts','questions','players','sessions','rounds','round_items','audit_log','book_lists','book_list_items']) AS t;

-- 2. Eski tizimdan qolgan narsa yo'qmi? (login_codes = false bo'lishi kerak)
SELECT to_regclass('public.login_codes') IS NOT NULL AS login_codes_qolgan;

-- 3. Ma'lumotlar hajmi
SELECT (SELECT count(*) FROM books)                             AS kitoblar,
       (SELECT count(*) FROM excerpts)                          AS parchalar,
       (SELECT count(*) FROM questions WHERE is_active)         AS faol_savollar,
       (SELECT count(*) FROM players)                           AS oyinchilar,
       (SELECT count(*) FROM rounds WHERE finished_at IS NOT NULL) AS tugagan_raundlar,
       (SELECT count(*) FROM sessions WHERE expires_at > now()) AS faol_sessiyalar;

-- 4. O'yin ishlashi uchun: kamida 4 ta kitob va kamida 1 ta faol savol kerak
SELECT (SELECT count(*) FROM books) >= 4                         AS kitoblar_yetarli,
       EXISTS (SELECT 1 FROM questions WHERE is_active)          AS savollar_bor;

-- 5. Har kitobda nechta parcha (eng ko'pidan)
SELECT b.title AS kitob, count(e.id) AS parchalar
FROM books b LEFT JOIN excerpts e ON e.book_id = b.id
GROUP BY b.id ORDER BY parchalar DESC, b.title LIMIT 50;

-- 6. Indekslar
SELECT tablename AS jadval, indexname AS indeks
FROM pg_indexes WHERE schemaname = 'public' ORDER BY tablename, indexname;

-- 7. Adminlar (kamida bitta bo'lishi kerak)
SELECT first_name, last_name, login, role, blocked_at FROM players WHERE role = 'admin';

-- 8. Tanlov ro'yxatlari: har ro'yxatda nechta kitob va nechtasida parcha bor
SELECT l.code, l.contest, l.title, count(i.book_id) AS kitoblar,
       count(DISTINCT e.book_id) AS parchasi_bor
FROM book_lists l
LEFT JOIN book_list_items i ON i.list_code = l.code
LEFT JOIN excerpts e ON e.book_id = i.book_id
GROUP BY l.code ORDER BY l.sort;
