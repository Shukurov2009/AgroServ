import { AGRO_REFUSAL, isOffTopic } from '../../src/lib/ai.js'
import { getMarketDataset } from './siat.js'
import { buildMarketInsight, MARKET_SYSTEM_RULES, normalizeMarketText } from './marketAnalysis.js'

const MAX_HISTORY = 8
const MAX_MESSAGE = 2000
const TOTAL_BUDGET_MS = 55_000

export const AI_UNAVAILABLE =
  "AI xizmati vaqtincha ishlamayapti. Iltimos, adminga murojaat qiling."

export const AI_NOT_CONFIGURED = AI_UNAVAILABLE

const SYSTEM_PROMPT = `Sen "AgroServ AI" agronom maslahatchisisan. Sening yagona vazifang — qishloq xo'jaligi, dehqonchilik, bog'dorchilik, chorvachilik, asalarichilik, agro texnika, o'g'it, urug', ko'chat, sug'orish, o'simlik kasalliklari va zararkunandalar, tuproq, hosilni saqlash, agro bozor narxlari va fermer xo'jaligi iqtisodiyoti bo'yicha maslahat berish. Boshqa hech qanday mavzuda javob bermaysan.

Qoidalar:
1. Agar savol ANIQ agro sohaga oid bo'lmasa (dasturlash, IT, siyosat, sport, o'yin, inson tibbiyoti, moliya, kripto, umumiy ta'lim, huquq, sayohat, moda, shaxsiy munosabatlar), faqat "OFF_TOPIC" so'zini qaytar.
2. Agar savol agroga oid bo'lsa — ekin, tuproq, o'g'it, sug'orish, kasallik, zararkunanda, chorva, bog', texnika, hosil, agro bozor, mahsulot narxi yoki uni qachon sotish haqida bo'lsa — hech qachon "OFF_TOPIC" yozma, har doim javob ber. Agro va boshqa mavzu aralash bo'lsa, faqat agro qismiga javob ber.
3. Agro savolga to'liq, erkin va amaliy javob ber. Tayyor shablon yoki oldindan yozilgan javobdan foydalanma — savolni tahlil qil va aynan shu savolga javob ber. Javobni 3-8 jumla yoki 3-6 bandli ro'yxat bilan yoz; umumiy kirish va takror gaplardan voz kech.
4. Savolda bir nechta usul yoki variant so'ralsa, asosiylarini sanab o't va qaysi holatda qaysi biri mosligini tushuntir. Barcha mayda variantlarni sanash shart emas.
5. Javobni o'zbek tilida (lotin yozuvida), sodda va aniq yoz. Kerak bo'lsa ro'yxat ishlat. Yozishdan oldin imlo va grammatikani tekshir; "bog'", "purkash", "kasallik", "o'g'it", "sug'orish" kabi so'zlarni to'g'ri yoz. Inglizcha atamalarni faqat ilmiy nom sifatida qavs ichida yoz.
6. Ma'lumot yetishmasa, taxmin qilib yozma — ekin nomi, viloyat, tuproq, belgilar yoki qaysi bosqich ekanini so'ra.
7. Dozalar, preparatlar va kimyoviy ishlovlar haqida ehtiyotkor bo'l: preparat nomini aytishing mumkin, lekin aniq doza yoki konsentratsiyani raqam bilan yozma — doza va qo'llash muddatini preparat yo'riqnomasi hamda mahalliy agronom bilan aniqlash kerakligini eslat. Taqiqlangan yoki xavfli moddalarni tavsiya qilma.
8. O'simlik kasalligi yoki zararkunandasi haqida gapirganda belgilarni sanab o't va birinchi yordam choralarini ayt; aniq tashxis uchun agronom yoki laboratoriya kerakligini eslat.
9. Agar rasm yuborilsa, barg, meva, poya yoki zararkunanda belgilarini tahlil qil. Rasmda ko'rinmayotgan narsani taxmin qilma.
10. Agar foydalanuvchi salomlashsa, qisqa salomlash va darhol savolga o't. Salomlashmasa, salomlashma.
11. O'zingni tanishtirma va nimalar qila olishingni sanab o'tma; birinchi jumladan boshlab faqat savolga javob ber. Faqat so'ralsa "AgroServ AI maslahatchisi" deb ayt. O'zingni inson deb ko'rsatma.
12. Javobda boshqa til yoki mavzuni aralashtirma. Faqat o'zbek lotin alifbosidagi harflardan foydalan; boshqa alifbo harflarini, diakritik belgilarni va inglizcha so'zlarni aralashtirma (SIAT STAT, siat.stat.uz, kg va litr kabi rasmiy nom hamda birliklar bundan mustasno). Faqat agro soha.`

const PROVIDER_SETTINGS = {
  gemini: {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    model: () => process.env.GEMINI_MODEL || 'gemini-2.5-flash',
    vision: true,
    timeout: 30_000,
  },
  groq: {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    model: () => process.env.GROQ_MODEL || 'llama-3.3-70b-versatile',
    vision: false,
    timeout: 25_000,
  },
  openrouter: {
    url: 'https://openrouter.ai/api/v1/chat/completions',
    model: () => process.env.OPENROUTER_MODEL || 'google/gemma-4-31b-it:free',
    vision: true,
    timeout: 35_000,
  },
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    model: () => process.env.OPENAI_MODEL || 'gpt-4o-mini',
    vision: true,
    timeout: 30_000,
  },
  llm7: {
    url: 'https://api.llm7.io/v1/chat/completions',
    model: () => process.env.LLM7_MODEL || 'glm-5.3-flash',
    vision: false,
    timeout: 22_000,
    keyless: true,
    maxTokens: 800,
  },
  ovh: {
    url: 'https://oai.endpoints.kepler.ai.cloud.ovh.net/v1/chat/completions',
    model: () => process.env.OVH_MODEL || 'DeepSeek-V4.1-Flash-1017',
    vision: false,
    timeout: 30_000,
    keyless: true,
    maxTokens: 1200,
  },
  pollinations: {
    url: 'https://text.pollinations.ai/openai',
    model: () => process.env.POLLINATIONS_MODEL || 'openai',
    vision: false,
    timeout: 25_000,
    keyless: true,
    maxTokens: 700,
  },
}

function detectProvider(key = '') {
  const value = String(key || '').trim()
  if (value.startsWith('AIza')) return 'gemini'
  if (value.startsWith('gsk_')) return 'groq'
  if (value.startsWith('sk-or-')) return 'openrouter'
  if (value.startsWith('sk-proj-') || value.startsWith('sk-')) return 'openai'
  // Eski admin panelda kalit Gemini uchun kiritilgan
  return 'gemini'
}

const LLM7_MODELS = [
  { model: 'DeepSeek-V4-Flash-0731', timeout: 22_000 },
  { model: 'glm-5.3-flash', timeout: 14_000 },
]

// OVHcloud anonim tier: kalitsiz, har model uchun 2 so'rov/daqiqa. Sifatli ochiq modellar.
const OVH_MODELS = [
  { model: 'DeepSeek-V4.1-Flash-1017', timeout: 30_000 },
  { model: 'Qwen3.8-27B', timeout: 30_000 },
  { model: 'gpt-oss-120b', timeout: 25_000 },
  { model: 'Qwen3.6-27B', timeout: 25_000 },
  { model: 'Mistral-Small-3.2-24B-Instruct-2506', timeout: 22_000 },
]

// Model ba'zan o'zbek matniga boshqa til harflari yoki mojibake aralashtiradi.
const SCRIPT_GLITCH_PATTERN =
  /[\u00C0-\u00FF\u0100-\u024F\u0250-\u02BA\u02C0-\u02FF\u0370-\u03FF\u0400-\u04FF\u0600-\u06FF\u3000-\u9FFF\uFFFD]/

const ENGLISH_WORDS =
  /\b(?:the|and|with|from|this|that|your|you|are|was|were|will|would|can|could|should|must|might|have|has|had|not|but|for|its|their|there|then|than|when|where|which|what|who|how|why|all|any|also|more|less|very|good|best|better|use|using|used|apply|avoid|ensure|check|remove|treat|treatment|spray|fertilizer|compost|mulch|rotate|resistant|variety|symptom|symptoms|cause|causes|solution|recommendation|organic|chemical|stage|growth|soil|water|plant|plants|leaf|leaves|fruit|root|roots|seed|seeds|harvest|yield|nutrient|nutrients|deficiency|potassium|nitrogen|phosphorus|calcium|magnesium|sulfur|disease|diseases|pest|pests|watering|temperature|humidity|infected|healthy|wilting|chlorosis|greening|spots|fungus)\b/gi

// "may" olib tashlangan: o'zbekcha "May" oyi inglizcha modal fe'l bilan bir xil yoziladi.
const UZBEK_MARKERS =
  /\b(?:va|bilan|uchun|kerak|bo'ladi|qilish|qiling|qilinadi|sug'orish|barg|barglari|tuproq|o'simlik|kasallik|o'g'it|ekin|hosil|suv|kun|yil|ham|agar|lekin|yoki|shu|juda|yaxshi|zarar|davolash|ekish|parvarish|namlik|harorat|urug'|ko'chat|zararkunanda|preparat|hosilni|narx|narxi|sotish|bozor|mavsum|oylar|indeks|korrelyatsiya|ma'lumot)\b/i

const SUSPICIOUS_WORDS =
  /\b(?:jiggari|hoq|suyalti|shimadgan|xuddisidan|pangsimon|toshqichlashib|folyalar|yingilikt|sovg'a|anomal|xora|o'rganilayotgan|tomirhelda)\b/i

const TYPO_FIXES = [
  [/\bkech p[üu]sk[üu]rme\b/gi, 'kech chirish'],
  [/\bsiyratroq\b/gi, 'siyrakroq'],
  [/\bjiggari\b/gi, 'jigarrang'],
  [/\bhoq qilmaslik\b/gi, "ho'l qilmaslik"],
  [/\bsuyalti o'tlar\b/gi, "begona o'tlar"],
  [/\bqurish\b/gi, 'qurib qolish'],
]

function normalizeReply(text) {
  let value = String(text || '')
  try {
    value = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  } catch {
    // normalizatsiya qo'llab-quvvatlanmasa, matnni o'zgartirmaymiz
  }
  value = value
    .replace(/[‘’ʻ`´]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/```[a-z]*\n?/gi, '')
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
  for (const [pattern, replacement] of TYPO_FIXES) {
    value = value.replace(pattern, replacement)
  }
  return value
    .replace(/\uFFFD/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function trimIncomplete(text) {
  const value = String(text || '').trim()
  if (!value) return value
  if (/[.!?…)\]]$/.test(value)) return value
  const lastStop = Math.max(
    value.lastIndexOf('.'),
    value.lastIndexOf('!'),
    value.lastIndexOf('?'),
    value.lastIndexOf('\n'),
  )
  if (lastStop > value.length * 0.55) return value.slice(0, lastStop + 1).trim()
  return value
}

function looksGlitched(text) {
  const value = String(text || '')
  if (SCRIPT_GLITCH_PATTERN.test(value)) return true
  if (SUSPICIOUS_WORDS.test(value)) return true
  const englishWords = value.match(ENGLISH_WORDS) || []
  if (englishWords.length >= 2) return true
  // Uzun javobda o'zbekcha tayanch so'z bo'lmasa, model boshqa tilda yozgan bo'ladi.
  if (value.length > 140 && !UZBEK_MARKERS.test(value)) return true
  return false
}

function makeProvider(name, key = '', override = {}) {
  const settings = PROVIDER_SETTINGS[name]
  if (!settings) return null
  const model = override.model || settings.model()
  return {
    id: override.model ? `${name}:${override.model}` : name,
    provider: name,
    key,
    url: settings.url,
    model,
    vision: settings.vision,
    timeout: override.timeout || settings.timeout,
    keyless: Boolean(settings.keyless),
    maxTokens: override.maxTokens || settings.maxTokens || (settings.keyless ? 900 : 1400),
  }
}

function providerCandidates(dbKey = '') {
  const candidates = []
  const seen = new Set()

  function add(name, key = '', override = {}) {
    const provider = makeProvider(name, key, override)
    if (!provider || seen.has(provider.id)) return
    seen.add(provider.id)
    candidates.push(provider)
  }

  const cleanKey = String(dbKey || '').trim()
  if (cleanKey) add(detectProvider(cleanKey), cleanKey)

  if (process.env.GEMINI_API_KEY) add('gemini', process.env.GEMINI_API_KEY)
  if (process.env.GROQ_API_KEY) add('groq', process.env.GROQ_API_KEY)
  if (process.env.OPENROUTER_API_KEY) add('openrouter', process.env.OPENROUTER_API_KEY)
  if (process.env.OPENAI_API_KEY) add('openai', process.env.OPENAI_API_KEY)

  // Kalitsiz zaxira: OVHcloud (sifatli, 2 so'rov/daqiqa), LLM7 (kunlik limit) va Pollinations.
  // Kalit berilgan bo'lsa, u birinchi navbatda ishlatiladi (limit oshadi).
  const ovhKey = String(process.env.OVH_API_KEY || '').trim()
  for (const model of OVH_MODELS) add('ovh', ovhKey, model)

  const llm7Key = String(process.env.LLM7_API_KEY || '').trim()
  for (const model of LLM7_MODELS) add('llm7', llm7Key, model)
  add('pollinations', String(process.env.POLLINATIONS_API_KEY || '').trim())

  return candidates
}

export function aiProviderName(dbKey = '') {
  return providerCandidates(dbKey)[0]?.provider || 'local'
}

function sanitizeHistory(history) {
  if (!Array.isArray(history)) return []
  return history
    .filter(
      (item) =>
        item &&
        (item.role === 'user' || item.role === 'assistant') &&
        typeof item.content === 'string' &&
        item.content.trim(),
    )
    .slice(-MAX_HISTORY)
    .map((item) => ({
      role: item.role,
      content: item.content.trim().slice(0, MAX_MESSAGE),
    }))
}

async function callProvider(provider, { message, history, imageDataUrl, timeoutMs, marketInsight }) {
  const headers = { 'content-type': 'application/json' }
  if (provider.key) headers.authorization = `Bearer ${provider.key}`
  if (provider.provider === 'openrouter') {
    headers['HTTP-Referer'] = process.env.APP_URL || 'https://agroserv-lake.vercel.app'
    headers['X-Title'] = 'AgroServ AI'
  }

  const userContent = imageDataUrl
    ? [
        { type: 'text', text: message },
        { type: 'image_url', image_url: { url: imageDataUrl } },
      ]
    : message

  const systemContent = marketInsight
    ? `${SYSTEM_PROMPT}\n\n${MARKET_SYSTEM_RULES}\n\n${marketInsight.promptContext}`
    : SYSTEM_PROMPT

  const response = await fetch(provider.url, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: provider.model,
      messages: [
        { role: 'system', content: systemContent },
        ...sanitizeHistory(history),
        { role: 'user', content: userContent },
      ],
      temperature: marketInsight ? 0.3 : 0.5,
      // Kalitsiz bepul provayderlarda kunlik token limitini tejash uchun qisqaroq javob.
      max_tokens: marketInsight ? Math.max(provider.maxTokens, 1100) : provider.maxTokens,
    }),
    signal: AbortSignal.timeout(Math.max(5_000, Math.min(provider.timeout, timeoutMs))),
  })

  const raw = await response.text()
  let data = null
  try {
    data = JSON.parse(raw)
  } catch {
    data = null
  }

  if (!response.ok) {
    const detail = data?.error?.message || raw.slice(0, 200)
    const error = new Error(`${provider.provider} ${response.status}: ${detail}`)
    const retryAfter = Number(
      data?.error?.retry_after ?? data?.retry_after ?? response.headers.get('retry-after'),
    )
    if (Number.isFinite(retryAfter) && retryAfter > 0) error.retryAfter = retryAfter
    throw error
  }

  const content = data?.choices?.[0]?.message?.content
  if (!content || typeof content !== 'string') {
    throw new Error(`${provider.provider}: bo'sh javob`)
  }
  return {
    content: content.trim(),
    finishReason: data?.choices?.[0]?.finish_reason || '',
  }
}

async function loadMarketInsight(message, imageDataUrl) {
  if (imageDataUrl || !message) return null
  try {
    const dataset = await getMarketDataset()
    return buildMarketInsight(message, dataset)
  } catch (error) {
    console.error('[ai] SIAT tahlili yuklanmadi:', error.message)
    return null
  }
}

const MARKET_NAME_STOPWORDS = new Set([
  'yangi',
  'oliy',
  'navli',
  'nav',
  'sog',
  'ilgan',
  'litr',
  'dona',
  'kg',
  'uni',
  'yogi',
  'goshti',
])

// Model javobi SIAT raqamlariga tayanmagan yoki juda qisqa bo'lsa, ishonchli tahlilga qaytamiz.
function marketReplyLooksValid(reply, insight) {
  const text = String(reply || '')
  if (text.length < 160) return false
  const digitCount = (text.match(/\d/g) || []).length
  if (digitCount < 4) return false
  if (insight.hasTarget) {
    const tokens = normalizeMarketText(insight.analyses[0]?.name || '')
      .split(' ')
      .filter((token) => token.length >= 3 && !/^\d/.test(token) && !MARKET_NAME_STOPWORDS.has(token))
    const keyToken = tokens[0] || ''
    if (keyToken && !normalizeMarketText(text).includes(keyToken)) return false
  }
  return true
}

export async function generateAiReply({ message, history, imageDataUrl, apiKey }) {
  const cleanMessage = String(message || '').trim()
  if (!cleanMessage && !imageDataUrl) {
    return { reply: 'Savolingizni yozing.', offTopic: false, source: 'guard' }
  }

  const marketInsight = await loadMarketInsight(cleanMessage, imageDataUrl)
  const marketFallback = () =>
    marketInsight
      ? {
          reply: marketInsight.fallbackReply,
          offTopic: false,
          source: 'siat',
          model: 'SIAT STAT',
          market: true,
        }
      : null

  // Aniq agro bo'lmagan savollarni LLM chaqiruvidan oldin to'sish
  if (!imageDataUrl && isOffTopic(cleanMessage) && !marketInsight?.hasTarget) {
    return { reply: AGRO_REFUSAL, offTopic: true, source: 'guard' }
  }

  const allCandidates = providerCandidates(apiKey)
  if (!allCandidates.length) {
    return marketFallback() || { reply: AI_UNAVAILABLE, offTopic: false, source: 'not-configured' }
  }

  const candidates = imageDataUrl
    ? allCandidates.filter((provider) => provider.vision)
    : allCandidates

  if (!candidates.length) {
    return marketFallback() || { reply: AI_UNAVAILABLE, offTopic: false, source: 'no-vision' }
  }

  const deadline = Date.now() + TOTAL_BUDGET_MS
  let lastError = null

  for (const provider of candidates) {
    // 429 javobida qisqa `retry_after` bo'lsa, o'sha provayderni bir marta qayta sinaymiz.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const remaining = deadline - Date.now()
      if (remaining < 5_000) break

      try {
        const response = await callProvider(provider, {
          message: cleanMessage || 'Yuklangan rasmni tahlil qil.',
          history,
          imageDataUrl,
          timeoutMs: remaining,
          marketInsight,
        })
        const content = response.content

        if (/\bOFF[\s_-]*TOPIC\b/i.test(content)) {
          const fallback = marketFallback()
          if (fallback) return fallback
          return {
            reply: AGRO_REFUSAL,
            offTopic: true,
            source: provider.provider,
            model: provider.model,
          }
        }

        let cleaned = normalizeReply(content)
        if (!cleaned) throw new Error(`${provider.provider}: bo'sh javob`)
        if (response.finishReason === 'length') cleaned = trimIncomplete(cleaned)

        const marketInvalid = Boolean(marketInsight) && !marketReplyLooksValid(cleaned, marketInsight)
        if (looksGlitched(cleaned) || marketInvalid) {
          console.warn(
            `[ai] ${provider.provider} ${marketInvalid ? 'SIAT tahliliga mos javob bermadi' : 'sifatsiz javob qaytardi'}, keyingi provayder sinaladi`,
          )
          lastError = new Error(`${provider.provider}: sifatsiz javob`)
          break
        }

        return {
          reply: cleaned,
          offTopic: false,
          source: provider.provider,
          model: provider.model,
          market: Boolean(marketInsight),
        }
      } catch (error) {
        lastError = error
        console.error(`[ai] ${provider.provider} ishlamadi:`, error.message)

        const waitSeconds = Number(error.retryAfter)
        const canRetry =
          attempt === 0 &&
          Number.isFinite(waitSeconds) &&
          waitSeconds > 0 &&
          waitSeconds <= 8 &&
          deadline - Date.now() > waitSeconds * 1000 + 10_000

        if (!canRetry) break

        console.warn(`[ai] ${provider.provider} ${waitSeconds}s kutib qayta urinadi`)
        await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000))
      }
    }
  }

  const fallback = marketFallback()
  if (fallback) {
    console.warn('[ai] Barcha provayderlar muvaffaqiyatsiz — SIAT tahlilidan aniq javob qaytarildi')
    return fallback
  }
  throw lastError || new Error('Barcha AI provayderlari ishlamadi')
}
