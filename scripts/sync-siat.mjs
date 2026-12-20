import { syncSiatFromSource } from '../api/_lib/siat.js'
import { getPool } from '../api/_lib/db.js'

async function main() {
  console.log('SIAT STAT (siat.stat.uz/data/1327) ma’lumotlari yuklanmoqda...')
  const result = await syncSiatFromSource({ triggerSource: 'script' })
  console.log(
    `✓ SIAT sinxronlandi: ${result.productCount} ta mahsulot, ${result.priceCount} ta oylik narx, oxirgi davr ${result.latestPeriod}`,
  )
  console.log(`  Manba: ${result.sourceUrl}`)
  console.log(`  Ma’lumot yangilangan: ${result.datasetUpdatedAt || 'noma’lum'}`)

  const check = await getPool().query(
    `SELECT
       (SELECT count(*)::int FROM market_products) AS products,
       (SELECT count(*)::int FROM market_prices) AS prices,
       (SELECT min(year)::int FROM market_prices) AS first_year,
       (SELECT max(year)::int FROM market_prices) AS last_year`,
  )
  console.log('  Bazadagi holat:', check.rows[0])
}

main()
  .catch((error) => {
    console.error('SIAT sinxronlash xatosi:', error.message)
    process.exitCode = 1
  })
  .finally(() => getPool().end())
