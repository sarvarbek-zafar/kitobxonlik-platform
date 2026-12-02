# Kitobxon — kitobxonlik tanlovi platformasi

Foydalanuvchiga kitobdan parcha ko'rsatiladi, u 4 ta variantdan qaysi kitobdan ekanini topadi.
Hozircha: mashq rejimi, vaqtli raund (10 savol, 30 s/savol), reyting.

**Stek:** Next.js (frontend) + FastAPI (Python serverless funksiya, `api/index.py`) + Neon Postgres. Hammasi bitta repoda, Vercel'ga GitHub orqali deploy qilinadi.

```
app/            Next.js sahifalari (bosh sahifa, /play, /leaderboard)
lib/api.ts      Frontend -> API chaqiruvlari
api/index.py    FastAPI: /api/py/* (raund yaratish, javob tekshirish, reyting)
db/schema.sql   Postgres sxemasi
scripts/        apply_schema.py (sxemani qo'llash), import_excel.py (datasetni import qilish)
```

## Ma'lumotlar modeli

- `books` — kitoblar (nomi normallashtirilib, dublikatlar birlashtiriladi)
- `excerpts` — parchalar (`text_raw` asl OCR matni, `text` tozalangani)
- `questions` — umumiy savollar jadvali (`type` + `payload JSONB`). Hozir `excerpt_book` turi; keyin test/viktorina turlari migratsiyasiz qo'shiladi
- `players`, `rounds`, `round_items` — o'yinchilar, raundlar va har bir javob (to'g'ri javob serverda qoladi, brauzerga yuborilmaydi)

## Vercel + Neon'ga joylash

1. **Vercel'ga import:** [vercel.com/new](https://vercel.com/new) → shu GitHub repo'ni tanlang → Framework: Next.js (avtomatik) → Deploy.
2. **Neon ulash:** Vercel loyihasi → **Storage** → **Create Database** → **Neon** → loyihaga ulang. Vercel `DATABASE_URL` (va boshqa `PG*`) o'zgaruvchilarini avtomatik qo'shadi.
3. **Qayta deploy:** Deployments → oxirgisi → **Redeploy** (yangi env o'zgaruvchilar kuchga kirishi uchun).
4. **Sxema va data** (kompyuteringizdan, bir marta):
   ```bash
   npm i -g vercel && vercel link && vercel env pull .env.local   # DATABASE_URL ni oladi
   export $(grep DATABASE_URL .env.local | xargs)
   pip install -r scripts/requirements.txt
   python scripts/apply_schema.py
   python scripts/import_excel.py data/dataset.xlsx --excerpt-col "Parcha" --title-col "Kitob"
   ```
   Ustun nomlarini Excel'dagi sarlavhalarga moslang (berilmasa 1-ustun parcha, 2-ustun kitob nomi). Qayta import xavfsiz.
5. Tekshirish: `https://<sayt>.vercel.app/api/py/health` → `{"ok":true,"books":...}`. API hujjati: `/api/py/docs`.

## Lokal ishga tushirish

```bash
npm install
pip install -r scripts/requirements.txt
cp .env.example .env.local     # DATABASE_URL ni yozing
export $(grep DATABASE_URL .env.local | xargs)
npm run dev                    # Next.js :3000 + FastAPI :8000
```

## Keyingi qadamlar

- Google orqali kirish (Auth.js) va `players.email` bilan bog'lash
- Admin panel: kitob/parchalarni tahrirlash, OCR xatolarini tuzatish
- Tanlov rejimi (belgilangan vaqtdagi umumiy raund), Telegram Mini App
