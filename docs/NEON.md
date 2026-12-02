# Neon bazasini qurish — to'liq qo'llanma

Bu qo'llanma Kitobxon platformasi uchun Neon (serverless Postgres) bazasini noldan tayyorlashni
bosqichma-bosqich tushuntiradi. Hammasi brauzerda bajariladi; Python faqat Excel'dan SQL fayl
yaratish uchun kerak (uni boshqa kompyuterda ham qilish mumkin).

| Fayl | Nima qiladi |
|---|---|
| `db/schema.sql` | Barcha jadvallar, indekslar, cheklovlar. Qayta ishga tushirish xavfsiz. |
| `db/check.sql` | Faqat o'qiydigan tekshiruv: jadvallar, hajm, o'yinga tayyorlik. |
| `scripts/import_excel.py` | Excel → baza (to'g'ridan-to'g'ri) yoki Excel → `seed.sql` (`--sql`). |
| `scripts/apply_schema.py` | `schema.sql` ni terminaldan qo'llash va tekshirish. |
| `scripts/reset_password.py` | Foydalanuvchiga vaqtinchalik parol berish. |
| `vercel.json` | Funksiyalar regioni: `fra1` (Frankfurt). |

---

## 1. Bazani yaratish (Vercel orqali)

1. Vercel'da loyiha import qilingan bo'lsin ([vercel.com/new](https://vercel.com/new) → repo → Deploy).
2. Loyiha → **Storage** → **Create Database** → **Neon** → **Continue**.
3. **Region: AWS Europe Central 1 (Frankfurt)** — `eu-central-1` ni tanlang.
   > Nega? `vercel.json` da API funksiyalari ham Frankfurt'da (`fra1`) ishlaydi. Funksiya va baza bitta
   > shaharda bo'lsa, har so'rov millisekundlarda bajariladi; Toshkentga ham AQShdan ko'ra yaqin.
   > Boshqa region tanlasangiz, `vercel.json` dagi `fra1` ni o'sha regionga mos kodga almashtiring.
4. Plan: **Free** yetarli (boshlanishiga). Nomi: `kitobxon`.
5. **Connect** oynasida loyihani tanlang, muhitlar: Production, Preview, Development — hammasi belgilangan.
6. Vercel avtomatik qo'shadi: `DATABASE_URL` (pooled — ilova shuni ishlatadi), `DATABASE_URL_UNPOOLED`
   (to'g'ridan-to'g'ri) va `PG*` o'zgaruvchilar. Boshqa hech qanday kalit kerak emas.
7. **Deployments** → oxirgi deploy → **⋯** → **Redeploy** (o'zgaruvchilar kuchga kirishi uchun).

## 2. Sxemani qo'llash

1. Vercel → **Storage** → `kitobxon` → **Open in Neon** (Neon konsoli ochiladi).
2. Chap menyu → **SQL Editor**. Yuqorida branch `main` va database `neondb` tanlanganini tekshiring.
3. GitHub'da `db/schema.sql` ni oching → **Raw** → hammasini nusxalang → SQL Editor'ga qo'ying → **Run**.
4. Xatosiz tugashi kerak. Keyin `db/check.sql` ni xuddi shunday ishga tushiring:
   - 1-natija: 7 ta jadval, hammasida `mavjud = true`;
   - 2-natija: `login_codes_qolgan = false`.

> Sxemani istalgancha qayta ishga tushirsa bo'ladi — mavjud ma'lumotlar o'chmaydi.
> Kelajakda `schema.sql` yangilansa, shu faylni qayta "Run" qilish kifoya.

## 3. Kitob va parchalarni yuklash

### A variant — SQL fayl orqali (terminal bilan bazaga ulanmasdan)

```bash
pip install -r scripts/requirements.txt
python scripts/import_excel.py data/dataset.xlsx --excerpt-col "Parcha" --title-col "Kitob" --sql data/seed.sql
```

`data/seed.sql` ni SQL Editor'ga qo'yib **Run** bosing. Oxirida kitoblar/parchalar soni chiqadi.
Fayl juda katta bo'lsa (SQL Editor sekinlashsa), B variantdan foydalaning yoki
`psql "$DATABASE_URL_UNPOOLED" -f data/seed.sql`.

### B variant — to'g'ridan-to'g'ri bazaga

```bash
npm i -g vercel && vercel link && vercel env pull .env.local
set -a; source .env.local; set +a
pip install -r scripts/requirements.txt
python scripts/import_excel.py data/dataset.xlsx --excerpt-col "Parcha" --title-col "Kitob"
```

Ikkala variant ham qayta ishga tushirilsa dublikat yaratmaydi. Ustun nomlarini Excel sarlavhalariga
moslang (berilmasa: 1-ustun parcha, 2-ustun kitob nomi). 40 belgidan qisqa parchalar o'tkazib yuboriladi
(`--min-length` bilan o'zgartiriladi).

## 3b. Kitoblar katalogini yuklash

Admin bo'lgach: **Admin panel → Excel import → Katalog** → `data/katalog.xlsx` → natijani ko'rib **Saqlash**.
Bu 4 ta tanlov ro'yxatini (152 kitob) yaratadi va bazadagi kitoblarni rasmiy nomlarga moslaydi
(eski nomlar muqobil nom bo'lib qoladi). Katalog yuklanmaguncha o'yinchilar parcha ololmaydi.

## 3a. O'zingizni admin qilish

Saytda ro'yxatdan o'ting, keyin SQL Editor'da (loginni o'zingiznikiga almashtiring):

```sql
UPDATE players SET role = 'admin' WHERE login = 'sizning_login' RETURNING first_name, login, role;
```

Natijada bitta qator chiqishi kerak. Saytni yangilang — menyuda **Admin** paydo bo'ladi. Shundan keyin kitob,
parcha, import va foydalanuvchilarni admin paneldan boshqarasiz; quyidagi 5-bo'limdagi SQL'lar zaxira yo'l sifatida qoladi.

## 4. Tekshirish

1. `db/check.sql` → 4-natija: `kitoblar_yetarli = true`, `savollar_bor = true`.
2. Brauzerda: `https://<sayt>.vercel.app/api/py/health` → `{"ok":true,"books":…,"excerpts":…}`.
3. Saytda ro'yxatdan o'ting va bitta raund o'ynang.

## 5. Kundalik boshqaruv (SQL Editor'da — admin panel ishlamay qolsa)

```sql
-- Savolni o'yindan olib tashlash (o'chirmasdan — eski raundlar buzilmaydi)
UPDATE questions SET is_active = false WHERE excerpt_id = 123;

-- Kitob nomini tuzatish
UPDATE books SET title = 'O''tkan kunlar' WHERE id = 5;

-- Bloklangan akkauntni ochish
UPDATE players SET failed_logins = 0, locked_until = NULL WHERE login = 'aziz_k';

-- Eskirgan sessiyalarni tozalash (vaqti-vaqti bilan)
SELECT cleanup_expired_sessions();

-- Ro'yxatdan o'tganlar
SELECT first_name, last_name, login, phone, created_at FROM players ORDER BY created_at DESC;
```

Parolni tiklash SQL bilan emas, `python scripts/reset_password.py <login yoki email>` bilan
(parol xeshini skript to'g'ri hisoblaydi).

## 6. Zaxira nusxa

Neon o'zi tarix saqlaydi (Free planda qisqa muddat). Tanlovdan oldin qo'lda nusxa olish:
Neon konsoli → **Branches** → **Create branch** (masalan, `tanlov-oldidan`) — bu bir zumda bazaning
to'liq nusxasini yaratadi va asosiy bazaga ta'sir qilmaydi.

## Muammolar

| Belgi | Sabab va yechim |
|---|---|
| `/api/py/health` → `DATABASE_URL o'rnatilmagan` | Neon ulangandan keyin **Redeploy** qilinmagan. |
| `relation "books" does not exist` | `db/schema.sql` boshqa database/branch'da ishga tushirilgan. SQL Editor tepasida `main` / `neondb` ni tanlang. |
| O'yin: "Bazada kamida 4 ta kitob bo'lishi kerak" | Import qilinmagan — 3-bo'lim. |
| Birinchi so'rov 1–2 soniya | Neon Free bo'sh turganda "uxlaydi" (scale-to-zero); keyingi so'rovlar tez. |
