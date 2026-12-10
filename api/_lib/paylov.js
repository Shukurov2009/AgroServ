import { ProxyAgent } from 'undici'
import { HttpError } from './http.js'

/**
 * Paylov Merchant API klienti.
 *
 * Rasmiy hujjat: https://developer.paylov.uz/subscribe/authorization
 * API bazasi: https://gw.paylov.uz
 *
 * Karta ulash oqimi:
 *   1. createUserCard   -> Uzcard/Humo protsessing markazi kartaga ulangan
 *                          telefon raqamiga haqiqiy SMS kod yuboradi (cid qaytadi).
 *   2. confirmUserCard  -> SMS kod bilan karta faollashtiriladi (cardId qaytadi).
 *   3. checkPhoneMatch  -> kiritilgan telefon raqami kartaga tegishli ekani
 *                          provayder tomonidan tasdiqlanadi.
 *
 * Credentiallar faqat serverda (settings yoki env) saqlanadi. Ular hech qachon
 * klientga qaytarilmaydi. Credential yo'q bo'lsa karta ulanmaydi (fail-closed).
 */

const DEFAULT_BASE_URL = 'https://gw.paylov.uz'
const globalForPaylov = globalThis

function baseUrl(value) {
  const raw = String(value || process.env.PAYLOV_BASE_URL || DEFAULT_BASE_URL).trim()
  return raw.replace(/\/+$/, '')
}

/** Paylov telefon raqamni +998XXXXXXXXX ko'rinishida kutadi. */
function e164(value) {
  const digits = String(value || '').replace(/\D/g, '')
  return digits ? `+${digits}` : ''
}

export function paylovConfig(settings = {}) {
  return {
    baseUrl: baseUrl(settings.paylovBaseUrl),
    consumerKey: String(settings.paylovConsumerKey || process.env.PAYLOV_CONSUMER_KEY || '').trim(),
    consumerSecret: String(
      settings.paylovConsumerSecret || process.env.PAYLOV_CONSUMER_SECRET || '',
    ).trim(),
    username: String(settings.paylovUsername || process.env.PAYLOV_USERNAME || '').trim(),
    password: String(settings.paylovPassword || process.env.PAYLOV_PASSWORD || '').trim(),
    proxyUrl: String(settings.paylovProxyUrl || process.env.PAYLOV_PROXY_URL || '').trim(),
  }
}

export function paylovConfigured(settings = {}) {
  const config = paylovConfig(settings)
  return Boolean(config.consumerKey && config.consumerSecret && config.username && config.password)
}

/**
 * Paylov odatda merchant serverining statik IP manzilini whitelist qiladi.
 * Vercel kabi dinamik IP platformalarda PAYLOV_PROXY_URL orqali statik IP li
 * HTTPS CONNECT proxy ishlatiladi. Proxy yo'q bo'lsa to'g'ridan-to'g'ri
 * ulanadi.
 */
function proxyDispatcher(proxyUrl) {
  if (!proxyUrl) return undefined
  if (!globalForPaylov.__agroservPaylovProxies) {
    globalForPaylov.__agroservPaylovProxies = new Map()
  }
  const cache = globalForPaylov.__agroservPaylovProxies
  if (!cache.has(proxyUrl)) {
    try {
      cache.set(proxyUrl, new ProxyAgent({ uri: proxyUrl }))
    } catch (error) {
      const httpError = new HttpError(
        503,
        "Paylov proxy manzili noto'g'ri. PAYLOV_PROXY_URL ni tekshiring.",
        'PAYLOV_PROXY_INVALID',
      )
      httpError.detail = String(error?.message || '').slice(0, 200)
      throw httpError
    }
  }
  return cache.get(proxyUrl)
}

function tokenCache() {
  if (!globalForPaylov.__agroservPaylovTokens) {
    globalForPaylov.__agroservPaylovTokens = new Map()
  }
  return globalForPaylov.__agroservPaylovTokens
}

function cacheKey(config) {
  return `${config.baseUrl}|${config.consumerKey}|${config.username}`
}

function providerError(status, data) {
  const error = data?.error
  const code = typeof error === 'string' ? error : error?.code || ''
  const message =
    (typeof error === 'object' && (error?.message || error?.error_description)) ||
    data?.error_description ||
    data?.message ||
    ''
  const details = error?.data ? JSON.stringify(error.data) : ''

  if (/not activated/i.test(message)) {
    return new HttpError(
      503,
      "Paylov hisobi hali faollashtirilmagan. Paylov administratori hisobni aktivlashtirishi kerak. Karta ulash vaqtincha ishlamaydi.",
      'PAYLOV_NOT_ACTIVATED',
    )
  }
  if (/whitelist/i.test(message)) {
    return new HttpError(
      503,
      "Paylov bu server IP manzilini whitelist qilmagan. Paylov onboardingida statik IP ni ko'rsating yoki PAYLOV_PROXY_URL sozlang.",
      'PAYLOV_IP_NOT_WHITELISTED',
    )
  }
  if (code === 'permission_denied') {
    return new HttpError(
      503,
      "Paylov hisobida Subscribe API ruxsati yo'q. Paylov bilan bog'lanib, karta ulash xizmatini yoqing.",
      'PAYLOV_FORBIDDEN',
    )
  }
  if (status === 401 || code === 'invalid_grant' || code === 'invalid_client') {
    return new HttpError(
      503,
      "Paylov credentiallari noto'g'ri yoki hisob faol emas. Admin → Sozlamalar bo'limida tekshiring.",
      'PAYLOV_AUTH_FAILED',
    )
  }
  if (code === 'validation_error' || status === 400 || status === 422) {
    return new HttpError(
      400,
      `Karta ma'lumotlari provayder tomonidan qabul qilinmadi${details ? `: ${details.slice(0, 160)}` : ''}. Karta raqami, muddati va telefon raqamini tekshiring.`,
      'PAYLOV_VALIDATION',
    )
  }
  return new HttpError(
    502,
    "Paylov xizmati xato qaytardi. Birozdan keyin qayta urinib ko'ring.",
    'PAYLOV_ERROR',
  )
}

async function requestToken(config, { refreshToken = '', force = false } = {}) {
  const cache = tokenCache()
  const key = cacheKey(config)
  const cached = cache.get(key)
  const now = Date.now()
  if (!force && cached && cached.expiresAt - now > 60_000) return cached

  const basic = Buffer.from(`${config.consumerKey}:${config.consumerSecret}`).toString('base64')
  const body = refreshToken
    ? { grant_type: 'refresh_token', refresh_token: refreshToken }
    : { grant_type: 'password', username: config.username, password: config.password }
  const dispatcher = proxyDispatcher(config.proxyUrl)

  let response
  try {
    response = await fetch(`${config.baseUrl}/merchant/oauth2/token/`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${basic}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
      dispatcher,
    })
  } catch (error) {
    const cause = error?.cause
    const detail = [error?.name, cause?.code, cause?.message].filter(Boolean).join(': ')
    console.error('[paylov] token request failed', detail)
    const httpError = new HttpError(
      502,
      "Paylov serveriga ulanib bo'lmadi. Server IP manzili Paylov tomonidan whitelist qilinmagan bo'lishi mumkin. Admin → Sozlamalarda statik IP proxy (PAYLOV_PROXY_URL) sozlang.",
      'PAYLOV_UNAVAILABLE',
    )
    httpError.detail = detail.slice(0, 300)
    throw httpError
  }

  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    // Refresh token eskirgan bo'lsa, username/parol bilan qayta urinamiz.
    if (refreshToken && !force) {
      cache.delete(key)
      return requestToken(config, { force: true })
    }
    throw providerError(response.status, data)
  }

  const token = {
    accessToken: String(data.access_token || ''),
    refreshToken: String(data.refresh_token || ''),
    expiresAt: now + Math.max(60, Number(data.expires_in) || 3600) * 1000,
  }
  if (!token.accessToken) {
    throw new HttpError(502, "Paylov access token qaytarmadi.", 'PAYLOV_TOKEN_MISSING')
  }
  cache.set(key, token)
  return token
}

async function call(config, path, { method = 'POST', body, retry = true } = {}) {
  const token = await requestToken(config)
  const dispatcher = proxyDispatcher(config.proxyUrl)
  let response
  try {
    response = await fetch(`${config.baseUrl}${path}`, {
      method,
      headers: {
        authorization: `Bearer ${token.accessToken}`,
        'content-type': 'application/json',
        accept: 'application/json',
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
      dispatcher,
    })
  } catch (error) {
    const cause = error?.cause
    const detail = [error?.name, cause?.code, cause?.message].filter(Boolean).join(': ')
    console.error('[paylov] API request failed', detail)
    const httpError = new HttpError(
      502,
      "Paylov serveriga ulanib bo'lmadi. Statik IP proxy sozlamasini tekshiring.",
      'PAYLOV_UNAVAILABLE',
    )
    httpError.detail = detail.slice(0, 300)
    throw httpError
  }

  const data = await response.json().catch(() => ({}))
  if (response.status === 401 && retry) {
    tokenCache().delete(cacheKey(config))
    return call(config, path, { method, body, retry: false })
  }
  if (!response.ok || data?.error) {
    throw providerError(response.status, data)
  }
  return data
}

export async function paylovCreateUserCard(settings, { userId, cardNumber, expireDate, phoneNumber }) {
  const config = paylovConfig(settings)
  const data = await call(config, '/merchant/userCard/createUserCard/', {
    body: { userId, cardNumber, expireDate, phoneNumber: e164(phoneNumber) },
  })
  const result = data?.result || {}
  const cardId = String(result.cid || result.cardId || '')
  if (!cardId) {
    throw new HttpError(
      502,
      "Paylov karta sessiyasini qaytarmadi. Qayta urinib ko'ring.",
      'PAYLOV_CARD_SESSION_MISSING',
    )
  }
  return {
    cardId,
    otpSentPhone: String(result.otpSentPhone || ''),
  }
}

export async function paylovConfirmUserCard(settings, { cardId, otp, cardName = '' }) {
  const config = paylovConfig(settings)
  const data = await call(config, '/merchant/userCard/confirmUserCardCreate/', {
    body: { cardId, otp, cardName },
  })
  const card = data?.result?.card || data?.result || {}
  return {
    cardId: String(card.cardId || cardId),
    number: String(card.number || ''),
    owner: String(card.owner || ''),
    status: card.status || null,
  }
}

export async function paylovCheckPhoneMatch(settings, { cardId, phone }) {
  const config = paylovConfig(settings)
  const data = await call(config, '/merchant/userCard/checkPhoneMatch/', {
    body: { cardId, phone: e164(phone) },
  })
  return data?.result?.match === true || data?.result?.phoneMatches === true
}

/**
 * Admin uchun ulanish diagnostikasi. Token olish Paylov credentiallari va
 * merchant hisobi aktivligini tekshiradi. Karta ma'lumotlari yuborilmaydi.
 * Natija HTTP 200 bilan qaytadi, connected=false bo'lsa sabab ko'rsatiladi.
 */
export async function paylovTestConnection(settings) {
  const config = paylovConfig(settings)
  if (!paylovConfigured(settings)) {
    return {
      connected: false,
      code: 'PAYLOV_NOT_CONFIGURED',
      message: "Paylov credentiallari to'liq kiritilmagan.",
    }
  }
  try {
    const token = await requestToken(config, { force: true })
    return {
      connected: true,
      message: 'Paylov autentifikatsiya muvaffaqiyatli. Merchant hisobi faol.',
      baseUrl: config.baseUrl,
      proxyConfigured: Boolean(config.proxyUrl),
      expiresIn: Math.max(0, Math.round((token.expiresAt - Date.now()) / 1000)),
    }
  } catch (error) {
    return {
      connected: false,
      code: error.code || 'PAYLOV_ERROR',
      message: error.message || "Paylovga ulanib bo'lmadi.",
      proxyConfigured: Boolean(config.proxyUrl),
      detail: error.detail || null,
    }
  }
}
