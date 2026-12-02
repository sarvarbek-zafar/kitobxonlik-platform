# Kitobxon — kitobxonlik tanlovi platformasi

Foydalanuvchiga kitobdan parcha ko'rsatiladi, u 4 ta variantdan qaysi kitobdan ekanini topadi.
Hozircha: ro'yxatdan o'tish (ism, familiya, telefon, email, login, parol) va login/parol bilan kirish, mashq rejimi, vaqtli raund (10 savol, 30 s/savol), reyting, shaxsiy profil va natijalar.

**Stek:** Next.js (frontend) + FastAPI (Python serverless funksiya, `api/index.py`) + Neon Postgres. Hammasi bitta repoda, Vercel'ga GitHub orqali deploy qilinadi.

```
app/            Next.js sahifalari: / (bosh sahifa), /kirish, /play, /leaderboard, /profil
components/     Header, AuthProvider (joriy foydalanuvchi), RequireAuth
lib/api.ts      Frontend -> API chaqiruvlari
api/index.py    FastAPI: /api/py/* (auth, raund yaratish, javob tekshirish, reyting)
db/             schema.sql (sxema), check.sql (tekshiruv)
docs/NEON.md    Neon bazasini qurish qo'llanmasi
scripts/        apply_schema.py (sxema), import_excel.py (dataset importi), reset_password.py (parolni tiklash)
```

## Ma'lumotlar modeli

- `books` — kitoblar (nomi normallashtirilib, dublikatlar birlashtiriladi)
- `excerpts` — parchalar (`text_raw` asl OCR matni, `text` tozalangani)
- `questions` — umumiy savollar jadvali (`type` + `payload JSONB`). Hozir `excerpt_book` turi; keyin test/viktorina turlari migratsiyasiz qo'shiladi
- `players` — ism, familiya, telefon (+998…), email, login (uchalasi ham yagona) va parol xeshi
- `sessions` — sessiyalar (cookie'dagi tokenning faqat xeshi saqlanadi)
- `rounds`, `round_items` — raundlar va har bir javob (to'g'ri javob serverda qoladi, brauzerga yuborilmaydi)

## Avtorizatsiya qanday ishlaydi

1. Ro'yxatdan o'tish: ism, familiya, telefon, email, login va parol (kamida 8 belgi, harf va raqam aralash).
2. Kirish: login **yoki** email + parol.
3. Parolning o'zi hech qayerda saqlanmaydi: bazada faqat `scrypt` xeshi (har parolga alohida tasodifiy tuz bilan) turadi.
4. 5 marta ketma-ket noto'g'ri parol kiritilsa, akkaunt 15 daqiqaga bloklanadi; blok tugagach yana 5 ta urinish beriladi.
5. Sessiya `kx_session` httpOnly cookie'da, 30 kun amal qiladi. O'yin va natijalar faqat tizimga kirganlar uchun.
6. Profil sahifasida parolni o'zgartirish mumkin; o'zgartirilganda boshqa qurilmalardagi sessiyalar yopiladi.
7. Parolni unutganlar uchun (email orqali tiklash yo'q): admin `python scripts/reset_password.py <login yoki email>` bilan vaqtinchalik parol oladi va foydalanuvchiga beradi; u kirgach Profilda o'z parolini qo'yadi.
8. Reytingda faqat "Ism F." ko'rinadi; telefon, email va login hech kimga ko'rsatilmaydi.

## Vercel + Neon'ga joylash

Batafsil bosqichma-bosqich qo'llanma: **[docs/NEON.md](docs/NEON.md)**. Qisqacha:

1. **Vercel'ga import:** [vercel.com/new](https://vercel.com/new) → shu GitHub repo'ni tanlang → Deploy.
2. **Neon ulash:** Vercel loyihasi → **Storage** → **Create Database** → **Neon**, region **Frankfurt (eu-central-1)** (funksiyalar ham `vercel.json` bo'yicha `fra1` da) → loyihaga ulang → **Redeploy**.
3. **Sxema:** Neon konsoli → **SQL Editor** → `db/schema.sql` → **Run**; keyin `db/check.sql` bilan tekshiring.
4. **Data:** `python scripts/import_excel.py data/dataset.xlsx --sql data/seed.sql` → `seed.sql` ni SQL Editor'da **Run** (yoki `DATABASE_URL` bilan to'g'ridan-to'g'ri import).
5. **Tekshirish:** `https://<sayt>.vercel.app/api/py/health` → `{"ok":true,"books":...}`. API hujjati: `/api/py/docs`.

## Lokal ishga tushirish

```bash
npm install
pip install -r scripts/requirements.txt
cp .env.example .env.local     # DATABASE_URL ni yozing
set -a; source .env.local; set +a
npm run dev                    # Next.js :3000 + FastAPI :8000
```

## Keyingi qadamlar

- Admin panel: kitob/parchalarni tahrirlash, OCR xatolarini tuzatish
- Tanlov rejimi (belgilangan vaqtdagi umumiy raund), Telegram Mini App
