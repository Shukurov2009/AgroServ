# AgroServ — agro xizmatlar platformasi

O'zbekiston fermerlari uchun mahsulot bozori, texnika xizmatlari, ish o'rinlari, video darslar va AI maslahatchini birlashtirgan platforma.

Loyiha demo emas: foydalanuvchilar, mahsulotlar, buyurtmalar, to'lovlar va statistika Neon Postgres bazasida saqlanadi.

## Texnologiyalar

- React 19 + Vite 8
- Tailwind CSS v4
- React Router 7
- Vercel Serverless Functions (`api/index.js`)
- Neon Postgres + `pg`
- `bcryptjs` parol hash’i, `jose` JWT sessiya cookie’si
- `google-auth-library` orqali Google ID token tekshiruvi

## Muhit o'zgaruvchilari

`.env.local` (lokal) yoki Vercel Environment Variables:

| Kalit | Majburiy | Izoh |
| --- | --- | --- |
| `DATABASE_URL` | Ha | Neon Postgres connection string |
| `AUTH_SECRET` | Ha | Kamida 32 belgili tasodifiy sir |
| `APP_URL` | Ha | Sayt manzili, masalan `https://agroserv-lake.vercel.app` |
| `GOOGLE_CLIENT_ID` | Yo'q | Google OAuth server client ID |
| `VITE_GOOGLE_CLIENT_ID` | Yo'q | Google OAuth client ID (frontend) |
| `PAYME_MERCHANT_ID`, `PAYME_KEY` | Yo'q | Payme merchant sozlamalari |
| `CLICK_SERVICE_ID`, `CLICK_MERCHANT_ID`, `CLICK_SECRET_KEY` | Yo'q | Click merchant sozlamalari |
| `GMAIL_WEBHOOK_URL` | Yo'q | Apps Script Gmail webhook URL (parol tiklash emaili) |
| `GMAIL_WEBHOOK_SECRET` | Yo'q | Gmail webhook uchun maxfiy kalit |
| `ESKIZ_EMAIL`, `ESKIZ_PASSWORD`, `ESKIZ_FROM` | OTP uchun | Haqiqiy SMS yuborish. Admin panelda ham kiritish mumkin |
| `SMS_API_URL`, `SMS_API_KEY` | Yo'q | Eskiz o'rniga shaxsiy SMS API adapteri |
| `CARD_VERIFY_URL`, `CARD_VERIFY_KEY` | Yo'q | Generic bank/provayder API adapteri (Paylov ishlatilmasa) |
| `PAYLOV_BASE_URL` | Yo'q | Paylov API bazasi, sukut bo'yicha `https://gw.paylov.uz` |
| `PAYLOV_CONSUMER_KEY`, `PAYLOV_CONSUMER_SECRET`, `PAYLOV_USERNAME`, `PAYLOV_PASSWORD` | Karta ulash uchun | Paylov merchant credentiallari. Admin panelda ham kiritish mumkin |
| `PAYLOV_PROXY_URL` | Tavsiya etiladi | Statik IP li HTTPS CONNECT proxy, masalan `http://user:parol@1.2.3.4:3128`. Paylov whitelist qilgan IP shu proxy IP si bo'lishi kerak |

Google yoki Payme/Click sozlanmagan bo'lsa, tegishli tugma foydalanuvchiga ko'rsatilmaydi; qolgan oqimlar ishlayveradi. `GMAIL_WEBHOOK_URL` va `GMAIL_WEBHOOK_SECRET` bo'lsa, parol tiklash havolasi emailga avtomatik yuboriladi; aks holda so'rov admin panelga tushadi.

SMS provayderi sozlanmasa OTP so'rovi 503 qaytaradi va hech qanday kod API yoki UI'da ko'rsatilmaydi. Karta ulash Paylov yoki generic bank API orqali amalga oshiriladi; ikkalasi ham sozlanmasa karta ulash 503 bilan bloklanadi — soxta tasdiqlash yo'q.

Paylov oqimi: `createUserCard` → Uzcard/Humo bank SMS kodi → `confirmUserCard` → `checkPhoneMatch`. Kodni Paylov emas, bank protsessing markazi yuboradi; AgroServ kodni ko'rmaydi va saqlamaydi. Paylov merchant hisobi aktivlashtirilgan bo'lishi shart.

Paylov merchant API odatda serverning statik IP manzilini whitelist qiladi. Vercel funksiyalari dinamik IP dan chiqadi va `gw.paylov.uz` bunday ulanishni TCP darajasida bloklashi mumkin. Shu sababli statik IP li VPS/proxy kerak: Paylov onboardingida proxy IP sini whitelist qildiring va `PAYLOV_PROXY_URL` (yoki Admin → Sozlamalar) ni kiriting. Proxy HTTPS CONNECT ni qo'llashi shart. Admin panelda "Paylov ulanishini tekshirish" tugmasi saqlanmagan credentiallar bilan ham diagnostika qiladi.

Batafsil yo'riqnomalar:

- [Paylov karta ulashini yoqish](docs/paylov-setup.md)
- [SMS (OTP) provayderini ulash](docs/sms-setup.md)
- [Generic karta-telefon tekshiruvi](docs/card-verify-generic.md)

## Ishga tushirish

```bash
npm install
vercel env pull .env.local   # yoki .env.local ni qo'lda to'ldiring
npm run db:init
npm run dev
```

`db:init` sxemani yaratadi, sozlamalar va promo kodlarni seed qiladi hamda admin hisobini ochadi:

- `ADMIN_EMAIL` — sukut bo'yicha `admin@agroserv.uz`
- `ADMIN_PASSWORD` — berilmasa tasodifiy parol generatsiya qilinadi va konsolga chiqadi
- Mavjud admin parolini almashtirish: `RESET_ADMIN=true` bilan qayta ishga tushiring

Boshqa demo hisoblar yaratilmaydi.

## API testlari

```bash
$env:TEST_ADMIN_PASSWORD='<admin paroli>'
node --env-file=.env.local scripts/test-api.mjs
```

Testlar vaqtinchalik foydalanuvchilar yaratadi va oxirida ularni bazadan tozalaydi. 45 ta test auth, rollar, mahsulot/xizmat, savat, hamyon, manual to'lov, 5% komissiya, bepul rejim, promo kod va parol tiklash oqimlarini qamrab oladi.

## Asosiy imkoniyatlar

- **Auth:** email/parol, 30 kunlik HttpOnly session cookie, Google OAuth, rol tanlash, email havolasi yoki admin vositachiligida parol tiklash.
- **Bozor:** qidiruv, kategoriya, filtr, mahsulot sahifasi, savat, sevimlilar, sharhlar.
- **Xizmatlar:** usta va agronomlar, buyurtma, sharh, xizmat holati.
- **Ish o'rinlari:** e'lon joylash, ariza yuborish va arizalarni ko'rish.
- **Videolar:** YouTube havolalari va o'z video e'lonlari.
- **AI maslahatchi:** kuniga 50 ta bepul savol (fair-use), serverda hisoblanadi.
- **Rollar:** fermer, sotuvchi, usta, agronom va admin uchun alohida kabinet.
- **Monetizatsiya:** obunasiz platforma — 5% savdo komissiyasi, cheksiz e'lon. Faqat top mahsulot ixtiyoriy pullik xizmat.
- **Admin panel:** real foydalanuvchilar, mahsulotlar, buyurtmalar, to'lovlar, xabarlar, kartalar, parol so'rovlari va sozlamalar.

## To'lov oqimlari

- **Hamyon:** balansdan darhol yechiladi, sotuvchilarga darhol o'tkaziladi.
- **Manual bank o'tkazmasi:** buyurtma `pending` holatida turadi; admin chekni tasdiqlagach faollashadi.
- **Naqd:** buyurtma yakunlanganda summaning 95% sotuvchiga o'tadi — 5% komissiya.
- **Pul yechish:** SMS va bank tekshiruvidan o'tgan kartaga to'liq summa o'tkaziladi, komissiya 0%.
- **Payme/Click:** merchant credential’lari bo'lsa redirect va webhook orqali ishlaydi.

## Deploy

```bash
npm run build
vercel --prod
```

`vercel.json` barcha `/api/*` yo'llarini `api/index.js` funksiyasiga, qolgan yo'llarni SPA `index.html` ga yo'naltiradi. Deep link’lar (masalan `/mahsulot/...`) to'g'ridan-to'g'ri ochiladi.
