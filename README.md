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
7. Parolni unutganlar uchun (email orqali tiklash yo'q): admin **Admin panel → Foydalanuvchilar → Parolni tiklash** (yoki `python scripts/reset_password.py <login yoki email>`) bilan vaqtinchalik parol oladi va foydalanuvchiga beradi; u kirgach Profilda o'z parolini qo'yadi.
8. Reytingda faqat "Ism F." ko'rinadi; telefon, email va login hech kimga ko'rsatilmaydi.

## Tanlov ro'yxatlari va toifalar

Nizomdagi 4 ta adabiyotlar ro'yxati (`book_lists`): **Yosh kitobxon** 10–14, 15–19, 20–30 yosh va **Yosh kitobxon oila**.
Bitta kitob bir nechta ro'yxatda bo'lishi mumkin (`book_list_items`). Katalog manbasi — `data/katalog.xlsx`
(165 yozuv, 152 noyob kitob); uni **Admin → Excel import → Katalog** orqali yuklaysiz/yangilaysiz.

- Foydalanuvchi toifani **bir marta** tanlaydi (ro'yxatdan o'tishda; eski akkauntlar — keyingi kirishda). Keyin faqat admin o'zgartiradi.
- Parchalar, test variantlari, yozma javob tekshiruvi va reyting faqat o'z toifasi ro'yxati bo'yicha.
- Kitobning **muqobil nomlari** (`books.aliases`) yozma javobda ham qabul qilinadi (masalan, «Temirchining tillolari» → «Bir asr hikoyati…»).
- `/kitoblar` — ro'yxatlar katalogi (muallif, janr, Mutolaa belgisi, parchalar soni).
- Profilda **«Eng ko'p xato qilgan asarlaringiz»** va **«Xatolar ustida ishlash»** raundi (70% savol zaif asarlardan; reytingga yozilmaydi).

## Rollar va admin panel

Ikki rol bor: **user** (ro'yxatdan o'tgan hamma) va **admin**. Rol `players.role` ustunida; ruxsat har bir
`/api/py/admin/*` so'rovida serverda tekshiriladi (oddiy foydalanuvchi API'ga to'g'ridan-to'g'ri murojaat qilsa ham 403 oladi).

**Birinchi adminni tayinlash** (bir marta, Neon SQL Editor'da; avval saytda ro'yxatdan o'ting):

```sql
UPDATE players SET role = 'admin' WHERE login = 'sizning_login';
```

Sahifani yangilang — menyuda **Admin** paydo bo'ladi (`/admin`). Keyingi adminlarni panelning o'zida tayinlaysiz.

| Bo'lim | Imkoniyatlar |
|---|---|
| Umumiy | Foydalanuvchilar, faollik, raundlar, to'g'ri javoblar foizi, kunlik grafik, eng qiyin parchalar |
| Kitoblar | Qo'shish, nom/muallifni tuzatish, o'yindan yashirish, ikki xil yozilgan kitobni birlashtirish, bo'sh kitobni o'chirish |
| Parchalar | Qidiruv va filtr, qo'shish, matnni tuzatish, boshqa kitobga ko'chirish, yashirish, o'yinda berilmaganini o'chirish |
| Excel import | `.xlsx` yuklash → oldindan ko'rish (yangi/mavjud kitoblar, o'xshash nom ogohlantirishi, o'tkaziladigan qatorlar) → saqlash |
| Foydalanuvchilar | Qidiruv, bloklash (darhol chiqariladi, kira olmaydi, reytingda ko'rinmaydi), admin huquqi berish/olish, parolni tiklash, qulfni ochish |
| Jurnal | Har bir admin amali: kim, qachon, nimani o'zgartirgan (avvalgi → yangi qiymat) |

Himoya qoidalari: o'yinda ishlatilgan kitob/parchani o'chirib bo'lmaydi (faqat yashirish — statistika saqlanadi);
admin o'zini bloklay yoki userga tushira olmaydi; o'yinda kamida 4 ta faol kitob qolishi shart.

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

- Admin panel: tanlovlarni boshqarish (sana, ishtirokchilar), natijalarni Excel'ga eksport
- Tanlov rejimi (belgilangan vaqtdagi umumiy raund), Telegram Mini App
