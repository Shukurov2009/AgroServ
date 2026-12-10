# SMS (OTP) provayderini ulash

AgroServ pul yechish, kartani uzish va generic karta ulash oqimlarida tasdiqlash
kodini haqiqiy SMS orqali yuboradi. Kod hech qachon API javobida yoki UI'da
ko'rsatilmaydi.

## Eskiz.uz

1. [eskiz.uz](https://eskiz.uz) da merchant hisob oching.
2. Kabinetdan **email** va **parol** ni oling.
3. Jo'natuvchi nomini tanlang. Standart test jo'natuvchi — `4546`. Ishlab
   chiqarish uchun o'z nomingizni (masalan, `AgroServ`) Eskizda tasdiqlatishingiz
   kerak.
4. Eskiz kabinetida test SMS yuborib, hisob va jo'natuvchi ishlashini tekshiring.

### Admin panel orqali

Admin → **Sozlamalar** → **SMS provayderi (Eskiz.uz)**:

- **Eskiz email** — kabinet emaili
- **Eskiz paroli** — kabinet paroli
- **SMS jo'natuvchi nomi** — `4546` yoki tasdiqlangan nom

Saqlang. Parol maxfiy saqlanadi va qayta ko'rsatilmaydi; o'zgartirmaslik uchun
parol maydonini bo'sh qoldiring.

### Environment orqali

```env
ESKIZ_EMAIL=hisob@example.com
ESKIZ_PASSWORD=maxfiy_parol
ESKIZ_FROM=4546
```

Admin paneldagi qiymatlar environment qiymatlaridan ustun turadi.

## Shaxsiy SMS API adapteri

Eskiz o'rniga o'z SMS provayderingiz bo'lsa, faqat server environmentida:

```env
SMS_API_URL=https://sms.example.uz/send
SMS_API_KEY=secret
```

Adapter quyidagi shartnomada ishlaydi:

```http
POST SMS_API_URL
Authorization: Bearer SMS_API_KEY
Content-Type: application/json

{ "phone": "998901234567", "message": "AgroServ tasdiqlash kodi: 123456" }
```

`2xx` javob muvaffaqiyat hisoblanadi. Boshqa javob `SMS_SEND_FAILED` xatosiga
aylanadi. SMS API kaliti public API'da ko'rsatilmaydi.

## Kod qanday saqlanadi

- 6 xonali kod `otp_codes` jadvalida faqat SHA-256 hash ko'rinishida saqlanadi.
- Kod amal qilish muddati cheklangan va urinishlar soni cheklangan.
- Kod API javobida, loglarda yoki admin panelda ko'rsatilmaydi.
- SMS provayderi sozlanmagan bo'lsa `POST /api/otp/send` `503 SMS_NOT_CONFIGURED`
  qaytaradi; hech qanday kod yaratilmaydi va ko'rsatilmaydi.

## Qaysi oqimlarda ishlatiladi

| Oqim | Kod kim yuboradi |
| --- | --- |
| Pul yechish (`withdrawal`) | AgroServ → Eskiz yoki shaxsiy SMS API |
| Kartani uzish (`card_unlink`) | AgroServ → Eskiz yoki shaxsiy SMS API |
| Generic karta ulash (`card_link`) | AgroServ → Eskiz yoki shaxsiy SMS API |
| Paylov karta ulash | Uzcard/Humo bank protsessing markazi (Eskiz ishlatilmaydi) |

Paylov sozlangan bo'lsa, karta ulashda bank SMS kodi ishlatiladi. Eskiz esa pul
yechish va kartani uzish uchun baribir kerak.
