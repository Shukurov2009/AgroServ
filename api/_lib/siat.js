import { query, withTransaction } from './db.js'

export const SIAT_DATASET_ID = '1327'
export const SIAT_PAGE_URL = 'https://siat.stat.uz/data/1327/'
export const SIAT_META_URL =
  'https://api.siat.stat.uz/sdmx/1327/table/download/?download_format=json'
export const SIAT_DATASET_CODE = '1.11.03.0002'
export const SIAT_SOURCE_NAME = 'SIAT STAT'
export const SIAT_DATASET_TITLE = "Bozorlardagi ayrim tovarlarning o'rtacha narxlari dinamikasi"

const ALLOWED_SOURCE_HOST = /(^|\.)siat\.stat\.uz$/i
const PERIOD_KEY_RE = /^(\d{4})[-–][MМ](\d{1,2})$/
const MIN_PRODUCTS = 30
const MIN_PRICES = 3000
const CACHE_TTL_MS = 5 * 60 * 1000
const INSERT_CHUNK = 400

const GROUP_BY_CODE = {
  '001': 'Don va yem-xashak',
  '003': 'Don va yem-xashak',
  '0004': 'Don va yem-xashak',
  '005': 'Don va yem-xashak',
  '006': 'Don va yem-xashak',
  '0008': 'Don va yem-xashak',
  '009': 'Don va yem-xashak',
  '010': 'Don va yem-xashak',
  '011': 'Un va non',
  '0012': 'Un va non',
  '013': 'Un va non',
  '017': "Go'sht, baliq va tuxum",
  '0020': "Go'sht, baliq va tuxum",
  '022': "Go'sht, baliq va tuxum",
  '026': "Go'sht, baliq va tuxum",
  '034': "Go'sht, baliq va tuxum",
  '027': "Sut va yog' mahsulotlari",
  '037': "Sut va yog' mahsulotlari",
  '035': "O'simlik yog'lari",
  '0036': "O'simlik yog'lari",
  '039': 'Mevalar',
  '0040': 'Mevalar',
  '041': 'Mevalar',
  '049': 'Mevalar',
  '053': 'Mevalar',
  '0050': 'Poliz mahsulotlari',
  '0051': 'Poliz mahsulotlari',
  '055': 'Sabzavotlar',
  '057': 'Sabzavotlar',
  '058': 'Sabzavotlar',
  '059': 'Sabzavotlar',
  '0060': 'Sabzavotlar',
  '061': 'Sabzavotlar',
  '063': 'Sabzavotlar',
  '065': 'Sabzavotlar',
  '066': 'Sabzavotlar',
  '069': 'Sabzavotlar',
  '0070': 'Dukkaklilar',
  '071': 'Dukkaklilar',
  '0072': 'Dukkaklilar',
  '073': 'Shakar',
}

function pad2(value) {
  return String(value).padStart(2, '0')
}

function periodString(year, month) {
  return `${year}-${pad2(month)}`
}

function groupForProduct(code) {
  return GROUP_BY_CODE[code] || "Oziq-ovqat mahsulotlari"
}

// Ayrim mahsulotlar 1 kg emas, litr yoki dona bilan o'lchanadi (nomidagi izohga qarab).
const UNIT_OVERRIDES = {
  '027': '1 litr',
  '034': '10 dona',
  '035': '1 litr',
  '0036': '1 litr',
}

export function unitForProduct(code, name = '') {
  if (UNIT_OVERRIDES[code]) return UNIT_OVERRIDES[code]
  const lower = String(name || '').toLowerCase()
  if (/\(1\s*litr\)/.test(lower)) return '1 litr'
  if (/\(10\s*dona\)/.test(lower)) return '10 dona'
  return '1 kg'
}

function readMetadata(metaRows) {
  const out = {}
  if (!Array.isArray(metaRows)) return out
  for (const item of metaRows) {
    const name = String(item?.name_uz || item?.name_en || '').toLowerCase()
    const value = String(item?.value_uz ?? item?.value_en ?? '').trim()
    if (!name || !value) continue
    if (name.includes("so'nggi o'zgartirilgan") || name.includes('last modified')) {
      out.updatedAt = value
    } else if (name.includes("o'lchov birligi") || name.includes('unit')) {
      out.unit = value
    } else if (name.includes('identifikatsiya') || name.includes('identification')) {
      out.datasetCode = value
    } else if (name.includes("to'plami nomi") || name.includes('dataset name')) {
      out.title = value
    }
  }
  return out
}

function parseJsonDate(value) {
  const raw = String(value || '').trim()
  if (!raw) return null
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const parsed = new Date(`${raw}T00:00:00+05:00`)
    return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
  }
  const parsed = new Date(raw)
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString()
}

function parsePeriodKey(key) {
  const match = PERIOD_KEY_RE.exec(String(key || '').trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2])
  if (year < 2000 || year > 2100 || month < 1 || month > 12) return null
  return { year, month }
}

/**
 * SIAT JSON javobini tekshiradi va bazaga yozish uchun toza ko'rinishga keltiradi.
 * Asosiy format: [{ metadata: [...], data: [{ Code, Klassifikator, '2013-М01': 2511, ... }] }]
 * Zaxira format: { data: [{ klass_id, klassifikator, values: [{ year, value }] }] }
 */
export function parseSiatPayload(meta, rawFile) {
  const root = Array.isArray(rawFile) ? rawFile[0] : rawFile
  if (!root || typeof root !== 'object') throw new Error('SIAT javobi noto‘g‘ri formatda')
  const rows = Array.isArray(root.data) ? root.data : Array.isArray(rawFile?.data) ? rawFile.data : null
  if (!rows || !rows.length) throw new Error('SIAT javobida mahsulotlar ro‘yxati topilmadi')

  const metaInfo = readMetadata(root.metadata)
  const datasetUpdatedAt =
    parseJsonDate(meta?.updated_at) || parseJsonDate(metaInfo.updatedAt) || null

  const byCode = new Map()
  rawFileRows(rows).forEach((row, index) => {
    const code = String(row.Code ?? row.klass_id ?? '').trim()
    const name = String(row.Klassifikator ?? row.klassifikator ?? '').trim()
    if (!code || !name) return

    const priceMap = new Map()
    const addPrice = (period, rawValue) => {
      if (!period) return
      const price = Number(rawValue)
      if (!Number.isFinite(price) || price <= 0) return
      priceMap.set(`${period.year}-${period.month}`, {
        year: period.year,
        month: period.month,
        price: Math.round(price * 100) / 100,
      })
    }

    if (Array.isArray(row.values)) {
      for (const item of row.values) {
        const value = Number(item?.value ?? item?.sum ?? item?.price)
        const period = parsePeriodKey(item?.year ?? item?.period ?? item?.date)
        if (Number.isFinite(value) && value > 0) addPrice(period, value)
      }
    } else {
      for (const [key, value] of Object.entries(row)) {
        const period = parsePeriodKey(key)
        if (period) addPrice(period, value)
      }
    }

    if (!priceMap.size) return
    const prices = [...priceMap.values()].sort((a, b) => a.year - b.year || a.month - b.month)
    const existing = byCode.get(code)
    if (existing && existing.prices.length >= prices.length) return

    byCode.set(code, {
      code,
      name,
      nameRu: String(row.Klassifikator_ru ?? '').trim(),
      nameEn: String(row.Klassifikator_en ?? '').trim(),
      groupName: groupForProduct(code),
      unit: unitForProduct(code, name),
      sortOrder: index,
      prices,
    })
  })

  const products = [...byCode.values()].sort((a, b) => a.sortOrder - b.sortOrder)
  const totalPrices = products.reduce((sum, product) => sum + product.prices.length, 0)
  if (products.length < MIN_PRODUCTS) {
    throw new Error(`SIAT javobida mahsulotlar yetarli emas (${products.length} < ${MIN_PRODUCTS})`)
  }
  if (totalPrices < MIN_PRICES) {
    throw new Error(`SIAT javobida narxlar yetarli emas (${totalPrices} < ${MIN_PRICES})`)
  }

  let latest = null
  for (const product of products) {
    const last = product.prices[product.prices.length - 1]
    if (!last) continue
    if (!latest || last.year > latest.year || (last.year === latest.year && last.month > latest.month)) {
      latest = { year: last.year, month: last.month }
    }
  }

  return {
    meta: {
      updatedAt: datasetUpdatedAt,
      datasetCode: metaInfo.datasetCode || SIAT_DATASET_CODE,
      title: metaInfo.title || SIAT_DATASET_TITLE,
      unit: '1 kg',
      unitLabel: metaInfo.unit || "1 kg so'mda",
    },
    products,
    totalPrices,
    latestPeriod: latest ? periodString(latest.year, latest.month) : null,
  }
}

function rawFileRows(rows) {
  return rows.filter((row) => row && typeof row === 'object')
}

async function fetchJson(url, timeoutMs) {
  const response = await fetch(url, {
    redirect: 'follow',
    headers: {
      accept: 'application/json',
      'user-agent': 'AgroServ/1.0 (+https://agroserv-lake.vercel.app; SIAT sync)',
    },
    signal: AbortSignal.timeout(timeoutMs),
  })
  if (!response.ok) {
    throw new Error(`SIAT manbasi ${response.status} status qaytardi`)
  }
  const text = await response.text()
  try {
    return JSON.parse(text)
  } catch {
    throw new Error('SIAT manbasidan noto‘g‘ri JSON keldi')
  }
}

export async function fetchSiatFromSource() {
  const meta = await fetchJson(SIAT_META_URL, 15_000)
  const fileUrl = String(meta?.file || meta?.file_2 || '').trim()
  if (!fileUrl) throw new Error('SIAT meta javobida fayl havolasi topilmadi')
  let parsedUrl
  try {
    parsedUrl = new URL(fileUrl)
  } catch {
    throw new Error('SIAT fayl havolasi noto‘g‘ri')
  }
  if (parsedUrl.protocol !== 'https:' || !ALLOWED_SOURCE_HOST.test(parsedUrl.hostname)) {
    throw new Error('SIAT fayl havolasi ruxsat etilgan manbaga tegishli emas')
  }

  const rawFile = await fetchJson(parsedUrl.toString(), 25_000)
  const parsed = parseSiatPayload(meta, rawFile)
  return {
    ...parsed,
    meta: {
      ...parsed.meta,
      updatedAt: parseJsonDate(meta?.updated_at) || parsed.meta.updatedAt,
      fileUrl: parsedUrl.toString(),
      metaUrl: SIAT_META_URL,
    },
  }
}

function bumpMarketCache() {
  if (globalThis.__agroservMarketCache) globalThis.__agroservMarketCache = null
}

export async function saveSiatDataset(parsed, { triggerSource = 'manual' } = {}) {
  const codes = parsed.products.map((product) => product.code)
  const allPrices = []
  for (const product of parsed.products) {
    for (const price of product.prices) {
      allPrices.push({
        productCode: product.code,
        year: price.year,
        month: price.month,
        price: price.price,
      })
    }
  }

  const summary = await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO market_products
         (code, name, name_ru, name_en, group_name, unit, sort_order, updated_at)
       SELECT code, name, name_ru, name_en, group_name, unit, sort_order, now()
       FROM UNNEST($1::text[], $2::text[], $3::text[], $4::text[], $5::text[], $6::text[], $7::int[])
         AS t(code, name, name_ru, name_en, group_name, unit, sort_order)
       ON CONFLICT (code) DO UPDATE SET
         name = EXCLUDED.name,
         name_ru = EXCLUDED.name_ru,
         name_en = EXCLUDED.name_en,
         group_name = EXCLUDED.group_name,
         unit = EXCLUDED.unit,
         sort_order = EXCLUDED.sort_order,
         updated_at = now()`,
      [
        parsed.products.map((product) => product.code),
        parsed.products.map((product) => product.name),
        parsed.products.map((product) => product.nameRu || ''),
        parsed.products.map((product) => product.nameEn || ''),
        parsed.products.map((product) => product.groupName || groupForProduct(product.code)),
        parsed.products.map((product) => product.unit || '1 kg'),
        parsed.products.map((product) => product.sortOrder ?? 0),
      ],
    )

    await client.query('DELETE FROM market_products WHERE NOT (code = ANY($1::text[]))', [codes])
    await client.query('DELETE FROM market_prices WHERE product_code = ANY($1::text[])', [codes])

    for (let offset = 0; offset < allPrices.length; offset += INSERT_CHUNK) {
      const chunk = allPrices.slice(offset, offset + INSERT_CHUNK)
      const placeholders = chunk
        .map((_, index) => {
          const base = index * 4
          return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4})`
        })
        .join(', ')
      const params = []
      for (const item of chunk) {
        params.push(item.productCode, item.year, item.month, item.price)
      }
      await client.query(
        `INSERT INTO market_prices (product_code, year, month, price) VALUES ${placeholders}`,
        params,
      )
    }

    const run = await client.query(
      `INSERT INTO market_sync_runs
         (source_url, dataset_updated_at, status, product_count, price_count, latest_period, trigger_source)
       VALUES ($1, $2, 'success', $3, $4, $5, $6)
       RETURNING *`,
      [
        SIAT_PAGE_URL,
        parsed.meta.updatedAt || null,
        parsed.products.length,
        allPrices.length,
        parsed.latestPeriod,
        triggerSource,
      ],
    )
    return run.rows[0]
  })

  bumpMarketCache()
  return {
    runId: summary.id,
    productCount: summary.product_count,
    priceCount: summary.price_count,
    latestPeriod: summary.latest_period,
    datasetUpdatedAt: summary.dataset_updated_at ? new Date(summary.dataset_updated_at).toISOString() : null,
    syncedAt: new Date(summary.created_at).toISOString(),
    sourceUrl: SIAT_PAGE_URL,
    triggerSource,
  }
}

export async function syncSiatFromSource({ triggerSource = 'manual' } = {}) {
  try {
    const parsed = await fetchSiatFromSource()
    return await saveSiatDataset(parsed, { triggerSource })
  } catch (error) {
    const message = String(error?.message || error).slice(0, 1000)
    await query(
      `INSERT INTO market_sync_runs (source_url, status, error, trigger_source)
       VALUES ($1, 'failed', $2, $3)`,
      [SIAT_PAGE_URL, message, triggerSource],
    ).catch(() => {})
    throw error
  }
}

function mapSyncRow(row) {
  if (!row) return null
  return {
    id: row.id,
    datasetUpdatedAt: row.dataset_updated_at ? new Date(row.dataset_updated_at).toISOString() : null,
    productCount: Number(row.product_count) || 0,
    priceCount: Number(row.price_count) || 0,
    latestPeriod: row.latest_period || null,
    syncedAt: row.created_at ? new Date(row.created_at).toISOString() : null,
  }
}

export async function getMarketVersion() {
  const { rows } = await query(
    `SELECT id, created_at, price_count
     FROM market_sync_runs
     WHERE status = 'success'
     ORDER BY created_at DESC
     LIMIT 1`,
  )
  const row = rows[0]
  if (!row) return 'empty'
  return `${new Date(row.created_at).getTime()}-${row.id}-${Number(row.price_count) || 0}`
}

export async function getMarketDataset({ force = false } = {}) {
  const cache = globalThis.__agroservMarketCache
  if (!force && cache && cache.expiresAt > Date.now()) return cache.dataset

  const [syncResult, productsResult, pricesResult] = await Promise.all([
    query(
      `SELECT id, dataset_updated_at, product_count, price_count, latest_period, created_at
       FROM market_sync_runs
       WHERE status = 'success'
       ORDER BY created_at DESC
       LIMIT 1`,
    ),
    query(
      `SELECT code, name, name_ru, name_en, group_name, unit, sort_order
       FROM market_products
       ORDER BY sort_order ASC, code ASC`,
    ),
    query(
      `SELECT product_code, year, month, price::float8 AS price
       FROM market_prices
       ORDER BY product_code ASC, year ASC, month ASC`,
    ),
  ])

  const priceMap = new Map()
  const periodKeySet = new Map()
  for (const row of pricesResult.rows) {
    const price = Number(row.price)
    if (!Number.isFinite(price) || price <= 0) continue
    const item = { year: Number(row.year), month: Number(row.month), price }
    if (!priceMap.has(row.product_code)) priceMap.set(row.product_code, [])
    priceMap.get(row.product_code).push(item)
    const period = periodString(item.year, item.month)
    periodKeySet.set(period, item.year * 12 + (item.month - 1))
  }

  const products = productsResult.rows.map((row) => {
    const prices = priceMap.get(row.code) || []
    const first = prices[0] || null
    const latest = prices[prices.length - 1] || null
    return {
      code: row.code,
      name: row.name,
      nameRu: row.name_ru || '',
      nameEn: row.name_en || '',
      groupName: row.group_name || groupForProduct(row.code),
      unit: unitForProduct(row.code, row.name),
      sortOrder: Number(row.sort_order) || 0,
      prices,
      priceCount: prices.length,
      firstPeriod: first ? periodString(first.year, first.month) : null,
      lastPeriod: latest ? periodString(latest.year, latest.month) : null,
      latest: latest ? { year: latest.year, month: latest.month, price: latest.price, period: periodString(latest.year, latest.month) } : null,
    }
  })

  const periods = [...periodKeySet.entries()]
    .sort((a, b) => a[1] - b[1])
    .map(([period]) => period)

  const sync = mapSyncRow(syncResult.rows[0])
  const dataset = {
    source: {
      name: SIAT_SOURCE_NAME,
      pageUrl: SIAT_PAGE_URL,
      datasetCode: SIAT_DATASET_CODE,
      title: SIAT_DATASET_TITLE,
      publisher: "O'zbekiston Respublikasi Milliy statistika qo'mitasi",
      unit: '1 kg',
      currency: "so'm",
      navUrl: SIAT_PAGE_URL,
    },
    sync,
    products,
    periods,
    latestPeriod: periods[periods.length - 1] || sync?.latestPeriod || null,
    earliestPeriod: periods[0] || null,
  }

  globalThis.__agroservMarketCache = { dataset, expiresAt: Date.now() + CACHE_TTL_MS }
  return dataset
}
