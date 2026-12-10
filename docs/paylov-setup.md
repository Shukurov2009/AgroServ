# Paylov karta ulashini yoqish

Bu hujjat Paylov Subscribe API orqali karta-telefon mosligini real tekshirish uchun
kerak bo'lgan tashqi sozlamalarni tushuntiradi.

## Nima kerak

1. **Paylov merchant hisobi** — aktivlashtirilgan bo'lishi shart.
2. **Paylov onboarding credentiallari**:
   - `consumer_key`
   - `consumer_secret`
   - `username`
   - `password`
3. **Statik IP manzilli server yoki proxy** — Paylov merchant API odatda faqat
   whitelist qilingan IP dan ulanishni qabul qiladi.

## Nega Vercel to'g'ridan-to'g'ri ulanmaydi

Vercel serverless funksiyalari dinamik IP manzillardan chiqadi. Paylov esa
merchant server IP sini whitelist qiladi. Bunday holatda `gw.paylov.uz:443` ga
TCP ulanish `UND_ERR_CONNECT_TIMEOUT` bilan yopiladi. Bu credential xatosi emas —
tarmoq darajasidagi blok.

Yechim: statik IP li VPS da HTTPS CONNECT proxy ko'tarish va Vercel ni shu proxy
orqali Paylovga ulash. Paylovga proxy serverning statik IP sini whitelist qildirish
kerak.

## 1. VPS va proxy (Ubuntu misolida)

Masalan, O'zbekistondagi yoki Paylov ruxsat bergan tarmoqdagi VPS oling. VPS ning
statik IP sini Paylov onboarding menejeriga yuboring va whitelist qildirishni
so'rang.

### Avtomatik o'rnatish

Loyihadagi `scripts/setup-paylov-proxy.sh` faylini VPS ga ko'chiring va ishga
tushiring:

```bash
sudo bash scripts/setup-paylov-proxy.sh
```

Skript Squid ni o'rnatadi, tasodifiy parol yaratadi, faqat `gw.paylov.uz:443`
ga CONNECT ruxsat beradi va oxirida `PAYLOV_PROXY_URL` ni chop etadi. Parolni
saqlab qo'ying.

### Qo'lda o'rnatish

```bash
sudo apt update
sudo apt install -y squid apache2-utils
sudo htpasswd -c /etc/squid/paylov_passwd agroserv
```

`/etc/squid/squid.conf` ga quyidagilarni qo'shing (mavjud `http_access` qatorlaridan
oldin):

```conf
auth_param basic program /usr/lib/squid/basic_ncsa_auth /etc/squid/paylov_passwd
auth_param basic realm Paylov
acl authenticated proxy_auth REQUIRED

acl SSL_ports port 443
acl paylov_host dstdomain gw.paylov.uz

http_access allow authenticated paylov_host SSL_ports
http_access deny all

http_port 3128
```

Tekshirish va qayta ishga tushirish:

```bash
sudo squid -k parse
sudo systemctl restart squid
sudo systemctl enable squid
```

Firewall da faqat 3128 portni oching. Proxy parolini kuchli qilib tanlang.
Proxy faqat `gw.paylov.uz:443` ga CONNECT qiladi, shuning uchun uni ochiq proxy
sifatida suiiste'mol qilib bo'lmaydi.

## 2. Vercel sozlamasi

Vercel → Project → Settings → Environment Variables:

```env
PAYLOV_PROXY_URL=http://agroserv:KUCHLI_PAROL@STATIK_IP:3128
```

Yoki Admin → Sozlamalar → Paylov blokidagi **Statik IP proxy** maydoniga kiriting.
Proxy URL maxfiy saqlanadi va public API javoblarida ko'rinmaydi.

## 3. Paylov credentiallari

Admin → Sozlamalar → Paylov:

- Paylov API manzili: `https://gw.paylov.uz`
- Consumer key / secret
- Username / password
- Statik IP proxy

Saqlang, so'ng **Paylov ulanishini tekshirish** tugmasini bosing. Muvaffaqiyatli
natija: `Paylov autentifikatsiya muvaffaqiyatli. Merchant hisobi faol.`

Agar `PAYLOV_NOT_ACTIVATED` chiqsa, Paylov administratori hisobni aktivlashtirishi
kerak. Agar `PAYLOV_IP_NOT_WHITELISTED` chiqsa, proxy IP sini Paylovga whitelist
qildiring.

## 4. Karta ulash oqimi

1. Foydalanuvchi Profil → Hamyon → Karta ulash bo'limida karta raqami, egasi,
   amal qilish muddati (MM/YY) va kartaga ulangan telefon raqamini kiritadi.
2. Server Paylov `createUserCard` ni chaqiradi. Uzcard/Humo protsessing markazi
   kartaga ulangan raqamga haqiqiy SMS kod yuboradi.
3. Foydalanuvchi bank SMS kodini kiritadi. Server `confirmUserCard` ni chaqiradi.
4. Server `checkPhoneMatch` bilan telefon raqami kartaga tegishli ekanini
   tasdiqlaydi. Mos kelmasa karta ulanmaydi.
5. Karta `users` jadvalida `card_provider = 'paylov'` va `card_provider_id` bilan
   saqlanadi.

Kod hech qachon AgroServ tomonidan ko'rsatilmaydi yoki saqlanmaydi. SMS ni bank
protsessing markazi yuboradi.

## 5. Go-live checklist

- [ ] O'zbekistonda yoki Paylov ruxsat bergan tarmoqda statik IP li VPS olindi.
- [ ] `sudo bash scripts/setup-paylov-proxy.sh` ishga tushirildi.
- [ ] Skript chiqargan IP Paylov onboarding menejeriga yuborildi va whitelist
      qilindi.
- [ ] Paylov merchant hisobi aktivlashtirildi.
- [ ] Admin → Sozlamalarda consumer key/secret, username/password va proxy URL
      kiritildi.
- [ ] **Paylov ulanishini tekshirish** natijasi:
      `Paylov autentifikatsiya muvaffaqiyatli. Merchant hisobi faol.`
- [ ] Kichik summa bilan real karta ulash sinovi o'tkazildi:
      `createUserCard` → bank SMS → `confirmUserCard` → `checkPhoneMatch`.
- [ ] Mos kelmaydigan telefon bilan sinovda karta ulanmasligi tasdiqlandi.
- [ ] Eskiz SMS pul yechish va karta uzish uchun sozlandi
      ([sms-setup.md](sms-setup.md)).
- [ ] Sinovdan keyin test karta va test ma'lumotlari tozalandi.

## Muhim eslatmalar

- Paylov hisobi aktivlashtirilmaguncha real karta ulash ishlamaydi.
- Proxy IP sini Paylov whitelist qilmaguncha ulanish TCP darajasida uziladi.
- Credentiallar va proxy URL faqat serverda saqlanadi.
- Karta ma'lumotlari loglarga yozilmaydi.
- Generic bank API adapteri `CARD_VERIFY_URL` / `CARD_VERIFY_KEY` orqali alohida
  ishlaydi; Paylov sozlangan bo'lsa Paylov ustuvor.
