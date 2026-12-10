# Generic karta-telefon tekshiruvi

Paylov ishlatilmasa, AgroServ bank yoki to'lov protsessing markazining o'z API
si orqali karta-telefon mosligini tekshirishi mumkin. Bu adapter **real
provayder** bilan ishlaydi; provayder sozlanmasa karta ulash bloklanadi.

## Qachon ishlatiladi

Provayder tanlash tartibi:

1. Paylov credentiallari to'liq bo'lsa — `paylov` ishlatiladi.
2. Aks holda `CARD_VERIFY_URL` va `CARD_VERIFY_KEY` bo'lsa — `generic`.
3. Ikkalasi ham bo'lmasa — `CARD_VERIFY_NOT_CONFIGURED`, fail-closed.

Paylov ustuvor. Generic adapterni ishlatish uchun Paylov credentiallarini
bo'shatish kerak.

## Shartnoma

```http
POST CARD_VERIFY_URL
Authorization: Bearer CARD_VERIFY_KEY
Content-Type: application/json

{
  "cardNumber": "8600123412341234",
  "phone": "998901234567",
  "holder": "F.I.Sh."
}
```

Muvaffaqiyatli javob (`200`):

```json
{ "verified": true }
```

Yoki karta egasining raqami qaytariladi:

```json
{ "phone": "998901234567" }
```

`phone`, `cardPhone` yoki `registeredPhone` qaytarilsa, AgroServ uni kiritilgan
raqam bilan solishtiradi. Mos kelmasa `CARD_PHONE_MISMATCH`.

Quyidagi javoblar ham qabul qilinadi:

- `{ "verified": true }`
- `{ "phoneMatches": true }`
- `{ "match": true }`
- `{ "phone": "998901234567" }` — raqamlar mos bo'lsa

Boshqa har qanday javob moslik yo'q deb hisoblanadi. `404`, `500` yoki tarmoq
xatosi `CARD_VERIFY_FAILED` / `CARD_VERIFY_UNAVAILABLE` ga aylanadi.

## Sozlash

Admin → **Sozlamalar** → **Karta tekshiruvi (generic)**:

- **API manzili** — `https://bank.example.uz/api/card/verify`
- **API kaliti** — Bearer token

Yoki server environmentida:

```env
CARD_VERIFY_URL=https://bank.example.uz/api/card/verify
CARD_VERIFY_KEY=maxfiy_kalit
```

Admin paneldagi qiymatlar environment qiymatlaridan ustun turadi. Kalit public
API'da ko'rsatilmaydi.

## Generic rejimda karta ulash oqimi

1. Foydalanuvchi karta raqami, egasi va telefon raqamini kiritadi.
2. AgroServ Luhn tekshiruvi va karta tarmog'ini aniqlaydi.
3. Eskiz yoki shaxsiy SMS API orqali foydalanuvchiga 6 xonali kod yuboriladi.
4. Foydalanuvchi kodni kiritadi.
5. AgroServ `CARD_VERIFY_URL` ga so'rov yuboradi.
6. Provayder moslikni tasdiqlasa, karta `generic` provayderi bilan saqlanadi.

Kod `otp_codes` jadvalida hash ko'rinishida saqlanadi va API javobida
ko'rsatilmaydi.

## Xato kodlari

| Kod | Ma'nosi |
| --- | --- |
| `CARD_VERIFY_NOT_CONFIGURED` | URL yoki kalit yo'q; karta ulash bloklangan |
| `CARD_VERIFY_UNAVAILABLE` | Provayderga ulanib bo'lmadi |
| `CARD_VERIFY_FAILED` | Provayder 2xx bo'lmagan javob qaytardi |
| `CARD_PHONE_MISMATCH` | Karta va telefon mos emas |
| `BAD_CARD` | Karta raqami Luhn tekshiruvidan o'tmadi |
| `BAD_PHONE` | Telefon raqami noto'g'ri |

## Xavfsizlik talablari

- Provayder faqat HTTPS bo'lishi kerak.
- API kaliti serverda saqlanadi, repoga yozilmaydi.
- Karta raqami va SMS kod loglarga yozilmaydi.
- Provayder javobi `verified: true` bo'lmasa yoki raqam mos kelmasa, karta
  hech qachon "tasdiqlangan" deb belgilanmaydi.
- Demo yoki fake javob qaytaradigan adapter ishlatilmaydi.
