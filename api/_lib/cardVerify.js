import { HttpError } from './http.js'
import { normalizePhone } from './sms.js'
import { paylovConfigured } from './paylov.js'

/**
 * Karta- telefon mosligini bank yoki to'lov provayderi orqali tekshirish.
 *
 * Provayder shartnomasi:
 *   POST CARD_VERIFY_URL
 *   Authorization: Bearer CARD_VERIFY_KEY
 *   { "cardNumber": "8600123412341234", "phone": "998901234567", "holder": "F.I.Sh." }
 *
 * Javob (200):
 *   { "verified": true }                      -> karta egasi telefon bilan mos
 *   { "verified": false }                     -> mos emas
 *   { "phone": "998901234567" }               -> javobdagi raqam kiritilgan raqam bilan solishtiriladi
 *
 * Provayder sozlanmagan bo'lsa hech qanday karta "tasdiqlangan" deb qabul qilinmaydi:
 * foydalanuvchiga aniq xato qaytariladi. Bu xavfsizlik talabi.
 */

export function luhnValid(cardNumber = '') {
  const digits = String(cardNumber).replace(/\D/g, '')
  if (!/^\d{16}$/.test(digits)) return false
  let sum = 0
  let double = false
  for (let index = digits.length - 1; index >= 0; index -= 1) {
    let value = Number(digits[index])
    if (double) {
      value *= 2
      if (value > 9) value -= 9
    }
    sum += value
    double = !double
  }
  return sum % 10 === 0
}

export function cardNetwork(cardNumber = '') {
  const digits = String(cardNumber).replace(/\D/g, '')
  if (digits.startsWith('8600')) return 'UzCard'
  if (digits.startsWith('9860')) return 'Humo'
  if (digits.startsWith('4')) return 'Visa'
  if (/^5[1-5]/.test(digits)) return 'Mastercard'
  return 'unknown'
}

export function cardVerifyConfig(settings = {}) {
  return {
    url: String(settings.cardVerifyUrl || process.env.CARD_VERIFY_URL || '').trim(),
    key: String(settings.cardVerifyKey || process.env.CARD_VERIFY_KEY || '').trim(),
  }
}

/**
 * Karta ulash uchun faol provayder:
 *   - "paylov"  -> to'liq Paylov oqimi (createUserCard + confirmUserCard + checkPhoneMatch)
 *   - "generic" -> CARD_VERIFY_URL/CARD_VERIFY_KEY adapteri
 *   - ""        -> provayder yo'q, karta ulash bloklangan (fail-closed)
 */
export function cardVerifyProvider(settings = {}) {
  if (paylovConfigured(settings)) return 'paylov'
  const { url, key } = cardVerifyConfig(settings)
  if (url && key) return 'generic'
  return ''
}

export function cardVerifyConfigured(settings = {}) {
  return Boolean(cardVerifyProvider(settings))
}

export async function verifyCardPhone({ cardNumber, phone, holder, settings }) {
  const { url, key } = cardVerifyConfig(settings)
  if (!url || !key) {
    throw new HttpError(
      503,
      "Karta va telefon mosligini tekshirish xizmati sozlanmagan. Karta faqat bank tasdiqlagandan keyin ulanadi. Admin bilan bog'laning.",
      'CARD_VERIFY_NOT_CONFIGURED',
    )
  }

  let response
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        cardNumber,
        phone,
        holder,
      }),
      signal: AbortSignal.timeout(15_000),
    })
  } catch {
    throw new HttpError(
      502,
      "Karta tekshirish xizmatiga ulanib bo'lmadi. Birozdan keyin qayta urinib ko'ring.",
      'CARD_VERIFY_UNAVAILABLE',
    )
  }

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new HttpError(
      502,
      "Karta tekshirish xizmati xato qaytardi. Birozdan keyin qayta urinib ko'ring.",
      'CARD_VERIFY_FAILED',
    )
  }

  const returnedPhone = data.phone || data.cardPhone || data.registeredPhone
  if (returnedPhone && normalizePhone(returnedPhone) !== normalizePhone(phone)) {
    throw new HttpError(
      400,
      "Kiritilgan telefon raqami kartaga ulanmagan. Kartaga ro'yxatdan o'tgan raqamni kiriting.",
      'CARD_PHONE_MISMATCH',
    )
  }

  const verified =
    data.verified === true ||
    data.phoneMatches === true ||
    data.match === true ||
    (Boolean(returnedPhone) && normalizePhone(returnedPhone) === normalizePhone(phone))

  if (!verified) {
    throw new HttpError(
      400,
      "Karta raqami va telefon raqami mos emas. Bank kartangizga ulangan raqamni kiriting.",
      'CARD_PHONE_MISMATCH',
    )
  }

  return { verified: true, network: data.network || cardNetwork(cardNumber) }
}
