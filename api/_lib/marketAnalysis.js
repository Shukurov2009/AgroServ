// SIAT STAT bozor narxlari asosidagi tahlil: mavsumiylik, dinamika va bog'liq mahsulotlar.
// Bu modul faqat bazadagi raqamlar bilan ishlaydi va LLM uchun tayyor kontekst hamda
// LLM ishlamaganda ishlatiladigan aniq javobni tayyorlaydi.

export const MONTHS_UZ = [
  'Yanvar',
  'Fevral',
  'Mart',
  'Aprel',
  'May',
  'Iyun',
  'Iyul',
  'Avgust',
  'Sentabr',
  'Oktabr',
  'Noyabr',
  'Dekabr',
]

const MONTH_SHORT_UZ = ['Yan', 'Fev', 'Mar', 'Apr', 'May', 'Iyn', 'Iyl', 'Avg', 'Sen', 'Okt', 'Noy', 'Dek']

const SUFFIX_RE = /^(?:lar)?(?:i|si|im|ing|miz|ngiz|imiz)?(?:ning|ni|ga|qa|ka|da|dan|tan|dagi|niki)?$/
const WORD_CHAR_RE = /[\p{L}\p{N}]/u
const MIN_CORRELATION_OVERLAP = 20
const MIN_ABS_CORRELATION = 0.25
const MAX_TARGETS = 3
const MAX_INFLUENCERS = 6

// Har bir mahsulot uchun qo'shimcha og'zaki nomlar (apostrof turlicha yozilishi mumkin).
const CUSTOM_ALIASES = {
  '001': ['guruch', 'guruchlar', 'rice', 'рис'],
  '003': ['arpa', 'barley', 'ячмень'],
  '0004': ['bugdoy', 'bugdoy don', 'wheat', 'пшеница'],
  '005': ['johori', 'joxori', 'makkajohori', 'makkajoxori', "makkajo'xori", 'corn', 'maize', 'кукуруза'],
  '006': ['kepak', 'bran', 'отруби'],
  '0008': ['shrot', 'шрот'],
  '009': ['shulxa', 'шелуха'],
  '010': ['kombikorm', 'комбикорм'],
  '011': ['oliy navli bugdoy uni', 'oliy navli un', 'oliy nav un', 'high grade wheat flour', 'high-grade wheat flour'],
  '0012': [
    '1 navli bugdoy uni',
    '1-navli bugdoy uni',
    'birinchi navli bugdoy uni',
    'birinchi navli un',
    '1 navli un',
    'first grade wheat flour',
  ],
  '013': ['non', 'bugdoy non', 'bugdoy unidan non', '1 nav bugdoy unidan non', 'wheat bread', 'хлеб'],
  '017': ['mol gosht', 'mol goshti', 'molgoshti', 'sigir gosht', 'sigir goshti', 'beef', 'говядина'],
  '0020': ['qoy gosht', 'qoy goshti', 'qoygoshti', 'mutton', 'баранина'],
  '022': ['tovuq', 'tovuq gosht', 'tovuq goshti', 'tovuqgoshti', 'chicken', 'poultry', 'курица', 'курятина'],
  '026': ['baliq', 'baliqlar', 'turli baliq', 'fish', 'рыба'],
  '027': ['sut', 'yangi sut', 'sogilgan sut', 'milk', 'молоко'],
  '034': ['tuxum', 'tuxumlar', 'egg', 'eggs', 'яйцо', 'яйца'],
  '035': ['paxta yogi', 'cottonseed oil', 'хлопковое масло'],
  '0036': ['kungaboqar yogi', 'kungaboqar', 'sunflower oil', 'подсолнечное масло'],
  '037': ['sariyog', 'butter', 'сливочное масло'],
  '039': ['limon', 'limonlar', 'lemon', 'lemons', 'лимон'],
  '0040': ['olma', 'olmalar', 'apple', 'apples', 'яблоко', 'яблоки'],
  '041': ['nok', 'noklar', 'pear', 'pears', 'груша'],
  '049': ['uzum', 'uzumlar', 'grape', 'grapes', 'виноград'],
  '0050': ['tarvuz', 'tarvuzlar', 'watermelon', 'арбуз'],
  '0051': ['qovun', 'qovunlar', 'melon', 'дыня'],
  '053': ['mayiz', 'kishmish', 'raisin', 'raisins', 'изюм'],
  '055': ['karam', 'karamlar', 'cabbage', 'капуста'],
  '057': ['bodring', 'bodringlar', 'cucumber', 'cucumbers', 'огурец', 'огурцы'],
  '058': ['pomidor', 'pomidorlar', 'tomato', 'tomatoes', 'помидор', 'томат'],
  '059': ['baqlajon', 'baqlajonlar', 'eggplant', 'баклажан'],
  '0060': ['qalampir', 'bulgor qalampiri', 'bolgar qalampiri', 'bell pepper', 'сладкий перец', 'болгарский перец'],
  '061': ['qovoq', 'qovoqlar', 'pumpkin', 'тыква'],
  '063': ['sabzi', 'sabzilar', 'carrot', 'carrots', 'морковь'],
  '065': ['sarimsoq', 'sarimsoqlar', 'garlic', 'чеснок'],
  '066': ['piyoz', 'piyozlar', 'onion', 'onions', 'лук'],
  '069': ['kartoshka', 'kartoshkalar', 'potato', 'potatoes', 'картофель', 'картошка'],
  '0070': ['loviya', 'loviyalar', 'beans', 'фасоль'],
  '071': ['noxot', 'noxotlar', 'chickpea', 'chickpeas', 'нут'],
  '0072': ['mosh', 'moshlar', 'mung bean', 'маш'],
  '073': ['shakar', 'shakar qand', 'sugar', 'сахар'],
}

// Bir nechta mahsulotga tegishli umumiy nomlar.
const SHARED_ALIASES = [
  { alias: "bug'doy uni", codes: ['011', '0012'] },
  { alias: 'wheat flour', codes: ['011', '0012'] },
  // Yalang'och "un" qo'shimchali shakllarda olmoshga o'xshab ketishi mumkin (unga, uni),
  // shuning uchun faqat aniq iboralar bilan qo'shamiz.
  { alias: 'un narxi', codes: ['011', '0012'] },
  { alias: 'un bahosi', codes: ['011', '0012'] },
  { alias: 'un narxlari', codes: ['011', '0012'] },
  { alias: "go'sht", codes: ['017', '0020', '022'] },
  { alias: 'meat', codes: ['017', '0020', '022'] },
  { alias: "o'simlik yog'i", codes: ['035', '0036'] },
  { alias: 'vegetable oil', codes: ['035', '0036'] },
]

export function unitSuffix(unit) {
  const value = String(unit || '1 kg').toLowerCase()
  if (value.includes('litr')) return '/litr'
  if (value.includes('dona')) return '/10 dona'
  return '/kg'
}

// Qiymat zanjiridagi mantiqiy bog'liqliklar (xom ashyo, ozuqa, o'rnini bosuvchi).
const VALUE_CHAINS = {
  '001': [
    ['0004', "o'rnini bosuvchi don (bug'doy)"],
    ['011', "qayta ishlangan mahsulot (un)"],
  ],
  '003': [
    ['0004', "o'rnini bosuvchi don (bug'doy)"],
    ['005', "o'rnini bosuvchi don (jo'hori)"],
    ['010', 'yem-xashak (kombikorm)'],
  ],
  '0004': [
    ['003', "o'rnini bosuvchi don (arpa)"],
    ['005', "o'rnini bosuvchi don (jo'hori)"],
    ['006', 'qayta ishlash mahsuloti (kepak)'],
    ['0008', 'qayta ishlash mahsuloti (shrot)'],
    ['011', 'qayta ishlash mahsuloti (un)'],
    ['013', 'qayta ishlash mahsuloti (non)'],
    ['010', 'yem-xashak (kombikorm)'],
  ],
  '005': [
    ['0004', "o'rnini bosuvchi don (bug'doy)"],
    ['003', "o'rnini bosuvchi don (arpa)"],
    ['010', 'yem-xashak (kombikorm)'],
  ],
  '006': [
    ['0004', "xom ashyo (bug'doy)"],
    ['0008', "turdagi mahsulot (shrot)"],
    ['010', 'yem-xashak (kombikorm)'],
  ],
  '0008': [
    ['0004', "xom ashyo (bug'doy)"],
    ['006', "turdagi mahsulot (kepak)"],
    ['010', 'yem-xashak (kombikorm)'],
  ],
  '009': [
    ['0004', "xom ashyo (bug'doy)"],
    ['003', "xom ashyo (arpa)"],
    ['010', 'yem-xashak (kombikorm)'],
  ],
  '010': [
    ['0004', "xom ashyo (bug'doy)"],
    ['005', "xom ashyo (jo'hori)"],
    ['006', "xom ashyo (kepak)"],
    ['0008', "xom ashyo (shrot)"],
    ['003', "xom ashyo (arpa)"],
  ],
  '011': [
    ['0004', "xom ashyo (bug'doy)"],
    ['0012', "turdagi mahsulot (1-navli un)"],
    ['013', "turdagi mahsulot (non)"],
  ],
  '0012': [
    ['0004', "xom ashyo (bug'doy)"],
    ['011', "turdagi mahsulot (oliy navli un)"],
    ['013', "turdagi mahsulot (non)"],
  ],
  '013': [
    ['0012', "xom ashyo (1-navli un)"],
    ['011', "xom ashyo (oliy navli un)"],
    ['0004', "xom ashyo (bug'doy)"],
  ],
  '017': [
    ['010', 'ozuqa (kombikorm)'],
    ['0004', "ozuqa (bug'doy)"],
    ['005', "ozuqa (jo'hori)"],
    ['003', 'ozuqa (arpa)'],
    ['006', 'ozuqa (kepak)'],
    ['0008', 'ozuqa (shrot)'],
  ],
  '0020': [
    ['010', 'ozuqa (kombikorm)'],
    ['0004', "ozuqa (bug'doy)"],
    ['005', "ozuqa (jo'hori)"],
    ['003', 'ozuqa (arpa)'],
    ['006', 'ozuqa (kepak)'],
    ['0008', 'ozuqa (shrot)'],
  ],
  '022': [
    ['010', 'parranda ozuqasi (kombikorm)'],
    ['005', "ozuqa (jo'hori)"],
    ['0004', "ozuqa (bug'doy)"],
    ['006', 'ozuqa (kepak)'],
    ['034', "o'rnini bosuvchi oqsil (tuxum)"],
  ],
  '034': [
    ['010', 'parranda ozuqasi (kombikorm)'],
    ['005', "ozuqa (jo'hori)"],
    ['0004', "ozuqa (bug'doy)"],
    ['022', "o'rnini bosuvchi oqsil (tovuq go'shti)"],
  ],
  '027': [
    ['010', 'ozuqa (kombikorm)'],
    ['006', 'ozuqa (kepak)'],
    ['0008', 'ozuqa (shrot)'],
    ['003', 'ozuqa (arpa)'],
    ['005', "ozuqa (jo'hori)"],
  ],
  '037': [['027', 'xom ashyo (sut)']],
  '026': [
    ['010', 'ozuqa (kombikorm)'],
    ['0004', "ozuqa (bug'doy)"],
  ],
  '035': [
    ['0036', "o'rnini bosuvchi o'simlik yog'i (kungaboqar)"],
    ['037', "o'rnini bosuvchi yog' (sariyog')"],
  ],
  '0036': [
    ['035', "o'rnini bosuvchi o'simlik yog'i (paxta)"],
    ['037', "o'rnini bosuvchi yog' (sariyog')"],
  ],
}

const MARKET_INTENT_RE =
  /\bnarx|\bbahosi|\bsot(?:ish|aman|amiz|moq|moqchi|ay|aylik|ilsa|ilsin|iladi|ilgan|uv|di|sak|ib)|\bbozor|\bqimmat|\barzon|\bkotaril|\btush(?:adi|ib|ishi|sa|gan|moqda)|\bpasay|\bchoqqi|\bsavdo|\bprognoz|\bkeyingi oy|\beng (?:yuqori|past)|\b(?:maksim|minim)al/u

const aliasIndexCache = new WeakMap()

export function normalizeMarketText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[‘’ʻ`´ʼ']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function stripParentheses(value) {
  return String(value || '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildAliasIndex(dataset) {
  const productMap = new Map(dataset.products.map((product) => [product.code, product]))
  const aliasMap = new Map()
  const addAlias = (rawAlias, codes) => {
    const alias = normalizeMarketText(rawAlias)
    if (!alias || alias.length < 2) return
    const validCodes = codes.filter((code) => productMap.has(code))
    if (!validCodes.length) return
    if (!aliasMap.has(alias)) aliasMap.set(alias, new Set())
    for (const code of validCodes) aliasMap.get(alias).add(code)
  }

  for (const product of dataset.products) {
    addAlias(stripParentheses(product.name), [product.code])
    if (product.nameRu) addAlias(product.nameRu, [product.code])
    if (product.nameEn) addAlias(product.nameEn, [product.code])
    for (const alias of CUSTOM_ALIASES[product.code] || []) addAlias(alias, [product.code])
  }
  for (const entry of SHARED_ALIASES) addAlias(entry.alias, entry.codes)

  const entries = [...aliasMap.entries()]
    .map(([alias, codes]) => ({ alias, codes: [...codes] }))
    .sort((a, b) => b.alias.length - a.alias.length || a.alias.localeCompare(b.alias))

  const index = { entries, productMap }
  aliasIndexCache.set(dataset, index)
  return index
}

function getAliasIndex(dataset) {
  return aliasIndexCache.get(dataset) || buildAliasIndex(dataset)
}

function findOccurrences(haystack, needle) {
  const results = []
  if (!needle) return results
  let from = 0
  while (from <= haystack.length - needle.length) {
    const index = haystack.indexOf(needle, from)
    if (index === -1) break
    const before = index > 0 ? haystack[index - 1] : ''
    const afterIndex = index + needle.length
    const after = afterIndex < haystack.length ? haystack[afterIndex] : ''
    const leftOk = !before || !WORD_CHAR_RE.test(before)
    let rightOk = false
    if (!after || !WORD_CHAR_RE.test(after)) {
      rightOk = true
    } else if (!/[а-яё]/i.test(after)) {
      const rest = haystack.slice(afterIndex)
      const suffix = (rest.match(/^[a-z]+/) || [''])[0]
      if (suffix && SUFFIX_RE.test(suffix)) {
        const nextChar = rest[suffix.length] || ''
        rightOk = !nextChar || !WORD_CHAR_RE.test(nextChar)
      }
    }
    if (leftOk && rightOk) results.push(index)
    from = index + 1
  }
  return results
}

export function hasMarketIntent(message) {
  const normalized = normalizeMarketText(message)
  if (!normalized) return false
  return MARKET_INTENT_RE.test(normalized)
}

export function detectMarketProducts(message, dataset) {
  if (!message || !dataset?.products?.length) return []
  const normalized = normalizeMarketText(message)
  if (!normalized) return []
  const { entries, productMap } = getAliasIndex(dataset)

  const candidates = []
  for (const entry of entries) {
    for (const index of findOccurrences(normalized, entry.alias)) {
      candidates.push({
        alias: entry.alias,
        codes: entry.codes,
        start: index,
        end: index + entry.alias.length,
      })
    }
  }
  candidates.sort(
    (a, b) =>
      b.end - b.start - (a.end - a.start) ||
      a.start - b.start ||
      a.alias.localeCompare(b.alias),
  )

  const spans = []
  const picked = new Map()
  for (const candidate of candidates) {
    const overlaps = spans.some(
      (span) => !(candidate.end <= span.start || candidate.start >= span.end),
    )
    if (overlaps) continue
    spans.push({ start: candidate.start, end: candidate.end })
    for (const code of candidate.codes) {
      if (picked.has(code)) continue
      const product = productMap.get(code)
      if (!product) continue
      picked.set(code, { product, alias: candidate.alias, index: candidate.start })
    }
  }
  return [...picked.values()].sort((a, b) => a.index - b.index)
}

function mean(values) {
  if (!values.length) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}

function round(value, digits = 1) {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function roundOrNull(value, digits = 1) {
  return value == null || !Number.isFinite(value) ? null : round(value, digits)
}

export function formatMarketNumber(value) {
  const number = Math.round(Number(value) || 0)
  return String(number).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

export function formatSom(value) {
  return `${formatMarketNumber(value)} so'm`
}

function formatPct(value, digits = 1) {
  if (value == null || !Number.isFinite(value)) return "ma'lumot yo'q"
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits)}%`
}

function signedPct(value, digits = 1) {
  if (value == null || !Number.isFinite(value)) return "ma'lumot yo'q"
  const sign = value > 0 ? '+' : ''
  return `${sign}${value.toFixed(digits)}%`
}

function periodKey(year, month) {
  return Number(year) * 12 + (Number(month) - 1)
}

function periodString(year, month) {
  return `${year}-${String(month).padStart(2, '0')}`
}

export function formatPeriodLabel(period) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(period || ''))
  if (!match) return String(period || '')
  return `${match[1]}-yil ${MONTHS_UZ[Number(match[2]) - 1]?.toLowerCase() || ''}`
}

function buildMonthEntries(indexArray) {
  const entries = []
  for (let index = 0; index < 12; index += 1) {
    const value = indexArray[index]
    if (value == null) continue
    entries.push({
      month: index + 1,
      name: MONTHS_UZ[index],
      index: round(value, 4),
      indexPct: round((value - 1) * 100, 1),
    })
  }
  return entries
}

function computeSeasonal(byYear, years) {
  const monthRatios = Array.from({ length: 12 }, () => [])
  const maxCount = Array(12).fill(0)
  const minCount = Array(12).fill(0)
  let usedYears = 0

  for (const year of years) {
    const rows = byYear.get(year) || []
    if (rows.length < 6) continue
    usedYears += 1
    const annualAverage = mean(rows.map((row) => row.price))
    if (!(annualAverage > 0)) continue
    for (const row of rows) {
      if (row.price > 0) monthRatios[row.month - 1].push(row.price / annualAverage)
    }
    let maxRow = rows[0]
    let minRow = rows[0]
    for (const row of rows) {
      if (row.price > maxRow.price) maxRow = row
      if (row.price < minRow.price) minRow = row
    }
    maxCount[maxRow.month - 1] += 1
    minCount[minRow.month - 1] += 1
  }

  const raw = monthRatios.map((list) => (list.length ? mean(list) : null))
  const available = raw.filter((value) => value != null)
  if (!available.length) return null
  const center = mean(available)
  const normalized = raw.map((value) => (value != null && center > 0 ? value / center : null))
  const months = buildMonthEntries(normalized)
  if (!months.length) return null

  const sortedDesc = [...months].sort((a, b) => b.index - a.index)
  const sortedAsc = [...months].sort((a, b) => a.index - b.index)
  const peakFreq = maxCount
    .map((count, index) => ({ month: index + 1, name: MONTHS_UZ[index], count }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || a.month - b.month)
    .slice(0, 3)
  const troughFreq = minCount
    .map((count, index) => ({ month: index + 1, name: MONTHS_UZ[index], count }))
    .filter((item) => item.count > 0)
    .sort((a, b) => b.count - a.count || a.month - b.month)
    .slice(0, 3)

  const rangePct = (sortedDesc[0].index - sortedAsc[0].index) * 100
  return {
    months,
    peakMonths: sortedDesc.slice(0, 3),
    troughMonths: sortedAsc.slice(0, 3),
    peakFreq,
    troughFreq,
    rangePct: round(rangePct, 1),
    flat: rangePct < 3,
    years: usedYears,
  }
}

function pickExtreme(rows, mode) {
  if (!rows.length) return null
  let selected = rows[0]
  for (const row of rows) {
    if (mode === 'min' && row.price < selected.price) selected = row
    if (mode === 'max' && row.price > selected.price) selected = row
  }
  return {
    year: selected.year,
    month: selected.month,
    price: selected.price,
    period: periodString(selected.year, selected.month),
  }
}

export function computeProductStats(product) {
  const prices = product?.prices || []
  if (!prices.length) return null
  const first = prices[0]
  const last = prices[prices.length - 1]
  const byKey = new Map(prices.map((row) => [periodKey(row.year, row.month), row]))
  const lastKey = periodKey(last.year, last.month)
  const momRow = byKey.get(lastKey - 1)
  const yoyRow = byKey.get(lastKey - 12)

  const momPct = momRow && momRow.price > 0 ? (last.price / momRow.price - 1) * 100 : null
  const yoyPct = yoyRow && yoyRow.price > 0 ? (last.price / yoyRow.price - 1) * 100 : null
  let trend12Pct = null
  if (prices.length >= 24) {
    const last12 = mean(prices.slice(-12).map((row) => row.price))
    const prev12 = mean(prices.slice(-24, -12).map((row) => row.price))
    if (prev12 > 0) trend12Pct = (last12 / prev12 - 1) * 100
  }

  const byYear = new Map()
  for (const row of prices) {
    if (!byYear.has(row.year)) byYear.set(row.year, [])
    byYear.get(row.year).push(row)
  }
  const years = [...byYear.keys()].sort((a, b) => a - b)
  const seasonal = computeSeasonal(byYear, years)
  const recentYears = years.slice(-5)
  const recentSeasonal = recentYears.length >= 2 ? computeSeasonal(byYear, recentYears) : null
  const recentRows = prices.slice(-36)

  return {
    code: product.code,
    name: product.name,
    firstPeriod: periodString(first.year, first.month),
    lastPeriod: periodString(last.year, last.month),
    observations: prices.length,
    latest: {
      year: last.year,
      month: last.month,
      price: last.price,
      period: periodString(last.year, last.month),
    },
    momPct: roundOrNull(momPct, 2),
    yoyPct: roundOrNull(yoyPct, 2),
    trend12Pct: roundOrNull(trend12Pct, 2),
    momBase: momRow
      ? { period: periodString(momRow.year, momRow.month), price: momRow.price }
      : null,
    yoyBase: yoyRow
      ? { period: periodString(yoyRow.year, yoyRow.month), price: yoyRow.price }
      : null,
    seasonal,
    recentSeasonal,
    minAll: pickExtreme(prices, 'min'),
    maxAll: pickExtreme(prices, 'max'),
    minRecent: pickExtreme(recentRows, 'min'),
    maxRecent: pickExtreme(recentRows, 'max'),
  }
}

function buildYoyMap(product) {
  const prices = product?.prices || []
  const byKey = new Map(prices.map((row) => [periodKey(row.year, row.month), row.price]))
  const result = new Map()
  for (const row of prices) {
    const previous = byKey.get(periodKey(row.year, row.month) - 12)
    if (previous > 0 && row.price > 0) {
      const key = periodKey(row.year, row.month)
      result.set(key, (row.price / previous - 1) * 100)
    }
  }
  return result
}

function pearson(pairs) {
  const count = pairs.length
  if (count < 2) return null
  let sumX = 0
  let sumY = 0
  for (const [x, y] of pairs) {
    sumX += x
    sumY += y
  }
  const mx = sumX / count
  const my = sumY / count
  let cov = 0
  let varX = 0
  let varY = 0
  for (const [x, y] of pairs) {
    const dx = x - mx
    const dy = y - my
    cov += dx * dy
    varX += dx * dx
    varY += dy * dy
  }
  if (varX <= 0 || varY <= 0) return null
  return cov / Math.sqrt(varX * varY)
}

function correlateSeries(targetMap, otherMap) {
  let best = null
  for (let lag = 0; lag <= 3; lag += 1) {
    const pairs = []
    for (const [key, value] of targetMap.entries()) {
      const other = otherMap.get(key - lag)
      if (other != null && Number.isFinite(other)) pairs.push([value, other])
    }
    if (pairs.length < MIN_CORRELATION_OVERLAP) continue
    const r = pearson(pairs)
    if (r == null || !Number.isFinite(r)) continue
    if (!best || Math.abs(r) > Math.abs(best.r)) {
      best = { r: round(r, 3), lagMonths: lag, overlap: pairs.length }
    }
  }
  return best
}

function compactStats(stats) {
  if (!stats) return null
  return {
    latest: stats.latest,
    momPct: stats.momPct,
    yoyPct: stats.yoyPct,
    trend12Pct: stats.trend12Pct,
    peakMonths: stats.seasonal?.peakMonths || [],
    troughMonths: stats.seasonal?.troughMonths || [],
    peakFreq: stats.seasonal?.peakFreq || [],
    troughFreq: stats.seasonal?.troughFreq || [],
    rangePct: stats.seasonal?.rangePct ?? null,
    flat: Boolean(stats.seasonal?.flat),
  }
}

function analyzeWithCaches(product, dataset, statsMap, yoyMaps) {
  const stats = statsMap.get(product.code) || computeProductStats(product)
  if (!stats) return null
  const targetYoy = yoyMaps.get(product.code) || buildYoyMap(product)

  const allCorrelations = []
  const corrByCode = new Map()
  for (const other of dataset.products) {
    if (other.code === product.code) continue
    const otherYoy = yoyMaps.get(other.code) || buildYoyMap(other)
    const correlation = correlateSeries(targetYoy, otherYoy)
    if (!correlation) continue
    const item = { code: other.code, name: other.name, ...correlation }
    corrByCode.set(other.code, item)
    if (Math.abs(correlation.r) >= MIN_ABS_CORRELATION) allCorrelations.push(item)
  }
  allCorrelations.sort((a, b) => Math.abs(b.r) - Math.abs(a.r) || a.code.localeCompare(b.code))

  const productMap = new Map(dataset.products.map((item) => [item.code, item]))
  const influencers = []
  const usedCodes = new Set([product.code])

  for (const [code, relation] of VALUE_CHAINS[product.code] || []) {
    if (influencers.length >= MAX_INFLUENCERS) break
    const other = productMap.get(code)
    if (!other || usedCodes.has(code)) continue
    const otherStats = statsMap.get(code) || computeProductStats(other)
    usedCodes.add(code)
    influencers.push({
      code,
      name: other.name,
      relation,
      source: 'chain',
      correlation: corrByCode.get(code) || null,
      stats: compactStats(otherStats),
    })
  }

  for (const item of allCorrelations) {
    if (influencers.length >= MAX_INFLUENCERS) break
    if (usedCodes.has(item.code)) continue
    const other = productMap.get(item.code)
    if (!other) continue
    const otherStats = statsMap.get(item.code) || computeProductStats(other)
    usedCodes.add(item.code)
    influencers.push({
      code: item.code,
      name: item.name,
      relation: "statistik bog'liqlik (korrelyatsiya)",
      source: 'correlation',
      correlation: { r: item.r, lagMonths: item.lagMonths, overlap: item.overlap },
      stats: compactStats(otherStats),
    })
  }

  return {
    code: product.code,
    name: product.name,
    nameRu: product.nameRu || '',
    nameEn: product.nameEn || '',
    groupName: product.groupName || '',
    unit: product.unit || '1 kg',
    firstPeriod: stats.firstPeriod,
    lastPeriod: stats.lastPeriod,
    observations: stats.observations,
    latest: stats.latest,
    momPct: stats.momPct,
    yoyPct: stats.yoyPct,
    trend12Pct: stats.trend12Pct,
    momBase: stats.momBase,
    yoyBase: stats.yoyBase,
    seasonal: stats.seasonal,
    recentSeasonal: stats.recentSeasonal,
    minAll: stats.minAll,
    maxAll: stats.maxAll,
    minRecent: stats.minRecent,
    maxRecent: stats.maxRecent,
    correlated: allCorrelations.slice(0, 5),
    influencers,
  }
}

export function analyzeProduct(dataset, product) {
  if (!dataset?.products?.length || !product) return null
  const statsMap = new Map([[product.code, computeProductStats(product)]])
  const yoyMaps = new Map([[product.code, buildYoyMap(product)]])
  for (const other of dataset.products) {
    if (other.code === product.code) continue
    statsMap.set(other.code, computeProductStats(other))
    yoyMaps.set(other.code, buildYoyMap(other))
  }
  return analyzeWithCaches(product, dataset, statsMap, yoyMaps)
}

function monthLine(months) {
  return months
    .map((item) => `${MONTH_SHORT_UZ[item.month - 1]} ${signedPct(item.indexPct)}`)
    .join(', ')
}

function monthPercentList(entries, limit = 3) {
  return entries
    .slice(0, limit)
    .map((item) => `${item.name} (${signedPct(item.indexPct)})`)
    .join(', ')
}

function shortMonthNames(entries, limit = 2) {
  return entries
    .slice(0, limit)
    .map((item) => item.name)
    .join(', ')
}

function freqLine(entries) {
  if (!entries?.length) return "ma'lumot yo'q"
  return entries
    .slice(0, 3)
    .map((item) => `${item.name} (${item.count} marta)`)
    .join(', ')
}

function correlationText(correlation) {
  if (!correlation) return "korrelyatsiya hisoblanmadi"
  const sign = correlation.r > 0 ? '+' : ''
  const timing =
    correlation.lagMonths === 0
      ? 'bir vaqtda'
      : `${correlation.lagMonths} oy kechikish bilan`
  return `korrelyatsiya r=${sign}${correlation.r.toFixed(2)} (${timing}, ${correlation.overlap} oy)`
}

function sourceLine(dataset) {
  const code = dataset.source?.datasetCode || '1.11.03.0002'
  const fromYear = String(dataset.earliestPeriod || '').slice(0, 4) || '2013'
  const toYear = String(dataset.latestPeriod || '').slice(0, 4) || ''
  const years = toYear ? `${fromYear}–${toYear}` : fromYear
  return `Manba: SIAT STAT (siat.stat.uz/data/1327, ${code}), ${years}.`
}

function buildTargetsPrompt(dataset, analyses, { matchedCount = analyses.length } = {}) {
  const lines = []
  const earliest = dataset.earliestPeriod || analyses[0]?.firstPeriod || ''
  const latest = dataset.latestPeriod || analyses[0]?.lastPeriod || ''
  lines.push(
    `SIAT STAT BOZOR MA'LUMOTLARI (hisoblangan tahlil; manba: siat.stat.uz/data/1327, ma'lumotlar to'plami ${dataset.source?.datasetCode || '1.11.03.0002'}, O'zbekiston Respublikasi Milliy statistika qo'mitasi).`,
  )
  lines.push(
    `Narxlar mahsulot birligiga (1 kg, 1 litr yoki 10 dona) so'mda, birlik har bir mahsulot yonida ko'rsatilgan. Umumiy davr: ${earliest} – ${latest}; oxirgi mavjud oy: ${formatPeriodLabel(latest)}. SIAT ma'lumotlari yangilangan sana: ${dataset.sync?.datasetUpdatedAt || "noma'lum"}.`,
  )
  lines.push(
    "Quyidagi raqamlar bazadagi to'liq oylik SIAT qatorlaridan hisoblandi. Javobda faqat shu raqamlarga tayan; o'zingdan narx, oy yoki foiz to'qima.",
  )

  for (const analysis of analyses) {
    lines.push('')
    lines.push(
      `## SO'RALGAN MAHSULOT: ${analysis.name} (SIAT kodi ${analysis.code}; guruh: ${analysis.groupName}; birlik: ${analysis.unit}; kuzatuv: ${analysis.observations} oy, ${analysis.firstPeriod} – ${analysis.lastPeriod})`,
    )
    const latestRow = analysis.latest
    const latestUnit = unitSuffix(analysis.unit)
    const baseMom = analysis.momBase
      ? `${analysis.momBase.period}, ${formatSom(analysis.momBase.price)}`
      : "oldingi oy yo'q"
    const baseYoy = analysis.yoyBase
      ? `${analysis.yoyBase.period}, ${formatSom(analysis.yoyBase.price)}`
      : "o'tgan yilning shu oyi yo'q"
    lines.push(
      `- Joriy narx (${latestRow.period}): ${formatSom(latestRow.price)}${latestUnit}. O'tgan oyga (${baseMom}) nisbatan: ${formatPct(analysis.momPct)}. O'tgan yilning shu oyiga (${baseYoy}) nisbatan: ${formatPct(analysis.yoyPct)}. So'nggi 12 oy o'rtachasi oldingi 12 oyga nisbatan: ${formatPct(analysis.trend12Pct)}.`,
    )
    if (analysis.seasonal) {
      lines.push(
        `- Mavsumiy indeks (${analysis.seasonal.years} yil, yillik o'rtacha = 0%): ${monthLine(analysis.seasonal.months)}.`,
      )
      lines.push(
        `- Mavsumiy cho'qqi oylari (yillik o'rtachadan yuqori): ${monthPercentList(analysis.seasonal.peakMonths)}. Mavsumiy pasayish oylari (yillik o'rtachadan past): ${monthPercentList(analysis.seasonal.troughMonths)}. Mavsumiy diapazon: ${analysis.seasonal.rangePct.toFixed(1)}%${analysis.seasonal.flat ? ' (kuchsiz mavsumiylik)' : ''}.`,
      )
      lines.push(
        `- Yillik maksimal narx eng ko'p kuzatilgan oylar: ${freqLine(analysis.seasonal.peakFreq)}. Yillik minimal narx eng ko'p kuzatilgan oylar: ${freqLine(analysis.seasonal.troughFreq)}.`,
      )
    }
    if (analysis.recentSeasonal) {
      lines.push(
        `- So'nggi 5 yil mavsumi: cho'qqi ${monthPercentList(analysis.recentSeasonal.peakMonths, 2)}; pasayish ${monthPercentList(analysis.recentSeasonal.troughMonths, 2)}.`,
      )
    }
    lines.push(
      `- Tarixiy diapazon: eng past ${formatSom(analysis.minAll.price)} (${analysis.minAll.period}) – eng yuqori ${formatSom(analysis.maxAll.price)} (${analysis.maxAll.period}). So'nggi 36 oy diapazoni: ${formatSom(analysis.minRecent.price)} (${analysis.minRecent.period}) – ${formatSom(analysis.maxRecent.price)} (${analysis.maxRecent.period}). Uzoq yillar narxida inflyatsiya ta'sirini hisobga oling.`,
    )
    if (analysis.influencers.length) {
      lines.push(
        `- Bog'liq va ta'sir qiluvchi mahsulotlar (${analysis.influencers.length} ta; korrelyatsiya yillik o'sish sur'atlari bo'yicha, sababiy bog'liqlik emas):`,
      )
      for (const influencer of analysis.influencers) {
        const stats = influencer.stats
        const extra = stats
          ? ` Joriy narx ${formatSom(stats.latest.price)} (${stats.latest.period}), yillik o'zgarish ${formatPct(stats.yoyPct)}; mavsumiy cho'qqi: ${monthPercentList(stats.peakMonths, 2)}; pasayish: ${monthPercentList(stats.troughMonths, 2)}.`
          : ''
        lines.push(
          `  * ${influencer.name} (${influencer.code}) — ${influencer.relation}; ${correlationText(influencer.correlation)}.${extra}`,
        )
      }
    } else {
      lines.push(
        "- Bog'liq mahsulotlar: kuchli statistik bog'liqlik aniqlanmadi (bu sababiy bog'liqlik yo'q degani emas).",
      )
    }
  }
  if (matchedCount > analyses.length) {
    lines.push('', `Izoh: savolda yana mahsulot nomi bor, lekin asosiy tahlil birinchi ${analyses.length} tasi uchun berilgan.`)
  }

  lines.push(
    '',
    'MAJBURIY JAVOB TALABLARI:',
    "1. Avval so'ralgan mahsulotning joriy narxi va oxirgi o'zgarishini ayt.",
    "2. Narx qachon cho'qqiga chiqishi (eng qimmat oylar) va qachon pasayishini (eng arzon oylar) aniq oylar va foizlar bilan tushuntir.",
    "3. So'ralgan mahsulotga bog'liq yoki ta'sir qiluvchi mahsulotlarni sanab, ularning dinamikasi va mavsumini qisqa izohla.",
    "4. Amaliy xulosa ber: sotish uchun qulay oylar va arzonroq xarid qilish oylari.",
    "5. Mavsumiylik va korrelyatsiya tarixiy statistik qonuniyat ekanini, kelajak narxi kafolati emasligini bir jumlada eslat. Korrelyatsiyani sababiy bog'liqlik deb ko'rsatma.",
    `6. Manba sifatida "SIAT STAT (siat.stat.uz, ${String(earliest).slice(0, 4)}–${String(latest).slice(0, 4)})" ni ko'rsat.`,
    "7. Javobni o'zbek tilida (lotin yozuvida), 6-12 jumla yoki qisqa bandlar bilan yoz.",
  )
  return lines.join('\n')
}

function buildTargetFallback(dataset, analyses) {
  const blocks = []
  for (const analysis of analyses) {
    const lines = []
    lines.push(
      `📊 ${analysis.name} — SIAT STAT tahlili (${analysis.firstPeriod} – ${analysis.lastPeriod}; oxirgi narx: ${formatPeriodLabel(analysis.latest.period)})`,
    )
    const yoyText = analysis.yoyPct != null ? `, o'tgan yilning shu oyiga nisbatan ${formatPct(analysis.yoyPct)}` : ''
    const momText = analysis.momPct != null ? ` O'tgan oyga nisbatan ${formatPct(analysis.momPct)}${yoyText}.` : ''
    lines.push(
      `Joriy narx: ${formatSom(analysis.latest.price)}${unitSuffix(analysis.unit)}.${momText}${analysis.trend12Pct != null ? ` So'nggi 12 oy o'rtachasi oldingi 12 oyga nisbatan ${formatPct(analysis.trend12Pct)}.` : ''}`,
    )

    if (analysis.seasonal) {
      const seasonal = analysis.seasonal
      const peakText = monthPercentList(seasonal.peakMonths)
      const troughText = monthPercentList(seasonal.troughMonths)
      if (seasonal.flat) {
        lines.push(
          `Mavsumiy tebranish kuchsiz (diapazon ${seasonal.rangePct.toFixed(1)}%): nisbatan yuqori oylar — ${peakText}; past oylar — ${troughText}.`,
        )
      } else {
        lines.push(
          `Mavsumiy cho'qqi: ${peakText} — bu oylarda narx yillik o'rtachadan yuqori bo'lgan.`,
        )
        lines.push(
          `Mavsumiy pasayish: ${troughText} — bu oylarda narx yillik o'rtachadan past bo'lgan (arzonroq xarid uchun qulay oyna).`,
        )
      }
      if (seasonal.peakFreq.length) {
        lines.push(
          `Ko'p yillarda eng yuqori narx ko'proq ${freqLine(seasonal.peakFreq)} oylarida, eng past narx ${freqLine(seasonal.troughFreq)} oylarida kuzatilgan.`,
        )
      }
      if (analysis.recentSeasonal) {
        lines.push(
          `So'nggi 5 yil mavsumi: cho'qqi ${shortMonthNames(analysis.recentSeasonal.peakMonths, 2)} (${signedPct(analysis.recentSeasonal.peakMonths[0]?.indexPct)}), pasayish ${shortMonthNames(analysis.recentSeasonal.troughMonths, 2)} (${signedPct(analysis.recentSeasonal.troughMonths[0]?.indexPct)}).`,
        )
      }
    }

    lines.push(
      `Tarixiy diapazon: ${formatSom(analysis.minAll.price)} (${analysis.minAll.period}) – ${formatSom(analysis.maxAll.price)} (${analysis.maxAll.period}); so'nggi 36 oyda ${formatSom(analysis.minRecent.price)} – ${formatSom(analysis.maxRecent.price)}.`,
    )

    if (analysis.influencers.length) {
      lines.push("Bog'liq va ta'sir qiluvchi mahsulotlar:")
      for (const influencer of analysis.influencers.slice(0, 4)) {
        const stats = influencer.stats
        const corr = influencer.correlation
          ? `; ${correlationText(influencer.correlation)}`
          : ''
        const season = stats
          ? ` Yillik o'zgarish ${formatPct(stats.yoyPct)}; mavsumiy cho'qqi ${shortMonthNames(stats.peakMonths, 2)}, pasayish ${shortMonthNames(stats.troughMonths, 2)}.`
          : ''
        lines.push(`• ${influencer.name} — ${influencer.relation}${corr}.${season}`)
      }
    } else {
      lines.push("Bog'liq mahsulotlar: kuchli statistik bog'liqlik aniqlanmadi.")
    }

    if (analysis.seasonal) {
      const peakNames = analysis.seasonal.peakMonths
        .slice(0, 3)
        .map((item) => item.name)
        .join(', ')
      const troughNames = analysis.seasonal.troughMonths
        .slice(0, 3)
        .map((item) => item.name)
        .join(', ')
      lines.push(
        `Xulosa: tarixiy mavsumiy qonuniyatga ko'ra ${analysis.name} narxi ${peakNames} oylarida cho'qqiga chiqishga, ${troughNames} oylarida pasayishga moyil. Sotish uchun qulay oyna — ${peakNames}; arzonroq xarid qilish uchun — ${troughNames}. Bu o'tmish statistikasi, kelajakdagi narx kafolati emas — joriy talab va taklifni kuzatib turing.`,
      )
    }
    blocks.push(lines.join('\n'))
  }
  blocks.push(sourceLine(dataset))
  return blocks.join('\n\n')
}

function buildOverview(dataset, statsMap) {
  const entries = dataset.products
    .map((product) => ({ product, stats: statsMap.get(product.code) }))
    .filter((item) => item.stats && item.stats.latest)

  const withYoy = entries.filter((item) => item.stats.yoyPct != null)
  const gainers = [...withYoy].sort((a, b) => b.stats.yoyPct - a.stats.yoyPct).slice(0, 5)
  const losers = [...withYoy].sort((a, b) => a.stats.yoyPct - b.stats.yoyPct).slice(0, 5)

  let nextMonth = null
  const latestMatch = /^(\d{4})-(\d{2})$/.exec(String(dataset.latestPeriod || ''))
  if (latestMatch) {
    const year = Number(latestMatch[1])
    const month = Number(latestMatch[2])
    nextMonth = month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 }
  }

  const seasonalNext = nextMonth
    ? entries
        .map((item) => {
          const entry = item.stats.seasonal?.months.find((month) => month.month === nextMonth.month)
          return entry ? { ...item, entry } : null
        })
        .filter(Boolean)
    : []
  const seasonalHigh = [...seasonalNext]
    .sort((a, b) => b.entry.indexPct - a.entry.indexPct)
    .slice(0, 5)
  const seasonalLow = [...seasonalNext]
    .sort((a, b) => a.entry.indexPct - b.entry.indexPct)
    .slice(0, 5)

  const productNames = dataset.products.map((product) => product.name)
  const lines = []
  lines.push(
    `SIAT STAT UMUMIY BOZOR KO'RINISHI (manba: siat.stat.uz/data/1327, to'plam ${dataset.source?.datasetCode || '1.11.03.0002'}).`,
  )
  lines.push(
    `Oxirgi mavjud oy: ${formatPeriodLabel(dataset.latestPeriod)}; bazada ${dataset.products.length} ta mahsulot, davr ${dataset.earliestPeriod} – ${dataset.latestPeriod}. Narxlar mahsulot birligiga (1 kg, 1 litr yoki 10 dona) so'mda.`,
  )
  const priceWithUnit = (item) =>
    `${item.product.name} ${formatPct(item.stats.yoyPct)} (${item.stats.latest.period}: ${formatSom(item.stats.latest.price)}${unitSuffix(item.product.unit)})`
  lines.push(
    `Eng ko'p yillik o'sgan mahsulotlar (o'tgan yilning shu oyiga nisbatan): ${gainers
      .map(priceWithUnit)
      .join('; ')}.`,
  )
  lines.push(
    `Eng ko'p pasaygan mahsulotlar: ${losers.map(priceWithUnit).join('; ')}.`,
  )
  if (nextMonth) {
    const monthName = MONTHS_UZ[nextMonth.month - 1]
    lines.push(
      `Keyingi oy (${monthName}) uchun tarixiy mavsumiy indeks bo'yicha yuqori guruh: ${seasonalHigh
        .map((item) => `${item.product.name} (${signedPct(item.entry.indexPct)})`)
        .join(', ')}.`,
    )
    lines.push(
      `Keyingi oy (${monthName}) uchun tarixiy mavsumiy indeks bo'yicha past guruh: ${seasonalLow
        .map((item) => `${item.product.name} (${signedPct(item.entry.indexPct)})`)
        .join(', ')}.`,
    )
  }
  lines.push(`SIAT bazasidagi mahsulotlar: ${productNames.join(', ')}.`)
  lines.push(
    "Agar savolda aniq mahsulot nomi bo'lmasa, umumiy ko'rinishni ber va qaysi mahsulot narxi qiziqtirishini so'ra. Agar so'ralgan mahsulot ro'yxatda bo'lmasa, SIAT bazasida u bo'yicha ma'lumot yo'qligini ayt va ro'yxatdagi mos mahsulotni taklif qil.",
  )
  const promptContext = lines.join('\n')

  const fallbackLines = []
  fallbackLines.push(
    `📊 SIAT STAT bo'yicha umumiy bozor ko'rinishi (oxirgi ma'lumot: ${formatPeriodLabel(dataset.latestPeriod)}, ${dataset.products.length} mahsulot)`,
  )
  fallbackLines.push(
    `Eng ko'p yillik o'sish: ${gainers
      .slice(0, 3)
      .map((item) => `${item.product.name} ${formatPct(item.stats.yoyPct)}`)
      .join(', ')}.`,
  )
  fallbackLines.push(
    `Eng ko'p yillik pasayish: ${losers
      .slice(0, 3)
      .map((item) => `${item.product.name} ${formatPct(item.stats.yoyPct)}`)
      .join(', ')}.`,
  )
  if (nextMonth) {
    const monthName = MONTHS_UZ[nextMonth.month - 1]
    fallbackLines.push(
      `Keyingi oy (${monthName}) tarixiy mavsumiy cho'qqiga yaqin: ${seasonalHigh
        .slice(0, 3)
        .map((item) => `${item.product.name} (${signedPct(item.entry.indexPct)})`)
        .join(', ')}; pasayishga yaqin: ${seasonalLow
        .slice(0, 3)
        .map((item) => `${item.product.name} (${signedPct(item.entry.indexPct)})`)
        .join(', ')}.`,
    )
  }
  fallbackLines.push(
    `Aniq mahsulot bo'yicha sotish yoki xarid vaqtini bilish uchun mahsulot nomini yozing (masalan: pomidor, olma, bug'doy, kartoshka, mol go'shti, tuxum). SIAT bazasida bor mahsulotlar: ${productNames.join(', ')}.`,
  )
  fallbackLines.push(
    "Mavsumiy indekslar tarixiy statistik qonuniyat bo'lib, kelajak narxi kafolati emas.",
  )
  fallbackLines.push(sourceLine(dataset))
  return { promptContext, fallbackReply: fallbackLines.join('\n') }
}

/**
 * Savolga mos SIAT tahlilini tayyorlaydi.
 * @returns {{ isMarket: boolean, hasTarget: boolean, targetCodes: string[], analyses: object[], promptContext: string, fallbackReply: string, meta: object } | null}
 */
export function buildMarketInsight(message, dataset) {
  if (!message || !dataset?.products?.length) return null
  if (!hasMarketIntent(message)) return null

  const meta = {
    sourceName: 'SIAT STAT',
    sourceUrl: 'https://siat.stat.uz/data/1327/',
    datasetCode: dataset.source?.datasetCode || '1.11.03.0002',
    latestPeriod: dataset.latestPeriod || null,
    earliestPeriod: dataset.earliestPeriod || null,
    datasetUpdatedAt: dataset.sync?.datasetUpdatedAt || null,
    syncedAt: dataset.sync?.syncedAt || null,
  }

  const statsMap = new Map()
  const yoyMaps = new Map()
  for (const product of dataset.products) {
    statsMap.set(product.code, computeProductStats(product))
    yoyMaps.set(product.code, buildYoyMap(product))
  }

  const matches = detectMarketProducts(message, dataset)
  if (matches.length) {
    const targets = matches.slice(0, MAX_TARGETS).map((match) => match.product)
    const analyses = targets
      .map((product) => analyzeWithCaches(product, dataset, statsMap, yoyMaps))
      .filter(Boolean)
    if (analyses.length) {
      return {
        isMarket: true,
        hasTarget: true,
        targetCodes: analyses.map((analysis) => analysis.code),
        analyses,
        promptContext: buildTargetsPrompt(dataset, analyses, { matchedCount: matches.length }),
        fallbackReply: buildTargetFallback(dataset, analyses),
        meta,
      }
    }
  }

  const overview = buildOverview(dataset, statsMap)
  return {
    isMarket: true,
    hasTarget: false,
    targetCodes: [],
    analyses: [],
    promptContext: overview.promptContext,
    fallbackReply: overview.fallbackReply,
    meta,
  }
}

export const MARKET_SYSTEM_RULES = `BOZOR NARXLARI TAHLILI REJIMI (SIAT STAT):
- Sen SIAT STAT rasmiy statistik ma'lumotlari asosida qishloq xo'jaligi mahsulotlarini qachon sotish yoki xarid qilish bo'yicha tahlil berasan.
- Javobda albatta: (1) joriy narx va oxirgi o'zgarishlar; (2) narx qachon cho'qqiga chiqishi — eng qimmat oylar; (3) qachon pasayishi — eng arzon oylar; (4) so'ralgan mahsulotga bog'liq yoki ta'sir qiluvchi mahsulotlar va ularning dinamikasi; (5) amaliy xulosa — sotish va xarid uchun qulay oylar.
- Faqat quyidagi SIAT kontekstidagi raqamlar, oylar va foizlardan foydalan. Kontekstda yo'q raqam yoki oyni taxmin qilib yozma.
- Agar so'ralgan mahsulot SIAT ro'yxatida bo'lmasa, buni aniq ayt va bazadagi mos mahsulotni taklif qil.
- Mavsumiylik va korrelyatsiyani "tarixiy statistik qonuniyat" deb atagin; bu kelajakdagi narx kafolati emasligini va korrelyatsiya sababiy bog'liqlik emasligini bir jumlada eslat.
- Manba sifatida "SIAT STAT (siat.stat.uz, 2013–2026)" ni ko'rsat.
- Javobni faqat o'zbek tilida (lotin yozuvida), aniq raqamlar va oy nomlari bilan yoz.`
