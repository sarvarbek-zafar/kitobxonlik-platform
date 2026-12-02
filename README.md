# Kitobxon — kitobxonlik tanlovi platformasi

Foydalanuvchiga kitobdan parcha ko'rsatiladi, u 4 ta variantdan qaysi kitobdan ekanini topadi.
Hozircha: ro'yxatdan o'tish (ism, familiya, telefon, email) va emailga 6 xonali kod bilan kirish, mashq rejimi, vaqtli raund (10 savol, 30 s/savol), reyting, shaxsiy profil va natijalar.

**Stek:** Next.js (frontend) + FastAPI (Python serverless funksiya, `api/index.py`) + Neon Postgres. Hammasi bitta repoda, Vercel'ga GitHub orqali deploy qilinadi.

```
app/            Next.js sahifalari: / (bosh sahifa), /kirish, /play, /leaderboard, /profil
components/     Header, AuthProvider (joriy foydalanuvchi), RequireAuth
lib/api.ts      Frontend -> API chaqiruvlari
api/index.py    FastAPI: /api/py/* (auth, raund yaratish, javob tekshirish, reyting)
db/schema.sql   Postgres sxemasi
scripts/        apply_schema.py (sxemani qo'llash), import_excel.py (datasetni import qilish)
```

## Ma'lumotlar modeli

- `books` — kitoblar (nomi normallashtirilib, dublikatlar birlashtiriladi)
- `excerpts` — parchalar (`text_raw` asl OCR matni, `text` tozalangani)
- `questions` — umumiy savollar jadvali (`type` + `payload JSONB`). Hozir `excerpt_book` turi; keyin test/viktorina turlari migratsiyasiz qo'shiladi
- `players` — ism, familiya, telefon (+998…, yagona), email (yagona), email tasdiqlangan vaqt
- `login_codes`, `sessions` — bir martalik kodlar va sessiyalar (faqat xeshlari saqlanadi; kod 10 daqiqa, 5 urinish)
- `rounds`, `round_items` — raundlar va har bir javob (to'g'ri javob serverda qoladi, brauzerga yuborilmaydi)

## Avtorizatsiya qanday ishlaydi

1. Ro'yxatdan o'tish: ism, familiya, telefon, email → emailga 6 xonali kod boradi → kod kiritilgach akkaunt tasdiqlanadi.
2. Keyingi safar "Kirish": faqat email → kod → kirish.
3. Sessiya `kx_session` httpOnly cookie'da, 30 kun amal qiladi. O'yin va natijalar faqat tizimga kirganlar uchun.
4. Reytingda faqat "Ism F." ko'rinadi; telefon va email hech kimga ko'rsatilmaydi.

## Vercel + Neon'ga joylash

1. **Vercel'ga import:** [vercel.com/new](https://vercel.com/new) → shu GitHub repo'ni tanlang → Framework: Next.js (avtomatik) → Deploy.
2. **Neon ulash:** Vercel loyihasi → **Storage** → **Create Database** → **Neon** → loyihaga ulang. Vercel `DATABASE_URL` (va boshqa `PG*`) o'zgaruvchilarini avtomatik qo'shadi.
3. **Email va maxfiy kalit:** [resend.com](https://resend.com) da bepul ro'yxatdan o'ting → API Keys → kalit yarating. Vercel → Settings → Environment Variables:
   - `RESEND_API_KEY` = Resend kaliti
   - `AUTH_SECRET` = tasodifiy uzun satr (`openssl rand -base64 32`)
   - `EMAIL_FROM` = `Kitobxon <noreply@sizning-domen.uz>` (Resend'da domen tasdiqlangach). Domen tasdiqlanmaguncha `onboarding@resend.dev` faqat Resend akkauntingiz emailiga xat yubora oladi.
   - `AUTH_DEV_MODE` ni Vercel'ga **qo'ymang**.
4. **Qayta deploy:** Deployments → oxirgisi → **Redeploy** (yangi env o'zgaruvchilar kuchga kirishi uchun).
5. **Sxema va data** (kompyuteringizdan, bir marta):
   ```bash
   npm i -g vercel && vercel link && vercel env pull .env.local   # DATABASE_URL ni oladi
   export $(grep DATABASE_URL .env.local | xargs)
   pip install -r scripts/requirements.txt
   python scripts/apply_schema.py
   python scripts/import_excel.py data/dataset.xlsx --excerpt-col "Parcha" --title-col "Kitob"
   ```
   Ustun nomlarini Excel'dagi sarlavhalarga moslang (berilmasa 1-ustun parcha, 2-ustun kitob nomi). Qayta import xavfsiz.
6. Tekshirish: `https://<sayt>.vercel.app/api/py/health` → `{"ok":true,"books":...}`. API hujjati: `/api/py/docs`.

## Lokal ishga tushirish

```bash
npm install
pip install -r scripts/requirements.txt
cp .env.example .env.local     # DATABASE_URL ni yozing; AUTH_DEV_MODE=1 da kod ekranda ko'rinadi
set -a; source .env.local; set +a
npm run dev                    # Next.js :3000 + FastAPI :8000
```

## Keyingi qadamlar

- Admin panel: kitob/parchalarni tahrirlash, OCR xatolarini tuzatish
- Tanlov rejimi (belgilangan vaqtdagi umumiy raund), Telegram Mini App
