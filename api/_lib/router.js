import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { PLANS, SELF_ROLES, canSellProducts, canOfferServices, ROLE_DEFAULT_SERVICE_TYPE, regionDistanceKm } from '../../src/lib/constants.js'
import { getVideoEmbed } from '../../src/lib/format.js'
import { query, withTransaction } from './db.js'
import {
  HttpError,
  ok,
  send,
  fail,
  readBody,
  getPath,
  getIp,
  rateLimit,
  assertSameOrigin,
  parseCookies,
  handleError,
} from './http.js'
import {
  hashPassword,
  verifyPassword,
  createSession,
  getAuthUser,
  destroySession,
  verifyGoogleCredential,
} from './auth.js'
import {
  toUser,
  toPublicUser,
  toProduct,
  toService,
  toJob,
  toApplication,
  toVideo,
  toOrder,
  toTransaction,
  toPayment,
  toWithdrawal,
  toMessage,
  toCard,
  toReview,
  toBatch,
  toWalletTransfer,
  settingsFromRows,
} from './serialize.js'
import {
  validatePromo,
  consumePromo,
  releasePromo,
  creditOrderSellers,
  completeOrderPaymentEffects,
  reverseAdminCommission,
  groupBySeller,
  sellerIncome,
  sellerFee,
  applyPaidPayment,
} from './payments.js'
import { emailConfigured, sendEmail, passwordResetEmail } from './email.js'
import { generateAiReply, AI_UNAVAILABLE } from './ai.js'
import { getMarketDataset, getMarketVersion, syncSiatFromSource } from './siat.js'
import { analyzeProduct, hasMarketIntent } from './marketAnalysis.js'
import { issueOtp, consumeOtp } from './otp.js'
import { normalizePhone, isValidUzPhone, smsConfigured } from './sms.js'
import { cardVerifyConfigured, cardVerifyProvider, luhnValid, verifyCardPhone } from './cardVerify.js'
import {
  paylovCheckPhoneMatch,
  paylovConfigured,
  paylovConfirmUserCard,
  paylovCreateUserCard,
  paylovTestConnection,
} from './paylov.js'
import {
  assignOrderToCourier,
  assignPendingOrders,
  markBatchFull,
  markBatchDelivered,
  payBatch,
  recalcBatch,
  orderPayout,
} from './couriers.js'

const DEFAULT_SETTINGS = {
  siteName: 'AgroServ',
  supportPhone: '+998 71 200 00 00',
  supportEmail: 'salom@agroserv.uz',
  telegram: '@agroserv_uz',
  adminTelegram: '@utkrvc09',
  commissionRate: 5,
  featuredPrice: 25000,
  deliveryFee: 20000,
  freeDeliveryFrom: 1000000,
  deliveryBasePay: 10000,
  deliveryRatePerKm: 1500,
  workingHours: 'Dushanba-Shanba, 09:00-19:00',
  manualPaymentNote:
    "To'lovni quyidagi kartaga o'tkazing va to'lov cheki/izohini buyurtma raqami bilan yuboring. Admin tasdiqlagach buyurtma faollashadi.",
  smsEmail: '',
  smsPassword: '',
  smsFrom: '4546',
  cardVerifyUrl: '',
  cardVerifyKey: '',
  paylovBaseUrl: 'https://gw.paylov.uz',
  paylovConsumerKey: '',
  paylovConsumerSecret: '',
  paylovUsername: '',
  paylovPassword: '',
  paylovProxyUrl: '',
}

const ORDER_STATUSES = ['pending', 'paid', 'processing', 'shipped', 'completed', 'cancelled']
const PRODUCT_STATUSES = ['active', 'paused', 'hidden', 'sold', 'blocked']
const MAX_WITHDRAWAL = 100_000_000

// O'g'it savdosi platformadan olib tashlangan: eski e'lonlar ham sotilmaydi.
const CATEGORY_REMOVED_MESSAGE = "O'g'it savdosi platformadan olib tashlangan. Boshqa agro mahsulot kategoriyasini tanlang."
function normalizeProductCategory(value) {
  return String(value || '')
    .toLowerCase()
    .replace(/[‘’ʻ`´']/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '')
    .trim()
}
function isRemovedProductCategory(value) {
  const normalized = normalizeProductCategory(value)
  if (!normalized) return false
  return (
    normalized === 'ogit' ||
    normalized === 'ogitlar' ||
    normalized === 'mineralogit' ||
    normalized === 'mineralogitlar' ||
    normalized.startsWith('fertiliz') ||
    normalized === 'удобрение' ||
    normalized === 'удобрения' ||
    normalized === 'минеральныеудобрения'
  )
}

function normalizeEmail(value) {
  return String(value || '').trim().toLowerCase()
}

function clean(value, max = 500) {
  return String(value ?? '').trim().slice(0, max)
}

function isEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function isUuid(value) {
  return UUID_RE.test(String(value || ''))
}

function maskEmailAddress(value) {
  const [local, domain] = String(value || '').split('@')
  if (!local || !domain) return ''
  const visible = local.slice(0, Math.min(2, local.length))
  const hidden = '•'.repeat(Math.max(3, Math.min(6, local.length - visible.length)))
  return `${visible}${hidden}@${domain}`
}

function maskPhoneNumber(value) {
  const digits = String(value || '').replace(/\D/g, '')
  if (digits.length < 4) return ''
  return `+${digits.slice(0, 3)} ••• ••• ${digits.slice(-2)}`
}

function escapeLike(value) {
  return String(value || '').replace(/[\\%_]/g, '\\$&')
}

function planForRow() {
  return PLANS.free
}

function publicSettings(settings, { admin = false } = {}) {
  const {
    aiApiKey,
    smsPassword: _smsPassword,
    smsEmail,
    cardVerifyKey: _cardVerifyKey,
    cardVerifyUrl,
    paylovConsumerKey: _paylovConsumerKey,
    paylovConsumerSecret: _paylovConsumerSecret,
    paylovUsername: _paylovUsername,
    paylovPassword: _paylovPassword,
    paylovProxyUrl: _paylovProxyUrl,
    paylovBaseUrl,
    smsFrom,
    ...rest
  } = settings
  return {
    ...rest,
    ...(admin ? { smsEmail, cardVerifyUrl, paylovBaseUrl, smsFrom } : {}),
    aiKeyConfigured: Boolean(aiApiKey),
    aiEnvConfigured: Boolean(
      process.env.GEMINI_API_KEY ||
        process.env.GROQ_API_KEY ||
        process.env.OPENROUTER_API_KEY ||
        process.env.OPENAI_API_KEY ||
        process.env.LLM7_API_KEY ||
        process.env.POLLINATIONS_API_KEY,
    ),
    smsConfigured: smsConfigured(settings),
    cardVerifyConfigured: cardVerifyConfigured(settings),
    cardVerifyProvider: cardVerifyProvider(settings),
    paylovConfigured: paylovConfigured(settings),
  }
}

async function loadSettings(client = null, { withSecrets = false } = {}) {
  const runner = client ? client.query.bind(client) : query
  const { rows } = await runner('SELECT key, value FROM settings')
  const settings = { ...DEFAULT_SETTINGS, ...settingsFromRows(rows) }
  return withSecrets ? settings : publicSettings(settings)
}

function providersConfig() {
  return {
    manual: true,
    wallet: true,
    cash: true,
    payme: Boolean(process.env.PAYME_MERCHANT_ID && process.env.PAYME_KEY),
    click: Boolean(
      process.env.CLICK_SERVICE_ID && process.env.CLICK_MERCHANT_ID && process.env.CLICK_SECRET_KEY,
    ),
  }
}

function integrationsConfig() {
  return {
    google: Boolean(process.env.GOOGLE_CLIENT_ID),
    email: emailConfigured(),
  }
}

function providerRedirect(provider, payment) {
  const appUrl = process.env.APP_URL || ''
  if (provider === 'payme') {
    const merchantId = process.env.PAYME_MERCHANT_ID
    if (!merchantId) return null
    const raw = `m=${merchantId};ac=${payment.id};a=${Number(payment.amount) * 100};l=uz`
    return `https://checkout.paycom.uz/${Buffer.from(raw).toString('base64')}`
  }
  if (provider === 'click') {
    const serviceId = process.env.CLICK_SERVICE_ID
    const merchantId = process.env.CLICK_MERCHANT_ID
    if (!serviceId || !merchantId) return null
    const params = new URLSearchParams({
      service_id: serviceId,
      merchant_id: merchantId,
      amount: String(Number(payment.amount)),
      transaction_param: payment.id,
      return_url: `${appUrl}/kabinet`,
    })
    return `https://my.click.uz/services/pay?${params.toString()}`
  }
  return null
}

async function nextOrderNumber(client) {
  const { rows } = await client.query("SELECT nextval('order_number_seq') AS n")
  return `AG-${new Date().getFullYear()}-${String(rows[0].n).padStart(4, '0')}`
}

async function createPaymentRow(client, { userId, purpose, reference, amount, provider, meta = {} }) {
  const { rows } = await client.query(
    `INSERT INTO payments (user_id, purpose, reference, amount, provider, status, meta)
     VALUES ($1,$2,$3,$4,$5,'pending',$6::jsonb) RETURNING *`,
    [userId, purpose, reference || null, amount, provider, JSON.stringify(meta)],
  )
  return rows[0]
}

async function getOrderWithBuyer(client, id) {
  const { rows } = await client.query(
    `SELECT o.*, b.name AS buyer_name FROM orders o JOIN users b ON b.id = o.buyer_id WHERE o.id = $1`,
    [id],
  )
  return rows[0]
}

function publicPayment(payment) {
  if (!payment) return null
  return {
    ...toPayment(payment),
    redirectUrl: providerRedirect(payment.provider, payment),
  }
}

async function bootstrap(ctx) {
  const user = ctx.user
  const admin = user?.role === 'admin'

  const [
    settingsRows,
    productsResult,
    servicesResult,
    jobsResult,
    videosResult,
    reviewsResult,
    usersResult,
    cardsResult,
    publicStatsResult,
  ] = await Promise.all([
    query('SELECT key, value FROM settings'),
    admin
      ? query(
          `SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.verified AS seller_verified
           FROM products p JOIN users u ON u.id = p.seller_id ORDER BY p.created_at DESC`,
        )
      : query(
          `SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.verified AS seller_verified
           FROM products p JOIN users u ON u.id = p.seller_id
           WHERE (p.status = 'active' OR p.seller_id = $1)
             AND (p.category <> 'ogit' OR p.seller_id = $1)
           ORDER BY p.created_at DESC`,
          [user?.id || null],
        ),
    admin
      ? query('SELECT * FROM services ORDER BY created_at DESC')
      : query(
          `SELECT * FROM services WHERE status = 'active' OR user_id = $1 ORDER BY created_at DESC`,
          [user?.id || null],
        ),
    admin
      ? query('SELECT * FROM jobs ORDER BY created_at DESC')
      : query(
          `SELECT * FROM jobs WHERE status = 'active' OR user_id = $1 ORDER BY created_at DESC`,
          [user?.id || null],
        ),
    query("SELECT * FROM videos WHERE status = 'active' ORDER BY created_at DESC"),
    query('SELECT r.*, u.name AS user_name FROM reviews r JOIN users u ON u.id = r.user_id ORDER BY r.created_at DESC'),
    admin
      ? query('SELECT * FROM users ORDER BY created_at DESC')
      : query(
          `SELECT id, name, region, role, plan, verified, avatar_url, avatar, bio, created_at
           FROM users ORDER BY created_at DESC LIMIT 1000`,
        ),
    admin
      ? query('SELECT * FROM payment_cards ORDER BY created_at DESC')
      : query('SELECT * FROM payment_cards WHERE active = true ORDER BY created_at DESC'),
    query(`SELECT
      (SELECT count(*) FROM users)::int AS users,
      (SELECT count(*) FROM orders)::int AS orders,
      (SELECT coalesce(sum(total),0) FROM orders WHERE status <> 'cancelled')::bigint AS gross_sales,
      (SELECT coalesce(sum(commission_amount),0) FROM orders WHERE status <> 'cancelled')::bigint AS commission`),
  ])

  if (user && (admin || user.role === 'delivery')) {
    const liveSettings = { ...DEFAULT_SETTINGS, ...settingsFromRows(settingsRows.rows) }
    await withTransaction((client) => assignPendingOrders(client, liveSettings))
  }

  let orders = []
  let transactions = []
  let cart = []
  let favorites = []
  let applications = []
  let messages = []
  let subscribers = []
  let payments = []
  let promoCodes = []
  let passwordResets = []
  let withdrawals = []
  let walletTransfers = []
  let courierBatches = []
  let aiCount = 0

  if (user) {
    const [
      ordersResult,
      transactionsResult,
      cartResult,
      favoritesResult,
      applicationsResult,
      aiResult,
      withdrawalsResult,
      walletTransfersResult,
      paymentsResult,
      courierBatchesResult,
    ] = await Promise.all([
        admin
          ? query(
              `SELECT o.*, b.name AS buyer_name FROM orders o JOIN users b ON b.id = o.buyer_id
               ORDER BY o.created_at DESC`,
            )
          : user.role === 'delivery'
            ? query(
                `SELECT o.*, b.name AS buyer_name FROM orders o JOIN users b ON b.id = o.buyer_id
                 WHERE o.buyer_id = $1 OR o.courier_id = $1
                 ORDER BY o.created_at DESC`,
                [user.id],
              )
            : query(
                `SELECT o.*, b.name AS buyer_name FROM orders o JOIN users b ON b.id = o.buyer_id
                 WHERE o.buyer_id = $1 OR o.seller_id = $1 OR $1 = ANY(o.seller_ids)
                 ORDER BY o.created_at DESC`,
                [user.id],
              ),
        admin
          ? query('SELECT * FROM transactions ORDER BY created_at DESC')
          : query('SELECT * FROM transactions WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
        query('SELECT product_id, qty FROM cart_items WHERE user_id = $1 ORDER BY created_at', [user.id]),
        query('SELECT product_id FROM favorites WHERE user_id = $1', [user.id]),
        admin
          ? query('SELECT * FROM applications ORDER BY created_at DESC')
          : query('SELECT * FROM applications WHERE user_id = $1 ORDER BY created_at DESC', [user.id]),
        query('SELECT count FROM ai_usage WHERE user_id = $1 AND day = CURRENT_DATE', [user.id]),
        admin
          ? query(
              `SELECT w.*, u.name AS user_name FROM withdrawals w JOIN users u ON u.id = w.user_id
               ORDER BY w.created_at DESC`,
            )
          : query(
              `SELECT w.*, u.name AS user_name FROM withdrawals w JOIN users u ON u.id = w.user_id
               WHERE w.user_id = $1 ORDER BY w.created_at DESC`,
              [user.id],
            ),
        admin
          ? query(
              `SELECT t.*, s.name AS sender_name, r.name AS recipient_name FROM wallet_transfers t
               JOIN users s ON s.id = t.sender_id JOIN users r ON r.id = t.recipient_id
               ORDER BY t.created_at DESC LIMIT 500`,
            )
          : query(
              `SELECT t.*, s.name AS sender_name, r.name AS recipient_name FROM wallet_transfers t
               JOIN users s ON s.id = t.sender_id JOIN users r ON r.id = t.recipient_id
               WHERE t.sender_id = $1 OR t.recipient_id = $1
               ORDER BY t.created_at DESC LIMIT 200`,
              [user.id],
            ),
        admin
          ? query(
              `SELECT p.*, u.name AS user_name FROM payments p JOIN users u ON u.id = p.user_id
               ORDER BY p.created_at DESC`,
            )
          : query(
              `SELECT p.*, u.name AS user_name FROM payments p JOIN users u ON u.id = p.user_id
               WHERE p.user_id = $1 ORDER BY p.created_at DESC LIMIT 200`,
              [user.id],
            ),
        admin
          ? query(
              `SELECT b.*, u.name AS courier_name FROM courier_batches b
               JOIN users u ON u.id = b.courier_id ORDER BY b.created_at DESC`,
            )
          : user.role === 'delivery'
            ? query(
                `SELECT b.*, u.name AS courier_name FROM courier_batches b
                 JOIN users u ON u.id = b.courier_id
                 WHERE b.courier_id = $1 ORDER BY b.created_at DESC`,
                [user.id],
              )
            : Promise.resolve({ rows: [] }),
      ])
    orders = ordersResult.rows
    transactions = transactionsResult.rows
    cart = cartResult.rows
    favorites = favoritesResult.rows
    applications = applicationsResult.rows
    withdrawals = withdrawalsResult.rows
    walletTransfers = walletTransfersResult.rows
    payments = paymentsResult.rows
    courierBatches = courierBatchesResult.rows
    aiCount = aiResult.rows[0]?.count || 0

    if (admin) {
      const [messagesResult, subscribersResult, promosResult, resetsResult] = await Promise.all([
        query('SELECT * FROM messages ORDER BY created_at DESC'),
        query('SELECT email, created_at FROM subscribers ORDER BY created_at DESC'),
        query('SELECT * FROM promo_codes ORDER BY code'),
        query('SELECT * FROM password_resets ORDER BY created_at DESC'),
      ])
      messages = messagesResult.rows
      subscribers = subscribersResult.rows.map((row) => row.email)
      promoCodes = promosResult.rows
      passwordResets = resetsResult.rows
    }
  }

  const walletTypes = new Set([
    'topup',
    'purchase',
    'earning',
    'refund',
    'refund_deduction',
    'subscription',
    'feature',
    'admin_adjust',
    'withdrawal',
    'withdrawal_refund',
    'withdrawal_commission',
    'delivery_payout',
    'commission_deduction',
    'commission',
    'commission_refund',
    'transfer_in',
    'transfer_out',
  ])

  return {
    settings: publicSettings({ ...DEFAULT_SETTINGS, ...settingsFromRows(settingsRows.rows) }, { admin }),
    products: productsResult.rows.map(toProduct),
    services: servicesResult.rows.map(toService),
    jobs: jobsResult.rows.map(toJob),
    videos: videosResult.rows.map(toVideo),
    reviews: reviewsResult.rows.map(toReview),
    users: usersResult.rows.map((row) => (admin ? toUser(row, { admin: true }) : toPublicUser(row))),
    currentUser: user ? toUser(user, { self: true }) : null,
    cart: cart.map((row) => ({ productId: row.product_id, qty: row.qty })),
    favoriteIds: favorites.map((row) => row.product_id),
    orders: orders.map(toOrder),
    transactions: transactions.map(toTransaction),
    withdrawals: withdrawals.map(toWithdrawal),
    walletTransfers: walletTransfers.map(toWalletTransfer),
    courierBatches: courierBatches.map(toBatch),
    walletTx: transactions
      .filter((row) => walletTypes.has(row.type))
      .map((row) => ({
        id: row.id,
        userId: row.user_id,
        amount: Number(row.amount),
        type: row.type,
        status: row.status || 'completed',
        description: row.description || '',
        createdAt: new Date(row.created_at).toISOString(),
      })),
    applications: applications.map(toApplication),
    messages: messages.map(toMessage),
    cards: cardsResult.rows.map(toCard),
    subscribers,
    payments: payments.map(toPayment),
    promoCodes: promoCodes.map((row) => ({
      code: row.code,
      type: row.type,
      value: Number(row.value),
      maxDiscount: row.max_discount == null ? null : Number(row.max_discount),
      minTotal: Number(row.min_total || 0),
      scope: row.scope,
      description: row.description || '',
      maxUses: row.max_uses,
      uses: row.uses,
      active: Boolean(row.active),
      expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    })),
    passwordResets: passwordResets.map((row) => ({
      id: row.id,
      userId: row.user_id,
      email: row.email,
      status: row.status,
      note: row.note || '',
      createdAt: new Date(row.created_at).toISOString(),
      resolvedAt: row.resolved_at ? new Date(row.resolved_at).toISOString() : null,
    })),
    aiUsage: user ? { date: new Date().toISOString().slice(0, 10), count: aiCount } : null,
    stats: {
      users: publicStatsResult.rows[0].users,
      orders: publicStatsResult.rows[0].orders,
      grossSales: Number(publicStatsResult.rows[0].gross_sales),
      commission: Number(publicStatsResult.rows[0].commission),
    },
    providers: providersConfig(),
    integrations: integrationsConfig(),
  }
}

async function register(ctx) {
  const body = await readBody(ctx.req)
  rateLimit(`register:${getIp(ctx.req)}`, 10, 60 * 60 * 1000)
  const name = clean(body.name, 80)
  const email = normalizeEmail(body.email)
  const password = String(body.password || '')
  const role = String(body.role || '')
  if (name.length < 2) throw new HttpError(400, "Ismni to'liq kiriting", 'BAD_NAME')
  if (!isEmail(email)) throw new HttpError(400, "Email manzil noto'g'ri", 'BAD_EMAIL')
  if (password.length < 8) throw new HttpError(400, "Parol kamida 8 ta belgidan iborat bo'lsin", 'BAD_PASSWORD')
  if (!SELF_ROLES.includes(role)) throw new HttpError(400, 'Rolni tanlang', 'BAD_ROLE')

  const existing = await query('SELECT id FROM users WHERE email = $1', [email])
  if (existing.rowCount > 0) throw new HttpError(409, "Bu email allaqachon ro'yxatdan o'tgan", 'EMAIL_TAKEN')

  const hash = await hashPassword(password)
  const { rows } = await query(
    `INSERT INTO users (name, email, phone, region, role, password_hash, plan, verified, status)
     VALUES ($1,$2,$3,$4,$5,$6,'free',false,'active') RETURNING *`,
    [name, email, clean(body.phone, 40), clean(body.region, 80) || 'Toshkent', role, hash],
  )
  await createSession(ctx.req, ctx.res, rows[0].id)
  return { user: toUser(rows[0], { self: true }) }
}

async function login(ctx) {
  const body = await readBody(ctx.req)
  const email = normalizeEmail(body.email)
  const password = String(body.password || '')
  rateLimit(`login:${getIp(ctx.req)}:${email}`, 10, 15 * 60 * 1000)
  if (!isEmail(email) || !password) throw new HttpError(400, "Email va parolni kiriting", 'BAD_CREDENTIALS')

  const { rows } = await query('SELECT * FROM users WHERE email = $1 LIMIT 1', [email])
  const user = rows[0]
  if (!user) throw new HttpError(401, "Email yoki parol noto'g'ri", 'BAD_CREDENTIALS')
  if (user.status === 'blocked') throw new HttpError(403, 'Hisobingiz bloklangan', 'BLOCKED')
  if (!user.password_hash) {
    throw new HttpError(400, "Bu hisob Google orqali yaratilgan. Google bilan kiring.", 'GOOGLE_ACCOUNT')
  }
  const valid = await verifyPassword(password, user.password_hash)
  if (!valid) throw new HttpError(401, "Email yoki parol noto'g'ri", 'BAD_CREDENTIALS')

  await createSession(ctx.req, ctx.res, user.id)
  return { user: toUser(user, { self: true }) }
}

async function googleAuth(ctx) {
  const body = await readBody(ctx.req)
  rateLimit(`google:${getIp(ctx.req)}`, 20, 15 * 60 * 1000)
  const profile = await verifyGoogleCredential(body.credential)
  const role = String(body.role || '')

  const existing = await query(
    'SELECT * FROM users WHERE google_id = $1 OR email = $2 ORDER BY (google_id = $1) DESC LIMIT 1',
    [profile.sub, profile.email],
  )
  let user = existing.rows[0]

  if (!user) {
    if (!SELF_ROLES.includes(role)) {
      throw new HttpError(409, "Google hisobi topilmadi. Rolni tanlab ro'yxatdan o'ting.", 'NO_ACCOUNT', {
        needsRole: true,
        profile: { email: profile.email, name: profile.name, picture: profile.picture },
      })
    }
    const inserted = await query(
      `INSERT INTO users (name, email, role, google_id, avatar_url, plan, verified, status)
       VALUES ($1,$2,$3,$4,$5,'free',true,'active') RETURNING *`,
      [profile.name, profile.email, role, profile.sub, profile.picture],
    )
    user = inserted.rows[0]
  } else {
    if (user.status === 'blocked') throw new HttpError(403, 'Hisobingiz bloklangan', 'BLOCKED')
    if (!user.google_id) {
      const updated = await query(
        `UPDATE users SET google_id = $1,
           avatar_url = COALESCE(avatar_url, $2), verified = true, updated_at = now()
         WHERE id = $3 RETURNING *`,
        [profile.sub, profile.picture, user.id],
      )
      user = updated.rows[0]
    }
  }

  await createSession(ctx.req, ctx.res, user.id)
  return { user: toUser(user, { self: true }) }
}

async function forgotPassword(ctx) {
  const body = await readBody(ctx.req)
  const email = normalizeEmail(body.email)
  rateLimit(`forgot:${getIp(ctx.req)}`, 5, 60 * 60 * 1000)
  if (!isEmail(email)) throw new HttpError(400, "Email manzil noto'g'ri", 'BAD_EMAIL')

  const emailEnabled = emailConfigured()
  const { rows } = await query('SELECT id, name FROM users WHERE email = $1', [email])

  if (rows[0]) {
    const user = rows[0]

    if (emailEnabled) {
      const recent = await query(
        `SELECT id FROM password_resets
         WHERE user_id = $1 AND status = 'pending' AND token_hash IS NOT NULL
           AND created_at > now() - interval '2 minutes'`,
        [user.id],
      )

      if (recent.rowCount === 0) {
        const token = randomBytes(32).toString('base64url')
        const tokenHash = createHash('sha256').update(token).digest('hex')
        const appUrl = (process.env.APP_URL || 'https://agroserv-lake.vercel.app').replace(/\/+$/, '')
        const resetUrl = `${appUrl}/parolni-tiklash?token=${encodeURIComponent(token)}`

        await query(
          `UPDATE password_resets SET status = 'rejected', resolved_at = now()
           WHERE user_id = $1 AND status = 'pending'`,
          [user.id],
        )
        await query(
          `INSERT INTO password_resets (user_id, email, status, token_hash, expires_at, note)
           VALUES ($1, $2, 'pending', $3, now() + interval '30 minutes', 'email')`,
          [user.id, email, tokenHash],
        )

        const mail = passwordResetEmail({ name: user.name, url: resetUrl })
        const result = await sendEmail({
          to: email,
          subject: "AgroServ: parolni tiklash havolasi",
          text: mail.text,
          html: mail.html,
        })

        if (!result.sent) {
          console.error('Parol tiklash emaili yuborilmadi:', result.reason)
          await query(
            `UPDATE password_resets SET note = 'email-failed'
             WHERE token_hash = $1 AND status = 'pending'`,
            [tokenHash],
          )
        }
      }
    } else {
      const recent = await query(
        `SELECT id FROM password_resets
         WHERE email = $1 AND status = 'pending' AND created_at > now() - interval '10 minutes'`,
        [email],
      )
      if (recent.rowCount === 0) {
        await query('INSERT INTO password_resets (user_id, email) VALUES ($1,$2)', [user.id, email])
      }
    }
  }

  return {
    delivery: emailEnabled ? 'email' : 'admin',
    message: emailEnabled
      ? "Agar bu email ro'yxatdan o'tgan bo'lsa, parolni tiklash havolasi yuborildi. Havola 30 daqiqa amal qiladi."
      : "Agar bu email ro'yxatdan o'tgan bo'lsa, administrator parolni tiklash so'rovini ko'radi va siz bilan bog'lanadi.",
  }
}

async function confirmPasswordReset(ctx) {
  const body = await readBody(ctx.req)
  const token = String(body.token || '').trim()
  const password = String(body.password || '')
  rateLimit(`reset-confirm:${getIp(ctx.req)}`, 20, 60 * 60 * 1000)

  if (!token || token.length < 20) {
    throw new HttpError(400, "Havola yaroqsiz yoki muddati o'tgan", 'BAD_TOKEN')
  }
  if (password.length < 8) {
    throw new HttpError(400, "Yangi parol kamida 8 ta belgidan iborat bo'lsin", 'BAD_PASSWORD')
  }

  const tokenHash = createHash('sha256').update(token).digest('hex')
  const { rows } = await query(
    `SELECT * FROM password_resets
     WHERE token_hash = $1 AND status = 'pending' AND expires_at > now()
     ORDER BY created_at DESC LIMIT 1`,
    [tokenHash],
  )
  const reset = rows[0]
  if (!reset) throw new HttpError(400, "Havola yaroqsiz yoki muddati o'tgan", 'BAD_TOKEN')

  const hash = await hashPassword(password)
  await withTransaction(async (client) => {
    const updated = await client.query(
      `UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2 RETURNING id`,
      [hash, reset.user_id],
    )
    if (updated.rowCount === 0) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
    await client.query(
      `UPDATE password_resets
       SET status = 'resolved', resolved_at = now(), used_at = now()
       WHERE id = $1`,
      [reset.id],
    )
    await client.query('DELETE FROM sessions WHERE user_id = $1', [reset.user_id])
  })

  return { message: "Parol yangilandi. Endi yangi parol bilan kirishingiz mumkin." }
}

async function changePassword(ctx) {
  const body = await readBody(ctx.req)
  const currentPassword = String(body.currentPassword || '')
  const newPassword = String(body.newPassword || '')
  if (newPassword.length < 8) {
    throw new HttpError(400, "Yangi parol kamida 8 ta belgidan iborat bo'lsin", 'BAD_PASSWORD')
  }
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [ctx.user.id])
  const user = rows[0]
  if (!user) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
  if (user.password_hash) {
    const valid = await verifyPassword(currentPassword, user.password_hash)
    if (!valid) throw new HttpError(400, "Joriy parol noto'g'ri", 'BAD_CURRENT_PASSWORD')
  }
  const hash = await hashPassword(newPassword)
  await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [hash, user.id])
  return { message: user.password_hash ? "Parol o'zgartirildi" : "Parol o'rnatildi" }
}

async function updateProfile(ctx) {
  const body = await readBody(ctx.req)
  const fields = {}
  if (body.name !== undefined) {
    const name = clean(body.name, 80)
    if (name.length < 2) throw new HttpError(400, 'Ism juda qisqa', 'BAD_NAME')
    fields.name = name
  }
  if (body.phone !== undefined) fields.phone = clean(body.phone, 40)
  if (body.region !== undefined) fields.region = clean(body.region, 80)
  if (body.bio !== undefined) fields.bio = clean(body.bio, 500)
  if (body.avatar !== undefined) fields.avatar = clean(body.avatar, 16)
  const keys = Object.keys(fields)
  if (!keys.length) return { user: toUser(ctx.user, { self: true }) }
  const sets = keys.map((key, index) => `${key} = $${index + 1}`)
  const values = keys.map((key) => fields[key])
  values.push(ctx.user.id)
  const { rows } = await query(
    `UPDATE users SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING *`,
    values,
  )
  return { user: toUser(rows[0], { self: true }) }
}

async function setSelfRole(ctx) {
  const body = await readBody(ctx.req)
  const role = String(body.role || '')
  if (ctx.user.role === 'admin') {
    throw new HttpError(400, "Administrator roli faqat admin panel orqali o'zgartiriladi", 'ADMIN_ROLE')
  }
  if (!SELF_ROLES.includes(role)) throw new HttpError(400, "Bu rolni tanlash mumkin emas", 'BAD_ROLE')
  const { rows } = await query(
    'UPDATE users SET role = $1, updated_at = now() WHERE id = $2 RETURNING *',
    [role, ctx.user.id],
  )
  return { user: toUser(rows[0], { self: true }) }
}

async function addToCart(ctx) {
  const body = await readBody(ctx.req)
  const productId = clean(body.productId, 60)
  const qty = Math.max(1, Math.floor(Number(body.qty) || 1))
  const { rows } = await query(
    `SELECT p.*, u.name AS seller_name FROM products p JOIN users u ON u.id = p.seller_id
     WHERE p.id = $1 AND p.status = 'active'`,
    [productId],
  )
  const product = rows[0]
  if (!product) throw new HttpError(404, 'Mahsulot topilmadi', 'PRODUCT_NOT_FOUND')
  if (isRemovedProductCategory(product.category)) {
    throw new HttpError(400, CATEGORY_REMOVED_MESSAGE, 'CATEGORY_REMOVED')
  }
  if (product.seller_id === ctx.user.id) {
    throw new HttpError(400, "O'z mahsulotingizni savatga qo'sha olmaysiz", 'OWN_PRODUCT')
  }
  if (product.stock <= 0) throw new HttpError(400, 'Mahsulot tugagan', 'OUT_OF_STOCK')
  const existing = await query('SELECT qty FROM cart_items WHERE user_id = $1 AND product_id = $2', [
    ctx.user.id,
    productId,
  ])
  const nextQty = Math.min(product.stock, (existing.rows[0]?.qty || 0) + qty)
  await query(
    `INSERT INTO cart_items (user_id, product_id, qty) VALUES ($1,$2,$3)
     ON CONFLICT (user_id, product_id) DO UPDATE SET qty = $3`,
    [ctx.user.id, productId, nextQty],
  )
  return { qty: nextQty }
}

async function updateCartQty(ctx) {
  const body = await readBody(ctx.req)
  const productId = ctx.params.productId
  const qty = Math.floor(Number(body.qty) || 0)
  if (qty <= 0) {
    await query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [ctx.user.id, productId])
    return { removed: true }
  }
  const product = await query("SELECT stock, category FROM products WHERE id = $1 AND status = 'active'", [
    productId,
  ])
  if (!product.rows[0]) throw new HttpError(404, 'Mahsulot topilmadi', 'PRODUCT_NOT_FOUND')
  if (isRemovedProductCategory(product.rows[0].category)) {
    throw new HttpError(400, CATEGORY_REMOVED_MESSAGE, 'CATEGORY_REMOVED')
  }
  const nextQty = Math.min(product.rows[0].stock, qty)
  await query('UPDATE cart_items SET qty = $1 WHERE user_id = $2 AND product_id = $3', [
    nextQty,
    ctx.user.id,
    productId,
  ])
  return { qty: nextQty }
}

async function toggleFavorite(ctx) {
  const productId = ctx.params.productId
  const product = await query('SELECT id FROM products WHERE id = $1', [productId])
  if (!product.rows[0]) throw new HttpError(404, 'Mahsulot topilmadi', 'PRODUCT_NOT_FOUND')
  const existing = await query('SELECT 1 FROM favorites WHERE user_id = $1 AND product_id = $2', [
    ctx.user.id,
    productId,
  ])
  if (existing.rowCount > 0) {
    await query('DELETE FROM favorites WHERE user_id = $1 AND product_id = $2', [ctx.user.id, productId])
    return { added: false }
  }
  await query('INSERT INTO favorites (user_id, product_id) VALUES ($1,$2)', [ctx.user.id, productId])
  return { added: true }
}

async function checkout(ctx) {
  const body = await readBody(ctx.req)
  const items = Array.isArray(body.items) ? body.items : []
  if (!items.length) throw new HttpError(400, 'Buyurtma uchun mahsulot tanlanmagan', 'EMPTY_ORDER')
  const method = String(body.method || 'manual')
  if (!['wallet', 'manual', 'cash', 'payme', 'click'].includes(method)) {
    throw new HttpError(400, "To'lov usulini tanlang", 'BAD_METHOD')
  }
  if (['payme', 'click'].includes(method) && !providersConfig()[method]) {
    throw new HttpError(
      503,
      `${method === 'payme' ? 'Payme' : 'Click'} hali sozlanmagan. Administrator bilan bog'laning.`,
      'PROVIDER_NOT_CONFIGURED',
    )
  }
  const promoCode = clean(body.promoCode, 40).toUpperCase()
  const info = body.info || {}
  const clearCartAfter = Boolean(body.clearCartAfter)

  const result = await withTransaction(async (client) => {
    const userResult = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [ctx.user.id])
    const userRow = userResult.rows[0]
    if (!userRow) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
    const settings = await loadSettings(client)
    const commissionRate = Math.max(0, Number(settings.commissionRate) || 0)
    const built = []

    for (const item of items) {
      if (item.type === 'product') {
        const productResult = await client.query(
          `SELECT p.*, u.name AS seller_name, u.role AS seller_role, u.plan AS seller_plan,
                  u.plan_expires_at AS seller_plan_expires_at
           FROM products p JOIN users u ON u.id = p.seller_id
           WHERE p.id = $1 FOR UPDATE OF p`,
          [item.refId],
        )
        const product = productResult.rows[0]
        if (!product || product.status !== 'active') {
          throw new HttpError(404, 'Mahsulot topilmadi yoki faol emas', 'PRODUCT_NOT_FOUND')
        }
        if (isRemovedProductCategory(product.category)) {
          throw new HttpError(400, CATEGORY_REMOVED_MESSAGE, 'CATEGORY_REMOVED')
        }
        if (product.seller_id === userRow.id) {
          throw new HttpError(400, "O'z mahsulotingizni sotib olmaysiz", 'OWN_PRODUCT')
        }
        const qty = Math.max(1, Math.floor(Number(item.qty) || 1))
        if (qty > product.stock) {
          throw new HttpError(
            400,
            `«${product.title}» uchun omborda ${product.stock} ${product.unit} qoldi`,
            'OUT_OF_STOCK',
          )
        }
        // Administrator o'z nomidan savdo qilganda komissiya olinmaydi.
        const rate = product.seller_role === 'admin' ? 0 : commissionRate
        built.push({
          type: 'product',
          refId: product.id,
          title: product.title,
          emoji: product.emoji,
          price: Number(product.price),
          qty,
          unit: product.unit,
          region: product.region || '',
          sellerId: product.seller_id,
          sellerName: product.seller_name,
          commissionRate: rate,
          fee: Math.round((Number(product.price) * qty * rate) / 100),
        })
      } else if (item.type === 'service') {
        const serviceResult = await client.query(
          `SELECT s.*, u.role AS seller_role, u.plan AS seller_plan, u.plan_expires_at AS seller_plan_expires_at
           FROM services s JOIN users u ON u.id = s.user_id
           WHERE s.id = $1 FOR UPDATE OF s`,
          [item.refId],
        )
        const service = serviceResult.rows[0]
        if (!service || service.status !== 'active') {
          throw new HttpError(404, 'Xizmat topilmadi', 'SERVICE_NOT_FOUND')
        }
        if (service.user_id === userRow.id) {
          throw new HttpError(400, "O'z xizmatingizni band qila olmaysiz", 'OWN_SERVICE')
        }
        const qty = Math.max(1, Math.floor(Number(item.qty) || 1))
        // Administrator xizmat ko'rsatganda ham komissiya olinmaydi.
        const rate = service.seller_role === 'admin' ? 0 : commissionRate
        built.push({
          type: 'service',
          refId: service.id,
          title: `${service.specialization || service.service_type} — ${service.name}`,
          emoji: service.type === 'worker' ? '🔧' : '🌿',
          price: Number(service.price),
          qty,
          unit: service.unit,
          region: service.region || '',
          sellerId: service.user_id,
          sellerName: service.name,
          commissionRate: rate,
          fee: Math.round((Number(service.price) * qty * rate) / 100),
        })
      } else {
        throw new HttpError(400, "Noto'g'ri buyurtma turi", 'BAD_ITEM')
      }
    }

    const subtotal = built.reduce((sum, item) => sum + item.price * item.qty, 0)
    const hasProducts = built.some((item) => item.type === 'product')
    let discount = 0
    let appliedPromo = ''
    if (promoCode) {
      const promotion = await validatePromo(promoCode, 'order', subtotal)
      if (!promotion.ok) throw new HttpError(400, promotion.error, 'BAD_PROMO')
      discount = promotion.discount
      appliedPromo = promotion.promo.code
    }
    const delivery =
      hasProducts && subtotal < Number(settings.freeDeliveryFrom) ? Number(settings.deliveryFee) : 0
    const total = Math.max(0, subtotal - discount + delivery)
    const commissionAmount = built.reduce((sum, item) => sum + item.fee, 0)
    const sellerIds = [...new Set(built.map((item) => item.sellerId).filter(Boolean))]
    const walletPaid = method === 'wallet'

    const firstProduct = built.find((item) => item.type === 'product')
    const pickupRegion = clean(info.pickupRegion || firstProduct?.region || '', 80)
    const deliveryRegion = clean(info.region || info.deliveryRegion || userRow.region || '', 80)
    const distanceKm = hasProducts ? regionDistanceKm(pickupRegion, deliveryRegion) : 0

    if (walletPaid && Number(userRow.wallet) < total) {
      throw new HttpError(
        400,
        "Hamyonda mablag' yetarli emas. Hamyonni to'ldiring yoki boshqa usulni tanlang.",
        'INSUFFICIENT_WALLET',
      )
    }

    const cardMethods = ['manual', 'payme', 'click']
    if (cardMethods.includes(method) && userRow.card_number && userRow.card_phone) {
      await consumeOtp(client, {
        userId: userRow.id,
        purpose: 'checkout',
        otpId: body.otpId,
        code: body.otpCode || body.code,
      })
    }

    const number = await nextOrderNumber(client)
    const status = walletPaid ? 'processing' : 'pending'
    const paymentStatus = walletPaid ? 'paid' : 'pending'
    const { rows: orderRows } = await client.query(
      `INSERT INTO orders
        (number, buyer_id, seller_id, seller_ids, type, status, payment_method, payment_status,
         subtotal, delivery_fee, discount, total, commission_rate, commission_amount,
         pickup_region, delivery_region, distance_km,
         address, phone, note, items, promo_code, credited)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21::jsonb,$22,$23)
       RETURNING *`,
      [
        number,
        userRow.id,
        sellerIds[0] || null,
        sellerIds,
        hasProducts ? 'product' : 'service',
        status,
        method,
        paymentStatus,
        subtotal,
        delivery,
        discount,
        total,
        built[0]?.commissionRate || 0,
        commissionAmount,
        pickupRegion || null,
        deliveryRegion || null,
        distanceKm,
        clean(info.address, 300),
        clean(info.phone, 40) || userRow.phone || '',
        clean(info.note, 500),
        JSON.stringify(built),
        appliedPromo || null,
        false,
      ],
    )
    const order = orderRows[0]

    for (const item of built) {
      if (item.type !== 'product') continue
      await client.query(
        `UPDATE products SET stock = stock - $1, sales = sales + $1, updated_at = now()
         WHERE id = $2`,
        [item.qty, item.refId],
      )
    }
    for (const item of built) {
      if (item.type !== 'service') continue
      await client.query(
        'UPDATE services SET completed_orders = completed_orders + 1, updated_at = now() WHERE id = $1',
        [item.refId],
      )
    }

    if (appliedPromo) await consumePromo(client, appliedPromo)

    if (hasProducts && (walletPaid || method === 'cash')) {
      await assignOrderToCourier(client, order.id, settings)
    }

    let payment = null
    if (walletPaid) {
      const buyerUpdate = await client.query(
        'UPDATE users SET wallet = wallet - $1, updated_at = now() WHERE id = $2 RETURNING wallet',
        [total, userRow.id],
      )
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
         VALUES ($1,'purchase',$2,$3,$4,$5,'wallet','completed')`,
        [userRow.id, -total, Number(buyerUpdate.rows[0].wallet), `${number} buyurtma to'lovi`, order.id],
      )
      await creditOrderSellers(client, order)
      payment = await createPaymentRow(client, {
        userId: userRow.id,
        purpose: 'order',
        reference: order.id,
        amount: total,
        provider: 'wallet',
        meta: { orderNumber: number },
      })
      await client.query(
        "UPDATE payments SET status = 'paid', paid_at = now() WHERE id = $1",
        [payment.id],
      )
      payment.status = 'paid'
    } else if (method !== 'cash') {
      payment = await createPaymentRow(client, {
        userId: userRow.id,
        purpose: 'order',
        reference: order.id,
        amount: total,
        provider: method,
        meta: { orderNumber: number },
      })
    }

    if (clearCartAfter) {
      await client.query('DELETE FROM cart_items WHERE user_id = $1', [userRow.id])
    }

    const fullOrder = await getOrderWithBuyer(client, order.id)
    return {
      order: toOrder(fullOrder),
      payment: publicPayment(payment),
      providers: providersConfig(),
    }
  })

  return result
}

async function updateOrderStatus(ctx) {
  const body = await readBody(ctx.req)
  const status = String(body.status || '')
  if (!ORDER_STATUSES.includes(status)) throw new HttpError(400, "Holat noto'g'ri", 'BAD_STATUS')

  const result = await withTransaction(async (client) => {
    const orderResult = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [ctx.params.id])
    const order = orderResult.rows[0]
    if (!order) throw new HttpError(404, 'Buyurtma topilmadi', 'ORDER_NOT_FOUND')
    const isSeller =
      order.seller_id === ctx.user.id || (Array.isArray(order.seller_ids) && order.seller_ids.includes(ctx.user.id))
    const isBuyer = order.buyer_id === ctx.user.id
    const isCourier = order.courier_id === ctx.user.id
    const isAdmin = ctx.user.role === 'admin'

    if (!isAdmin) {
      const sellerAllowed = isSeller && ['processing', 'shipped', 'completed'].includes(status)
      const buyerAllowed = isBuyer && status === 'cancelled'
      const courierAllowed =
        isCourier && status === 'shipped' && ['paid', 'processing'].includes(order.status)
      if (!sellerAllowed && !buyerAllowed && !courierAllowed) {
        throw new HttpError(403, "Bu amal uchun ruxsat yo'q", 'FORBIDDEN')
      }
    }
    if (order.status === status) {
      return { order: toOrder(await getOrderWithBuyer(client, order.id)) }
    }

    const items = Array.isArray(order.items) ? order.items : []
    const paymentMethod = order.payment_method

    if (status === 'completed') {
      await completeOrderPaymentEffects(client, order)
    }

    if (status === 'cancelled') {
      for (const item of items) {
        if (item.type === 'product') {
          await client.query(
            `UPDATE products SET stock = stock + $1,
               sales = GREATEST(0, sales - $1), updated_at = now() WHERE id = $2`,
            [item.qty, item.refId],
          )
        }
        if (item.type === 'service') {
          await client.query(
            'UPDATE services SET completed_orders = GREATEST(0, completed_orders - 1), updated_at = now() WHERE id = $1',
            [item.refId],
          )
        }
      }

      const refundable = ['wallet', 'manual', 'payme', 'click'].includes(paymentMethod)
      if (refundable && order.payment_status === 'paid' && !order.refunded) {
        const updated = await client.query(
          'UPDATE users SET wallet = wallet + $1, updated_at = now() WHERE id = $2 RETURNING wallet',
          [Number(order.total), order.buyer_id],
        )
        await client.query(
          `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
           VALUES ($1,'refund',$2,$3,$4,$5,$6,'completed')`,
          [
            order.buyer_id,
            Number(order.total),
            Number(updated.rows[0]?.wallet || 0),
            `${order.number} buyurtmasi qaytarildi`,
            order.id,
            paymentMethod,
          ],
        )
        await client.query('UPDATE orders SET refunded = true WHERE id = $1', [order.id])
      }

      if (order.credited) {
        const groups = groupBySeller(items)
        for (const [sellerId, sellerItems] of groups) {
          if (paymentMethod === 'cash') {
            const fee = sellerFee(sellerItems)
            if (fee > 0) {
              const updated = await client.query(
                'UPDATE users SET wallet = wallet + $1, updated_at = now() WHERE id = $2 RETURNING wallet',
                [fee, sellerId],
              )
              await client.query(
                `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
                 VALUES ($1,'refund',$2,$3,$4,$5,'cash','completed')`,
                [
                  sellerId,
                  fee,
                  Number(updated.rows[0]?.wallet || 0),
                  `${order.number} bekor qilindi — komissiya qaytarildi`,
                  order.id,
                ],
              )
            }
          } else {
            const income = sellerIncome(sellerItems)
            const updated = await client.query(
              'UPDATE users SET wallet = wallet - $1, updated_at = now() WHERE id = $2 RETURNING wallet',
              [income, sellerId],
            )
            await client.query(
              `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
               VALUES ($1,'refund_deduction',$2,$3,$4,$5,$6,'completed')`,
              [
                sellerId,
                -income,
                Number(updated.rows[0]?.wallet || 0),
                `${order.number} bekor qilindi`,
                order.id,
                paymentMethod,
              ],
            )
          }
        }
        await reverseAdminCommission(client, order)
      }

      await client.query(
        "UPDATE payments SET status = 'cancelled' WHERE purpose = 'order' AND reference = $1 AND status = 'pending'",
        [order.id],
      )
      if (order.promo_code) await releasePromo(client, order.promo_code)
    }

    await client.query('UPDATE orders SET status = $1, updated_at = now() WHERE id = $2', [status, order.id])
    if (status === 'completed' && paymentMethod === 'cash') {
      await client.query("UPDATE orders SET payment_status = 'paid' WHERE id = $1", [order.id])
    }
    return { order: toOrder(await getOrderWithBuyer(client, order.id)) }
  })

  return result
}

async function plansRemoved() {
  throw new HttpError(
    410,
    "Obuna tariflari bekor qilindi. AgroServ endi to'liq bepul — oylik va yillik to'lov yo'q.",
    'PLANS_REMOVED',
  )
}

async function topUpWallet(ctx) {
  const body = await readBody(ctx.req)
  const amount = Math.round(Number(body.amount) || 0)
  const method = String(body.method || 'manual')
  if (amount < 10000) throw new HttpError(400, "Minimal to'ldirish 10 000 so'm", 'MIN_TOPUP')
  if (amount > 100000000) throw new HttpError(400, "Maksimal to'ldirish 100 000 000 so'm", 'MAX_TOPUP')
  if (!['manual', 'payme', 'click'].includes(method)) {
    throw new HttpError(400, "Hamyonni bu usulda to'ldirish mumkin emas", 'BAD_METHOD')
  }
  if (['payme', 'click'].includes(method) && !providersConfig()[method]) {
    throw new HttpError(503, 'Bu to\'lov tizimi hozircha sozlanmagan', 'PROVIDER_NOT_CONFIGURED')
  }

  const payment = await withTransaction(async (client) => {
    return createPaymentRow(client, {
      userId: ctx.user.id,
      purpose: 'wallet_topup',
      reference: null,
      amount,
      provider: method,
      meta: {},
    })
  })
  return { amount, payment: publicPayment(payment) }
}

async function promoteProduct(ctx) {
  const body = await readBody(ctx.req)
  const method = String(body.method || 'wallet')
  if (!['wallet', 'manual', 'payme', 'click'].includes(method)) {
    throw new HttpError(400, "To'lov usulini tanlang", 'BAD_METHOD')
  }
  if (['payme', 'click'].includes(method) && !providersConfig()[method]) {
    throw new HttpError(503, 'Bu to\'lov tizimi hozircha sozlanmagan', 'PROVIDER_NOT_CONFIGURED')
  }
  const settings = await loadSettings()
  const baseAmount = Number(settings.featuredPrice)
  const promoCode = clean(body.promoCode, 40).toUpperCase()
  let discount = 0
  if (promoCode) {
    const promotion = await validatePromo(promoCode, 'feature', baseAmount)
    if (!promotion.ok) throw new HttpError(400, promotion.error, 'BAD_PROMO')
    discount = promotion.discount
  }
  const amount = Math.max(0, baseAmount - discount)

  const result = await withTransaction(async (client) => {
    const productResult = await client.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [ctx.params.id])
    const product = productResult.rows[0]
    if (!product) throw new HttpError(404, 'Mahsulot topilmadi', 'PRODUCT_NOT_FOUND')
    if (product.seller_id !== ctx.user.id && ctx.user.role !== 'admin') {
      throw new HttpError(403, "Bu mahsulot sizga tegishli emas", 'FORBIDDEN')
    }
    if (product.featured && product.featured_until && new Date(product.featured_until).getTime() > Date.now()) {
      throw new HttpError(400, "Mahsulot allaqachon top ro'yxatda", 'ALREADY_FEATURED')
    }

    if (method === 'wallet') {
      const userResult = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [ctx.user.id])
      const user = userResult.rows[0]
      if (Number(user.wallet) < amount) {
        throw new HttpError(400, "Hamyonda mablag' yetarli emas. Hamyonni to'ldiring.", 'INSUFFICIENT_WALLET')
      }
      const updated = await client.query(
        'UPDATE users SET wallet = wallet - $1, updated_at = now() WHERE id = $2 RETURNING wallet',
        [amount, user.id],
      )
      await client.query(
        `UPDATE products SET featured = true, featured_until = now() + interval '30 days', updated_at = now()
         WHERE id = $1`,
        [product.id],
      )
      const payment = await createPaymentRow(client, {
        userId: user.id,
        purpose: 'feature',
        reference: product.id,
        amount,
        provider: 'wallet',
        meta: { promoCode, baseAmount, discount, productTitle: product.title },
      })
      await client.query("UPDATE payments SET status = 'paid', paid_at = now() WHERE id = $1", [payment.id])
      await client.query(
        `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
         VALUES ($1,'feature',$2,$3,$4,$5,'wallet','completed')`,
        [
          user.id,
          -amount,
          Number(updated.rows[0].wallet),
          `Top mahsulot: ${product.title}`,
          payment.id,
        ],
      )
      if (promoCode) await consumePromo(client, promoCode)
      return { amount, payment: publicPayment({ ...payment, status: 'paid' }) }
    }

    const payment = await createPaymentRow(client, {
      userId: ctx.user.id,
      purpose: 'feature',
      reference: product.id,
      amount,
      provider: method,
      meta: { promoCode, baseAmount, discount, productTitle: product.title },
    })
    if (promoCode) await consumePromo(client, promoCode)
    return { amount, payment: publicPayment(payment) }
  })

  return result
}

async function validatePromoRoute(ctx) {
  const body = await readBody(ctx.req)
  const scope = String(body.scope || 'order')
  if (!['order', 'feature'].includes(scope)) throw new HttpError(400, 'Scope noto\'g\'ri', 'BAD_SCOPE')
  const amount = Math.max(0, Math.round(Number(body.amount) || 0))
  const result = await validatePromo(body.code, scope, amount)
  if (!result.ok) throw new HttpError(400, result.error, 'BAD_PROMO')
  return {
    discount: result.discount,
    code: result.promo.code,
    description: result.promo.description || '',
  }
}

async function consumeAiQuota(user) {
  const limit = planForRow(user).ai
  if (limit === Infinity) return { remaining: Infinity, limit: 'Infinity', used: 0 }

  const current = await query('SELECT count FROM ai_usage WHERE user_id = $1 AND day = CURRENT_DATE', [user.id])
  const count = current.rows[0]?.count || 0
  if (count >= limit) {
    throw new HttpError(
      429,
      "Kunlik bepul AI limiti tugadi. Ertaga qayta urinib ko'ring.",
      'AI_LIMIT',
      { limit },
    )
  }

  const updated = await query(
    `INSERT INTO ai_usage (user_id, day, count) VALUES ($1, CURRENT_DATE, 1)
     ON CONFLICT (user_id, day) DO UPDATE SET count = ai_usage.count + 1
     RETURNING count`,
    [user.id],
  )
  return { remaining: Math.max(0, limit - updated.rows[0].count), limit, used: updated.rows[0].count }
}

async function refundAiQuota(user) {
  if (planForRow(user).ai === Infinity) return
  await query(
    'UPDATE ai_usage SET count = GREATEST(0, count - 1) WHERE user_id = $1 AND day = CURRENT_DATE',
    [user.id],
  )
}

async function consumeAi(ctx) {
  const { rows } = await query('SELECT * FROM users WHERE id = $1', [ctx.user.id])
  const user = rows[0]
  if (!user) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
  return consumeAiQuota(user)
}

async function peekAiQuota(user) {
  const plan = planForRow(user)
  if (plan.ai === Infinity) return { remaining: Infinity, limit: Infinity, used: 0 }
  const { rows } = await query(
    'SELECT count FROM ai_usage WHERE user_id = $1 AND day = CURRENT_DATE',
    [user.id],
  )
  const used = rows[0]?.count || 0
  return { remaining: Math.max(0, plan.ai - used), limit: plan.ai, used }
}

// Bir xil savol qayta kelganda provayder limitini sarflamaslik uchun kalit.
// Bozor savollari SIAT ma'lumotlari versiyasiga bog'lanadi — sinxronlashdan keyin eski kesh ishlatilmaydi.
async function aiCacheKey(message, { market = false } = {}) {
  const normalized = String(message || '')
    .toLowerCase()
    .replace(/[‘’ʻ`´]/g, "'")
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  if (normalized.length < 8) return ''
  if (market) {
    const version = await getMarketVersion().catch(() => 'unknown')
    return createHash('sha256').update(`v2:market:${version}:${normalized}`).digest('hex')
  }
  return createHash('sha256').update(`v1:${normalized}`).digest('hex')
}

async function aiChat(ctx) {
  rateLimit(`ai-chat:${ctx.user.id}`, 12, 60_000)

  const body = await readBody(ctx.req)
  const message = clean(body.message, 2000)
  const imageDataUrl = typeof body.imageDataUrl === 'string' ? body.imageDataUrl.trim() : ''
  if (!message && !imageDataUrl) throw new HttpError(400, 'Savolingizni yozing', 'EMPTY_MESSAGE')

  if (imageDataUrl) {
    if (!/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(imageDataUrl)) {
      throw new HttpError(400, "Rasm formati noto'g'ri. PNG, JPG yoki WEBP yuboring.", 'BAD_IMAGE')
    }
    if (imageDataUrl.length > 3_000_000) {
      throw new HttpError(413, 'Rasm hajmi juda katta. 2 MB gacha rasm yuboring.', 'IMAGE_TOO_LARGE')
    }
  }

  const { rows } = await query('SELECT * FROM users WHERE id = $1', [ctx.user.id])
  const user = rows[0]
  if (!user) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')

  const settings = await loadSettings(null, { withSecrets: true })
  const apiKey = settings.aiApiKey || ''

  const hasHistory = Array.isArray(body.history) && body.history.length > 0
  const marketQuestion = !imageDataUrl && hasMarketIntent(message)
  const cacheKey =
    !imageDataUrl && !hasHistory ? await aiCacheKey(message, { market: marketQuestion }) : ''

  if (cacheKey) {
    const cached = await query(
      `UPDATE ai_cache SET hits = hits + 1, last_used_at = now()
       WHERE cache_key = $1 AND created_at > now() - interval '60 days'
       RETURNING *`,
      [cacheKey],
    )
    if (cached.rows[0]) {
      const quota = await peekAiQuota(user)
      return {
        reply: cached.rows[0].reply,
        offTopic: false,
        source: 'cache',
        model: cached.rows[0].model || '',
        provider: 'cache',
        remaining: quota.remaining,
        used: quota.used,
      }
    }
  }

  const quota = await consumeAiQuota(user)
  let result
  try {
    result = await generateAiReply({
      message,
      history: body.history,
      imageDataUrl,
      apiKey,
    })
  } catch (error) {
    await refundAiQuota(user)
    console.error('[ai] provider error:', error.message)
    throw new HttpError(503, AI_UNAVAILABLE, 'AI_UNAVAILABLE')
  }

  if (result.source === 'not-configured' || result.source === 'no-vision') {
    await refundAiQuota(user)
    throw new HttpError(503, AI_UNAVAILABLE, 'AI_UNAVAILABLE')
  }

  if (cacheKey && !result.offTopic && result.source !== 'guard') {
    await query(
      `INSERT INTO ai_cache (cache_key, question, reply, provider, model)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (cache_key) DO UPDATE
         SET reply = EXCLUDED.reply,
             provider = EXCLUDED.provider,
             model = EXCLUDED.model,
             last_used_at = now()`,
      [cacheKey, message.slice(0, 500), result.reply, result.source, result.model || ''],
    ).catch((error) => console.error('[ai] kesh yozilmadi:', error.message))
  }

  return {
    reply: result.reply,
    offTopic: Boolean(result.offTopic),
    source: result.source,
    model: result.model || '',
    provider: [
      'gemini',
      'groq',
      'openrouter',
      'openai',
      'llm7',
      'ovh',
      'pollinations',
      'cache',
      'siat',
    ].includes(result.source)
      ? result.source
      : 'guard',
    remaining: quota.remaining,
    used: quota.used,
  }
}

async function marketPrices(ctx) {
  const url = new URL(ctx.req.url || '/', 'http://local')
  const code = clean(url.searchParams.get('code'), 20)
  const dataset = await getMarketDataset()

  if (code) {
    const product = dataset.products.find((item) => item.code === code)
    if (!product) {
      throw new HttpError(404, "SIAT bazasida bunday mahsulot topilmadi", 'MARKET_PRODUCT_NOT_FOUND')
    }
    return {
      source: dataset.source,
      sync: dataset.sync,
      earliestPeriod: dataset.earliestPeriod,
      latestPeriod: dataset.latestPeriod,
      periods: dataset.periods,
      product: {
        code: product.code,
        name: product.name,
        nameRu: product.nameRu,
        nameEn: product.nameEn,
        groupName: product.groupName,
        unit: product.unit,
        priceCount: product.priceCount,
        firstPeriod: product.firstPeriod,
        lastPeriod: product.lastPeriod,
        latest: product.latest,
        prices: product.prices.map((row) => ({
          year: row.year,
          month: row.month,
          period: `${row.year}-${String(row.month).padStart(2, '0')}`,
          price: row.price,
        })),
      },
      analysis: analyzeProduct(dataset, product),
    }
  }

  return {
    source: dataset.source,
    sync: dataset.sync,
    earliestPeriod: dataset.earliestPeriod,
    latestPeriod: dataset.latestPeriod,
    periods: dataset.periods,
    productCount: dataset.products.length,
    priceCount: dataset.products.reduce((sum, item) => sum + item.priceCount, 0),
    products: dataset.products.map((product) => ({
      code: product.code,
      name: product.name,
      nameRu: product.nameRu,
      nameEn: product.nameEn,
      groupName: product.groupName,
      unit: product.unit,
      priceCount: product.priceCount,
      firstPeriod: product.firstPeriod,
      lastPeriod: product.lastPeriod,
      latest: product.latest,
    })),
  }
}

async function adminSyncSiat(ctx) {
  rateLimit(`admin-siat-sync:${ctx.user.id}`, 3, 5 * 60_000)
  try {
    const result = await syncSiatFromSource({ triggerSource: 'admin' })
    return { synced: true, ...result }
  } catch (error) {
    console.error('[siat] sync error:', error.message)
    throw new HttpError(502, `SIAT ma'lumotlarini yangilab bo'lmadi: ${error.message}`, 'SIAT_SYNC_FAILED')
  }
}

function imageUrlFor(value) {
  const imageUrl = clean(value, 2_000_000)
  if (!imageUrl) return ''
  if (/^https?:\/\//i.test(imageUrl)) return imageUrl
  if (/^\/api\/products\/[^/]+\/image$/i.test(imageUrl)) return imageUrl
  if (/^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/i.test(imageUrl)) return imageUrl
  throw new HttpError(400, "Rasm formati noto'g'ri. JPG, PNG yoki WEBP yuklang", 'BAD_IMAGE')
}

async function productImage(ctx) {
  const { rows } = await query('SELECT image_url FROM products WHERE id = $1', [ctx.params.id])
  const raw = rows[0]?.image_url || ''
  if (!raw) throw new HttpError(404, 'Rasm topilmadi', 'IMAGE_NOT_FOUND')

  if (/^https?:\/\//i.test(raw)) {
    ctx.res.statusCode = 302
    ctx.res.setHeader('Location', raw)
    ctx.res.setHeader('Cache-Control', 'public, max-age=86400')
    ctx.res.end()
    return
  }

  const match = raw.match(/^data:(image\/[a-z0-9.+-]+);base64,(.+)$/i)
  if (!match) throw new HttpError(404, 'Rasm topilmadi', 'IMAGE_NOT_FOUND')
  const buffer = Buffer.from(match[2], 'base64')
  ctx.res.statusCode = 200
  ctx.res.setHeader('Content-Type', match[1])
  ctx.res.setHeader('Content-Length', buffer.length)
  ctx.res.setHeader('Cache-Control', 'public, max-age=31536000, immutable')
  ctx.res.end(buffer)
}

async function createProduct(ctx) {
  const body = await readBody(ctx.req)
  if (!canSellProducts(ctx.user.role)) {
    throw new HttpError(403, "Mahsulot joylash uchun sotuvchi roli kerak", 'FORBIDDEN')
  }
  const title = clean(body.title, 150)
  const price = Math.max(0, Math.round(Number(body.price) || 0))
  const stock = Math.max(0, Math.floor(Number(body.stock) || 0))
  const imageUrl = imageUrlFor(body.imageUrl)
  const category = clean(body.category, 40) || 'meva'
  if (isRemovedProductCategory(category)) {
    throw new HttpError(400, CATEGORY_REMOVED_MESSAGE, 'CATEGORY_REMOVED')
  }
  if (title.length < 3) throw new HttpError(400, 'Mahsulot nomini kiriting', 'BAD_TITLE')
  if (price <= 0) throw new HttpError(400, "Narxni to'g'ri kiriting", 'BAD_PRICE')
  if (!imageUrl || imageUrl.startsWith('/api/')) {
    throw new HttpError(400, 'Mahsulot rasmini yuklang yoki rasm havolasini kiriting', 'BAD_IMAGE')
  }

  const { rows } = await query(
    `INSERT INTO products
      (seller_id, title, category, price, unit, stock, description, region, phone, telegram,
       emoji, gradient, image_url, year, condition)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15) RETURNING *`,
    [
      ctx.user.id,
      title,
      category,
      price,
      clean(body.unit, 20) || 'dona',
      stock,
      clean(body.description, 3000),
      clean(body.region, 80) || ctx.user.region || 'Toshkent',
      clean(body.phone, 40) || ctx.user.phone || '',
      clean(body.telegram, 100),
      clean(body.emoji, 16) || '🌱',
      clean(body.gradient, 120) || 'from-emerald-300 via-green-400 to-teal-600',
      imageUrl,
      body.year ? Number(body.year) : null,
      clean(body.condition, 80),
    ],
  )
  const joined = await query(
    `SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.verified AS seller_verified
     FROM products p JOIN users u ON u.id = p.seller_id WHERE p.id = $1`,
    [rows[0].id],
  )
  return { product: toProduct(joined.rows[0]) }
}

async function updateProduct(ctx) {
  const body = await readBody(ctx.req)
  const existing = await query('SELECT * FROM products WHERE id = $1', [ctx.params.id])
  const product = existing.rows[0]
  if (!product) throw new HttpError(404, 'Mahsulot topilmadi', 'PRODUCT_NOT_FOUND')
  if (product.seller_id !== ctx.user.id && ctx.user.role !== 'admin') {
    throw new HttpError(403, "Ruxsat yo'q", 'FORBIDDEN')
  }
  if (
    isRemovedProductCategory(product.category) ||
    (body.category !== undefined && isRemovedProductCategory(body.category))
  ) {
    throw new HttpError(400, CATEGORY_REMOVED_MESSAGE, 'CATEGORY_REMOVED')
  }
  if (body.imageUrl !== undefined) {
    const normalized = imageUrlFor(body.imageUrl)
    if (normalized.startsWith('/api/products/')) delete body.imageUrl
    else body.imageUrl = normalized
  }
  const map = {
    title: ['title', (v) => clean(v, 150)],
    category: ['category', (v) => clean(v, 40)],
    price: ['price', (v) => Math.max(0, Math.round(Number(v) || 0))],
    unit: ['unit', (v) => clean(v, 20)],
    stock: ['stock', (v) => Math.max(0, Math.floor(Number(v) || 0))],
    description: ['description', (v) => clean(v, 3000)],
    region: ['region', (v) => clean(v, 80)],
    phone: ['phone', (v) => clean(v, 40)],
    telegram: ['telegram', (v) => clean(v, 100)],
    emoji: ['emoji', (v) => clean(v, 16)],
    gradient: ['gradient', (v) => clean(v, 120)],
    imageUrl: ['image_url', (v) => clean(v, 2_000_000) || null],
    year: ['year', (v) => (v ? Number(v) : null)],
    condition: ['condition', (v) => clean(v, 80)],
    status: ['status', (v) => (PRODUCT_STATUSES.includes(v) ? v : 'active')],
  }
  const sets = []
  const values = []
  for (const [key, [column, transform]] of Object.entries(map)) {
    if (body[key] === undefined) continue
    sets.push(`${column} = $${values.length + 1}`)
    values.push(transform(body[key]))
  }
  if (!sets.length) return { product: toProduct(product) }
  values.push(product.id)
  await query(`UPDATE products SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length}`, values)
  const joined = await query(
    `SELECT p.*, u.name AS seller_name, u.phone AS seller_phone, u.verified AS seller_verified
     FROM products p JOIN users u ON u.id = p.seller_id WHERE p.id = $1`,
    [product.id],
  )
  return { product: toProduct(joined.rows[0]) }
}

async function deleteProduct(ctx) {
  const existing = await query('SELECT * FROM products WHERE id = $1', [ctx.params.id])
  const product = existing.rows[0]
  if (!product) throw new HttpError(404, 'Mahsulot topilmadi', 'PRODUCT_NOT_FOUND')
  if (product.seller_id !== ctx.user.id && ctx.user.role !== 'admin') {
    throw new HttpError(403, "Ruxsat yo'q", 'FORBIDDEN')
  }
  await query('DELETE FROM products WHERE id = $1', [product.id])
  return { deleted: true }
}

async function createService(ctx) {
  const body = await readBody(ctx.req)
  if (!canOfferServices(ctx.user.role)) {
    throw new HttpError(403, "Xizmat joylash uchun usta, ijara yoki agronom roli kerak", 'FORBIDDEN')
  }
  const roleType = ROLE_DEFAULT_SERVICE_TYPE[ctx.user.role]
  const type = roleType || (body.type === 'agronomist' ? 'agronomist' : 'worker')
  const price = Math.max(0, Math.round(Number(body.price) || 0))
  if (price <= 0) throw new HttpError(400, 'Narxni kiriting', 'BAD_PRICE')
  const { rows } = await query(
    `INSERT INTO services
      (user_id, type, name, age, experience, service_type, equipment, specialization, education,
       price, unit, region, phone, telegram, description, gradient)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
    [
      ctx.user.id,
      type,
      clean(body.name, 100) || ctx.user.name,
      body.age ? Number(body.age) : null,
      Math.max(0, Number(body.experience) || 0),
      clean(body.serviceType, 120),
      clean(body.equipment, 200),
      clean(body.specialization, 150) || clean(body.serviceType, 120) || 'Agro xizmatlar',
      clean(body.education, 200),
      price,
      clean(body.unit, 20) || (type === 'worker' ? 'ga' : 'tashrif'),
      clean(body.region, 80) || ctx.user.region || 'Toshkent',
      clean(body.phone, 40) || ctx.user.phone || '',
      clean(body.telegram, 100),
      clean(body.description, 3000),
      clean(body.gradient, 120) ||
        (type === 'worker'
          ? 'from-amber-400 via-orange-500 to-rose-500'
          : 'from-emerald-400 via-green-500 to-teal-600'),
    ],
  )
  return { service: toService(rows[0]) }
}

async function updateService(ctx) {
  const body = await readBody(ctx.req)
  const existing = await query('SELECT * FROM services WHERE id = $1', [ctx.params.id])
  const service = existing.rows[0]
  if (!service) throw new HttpError(404, 'Xizmat topilmadi', 'SERVICE_NOT_FOUND')
  if (service.user_id !== ctx.user.id && ctx.user.role !== 'admin') {
    throw new HttpError(403, "Ruxsat yo'q", 'FORBIDDEN')
  }
  const map = {
    name: ['name', (v) => clean(v, 100)],
    age: ['age', (v) => (v ? Number(v) : null)],
    experience: ['experience', (v) => Math.max(0, Number(v) || 0)],
    serviceType: ['service_type', (v) => clean(v, 120)],
    equipment: ['equipment', (v) => clean(v, 200)],
    specialization: ['specialization', (v) => clean(v, 150)],
    education: ['education', (v) => clean(v, 200)],
    price: ['price', (v) => Math.max(0, Math.round(Number(v) || 0))],
    unit: ['unit', (v) => clean(v, 20)],
    region: ['region', (v) => clean(v, 80)],
    phone: ['phone', (v) => clean(v, 40)],
    telegram: ['telegram', (v) => clean(v, 100)],
    description: ['description', (v) => clean(v, 3000)],
    gradient: ['gradient', (v) => clean(v, 120)],
    status: ['status', (v) => (['active', 'paused', 'hidden', 'blocked'].includes(v) ? v : 'active')],
  }
  const sets = []
  const values = []
  for (const [key, [column, transform]] of Object.entries(map)) {
    if (body[key] === undefined) continue
    sets.push(`${column} = $${values.length + 1}`)
    values.push(transform(body[key]))
  }
  if (!sets.length) return { service: toService(service) }
  values.push(service.id)
  await query(`UPDATE services SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length}`, values)
  const updated = await query('SELECT * FROM services WHERE id = $1', [service.id])
  return { service: toService(updated.rows[0]) }
}

async function deleteService(ctx) {
  const existing = await query('SELECT * FROM services WHERE id = $1', [ctx.params.id])
  const service = existing.rows[0]
  if (!service) throw new HttpError(404, 'Xizmat topilmadi', 'SERVICE_NOT_FOUND')
  if (service.user_id !== ctx.user.id && ctx.user.role !== 'admin') {
    throw new HttpError(403, "Ruxsat yo'q", 'FORBIDDEN')
  }
  await query('DELETE FROM services WHERE id = $1', [service.id])
  return { deleted: true }
}

async function createJob(ctx) {
  const body = await readBody(ctx.req)
  const title = clean(body.title, 150)
  const description = clean(body.description, 4000)
  if (title.length < 3) throw new HttpError(400, 'Lavozim nomini kiriting', 'BAD_TITLE')
  if (!description) throw new HttpError(400, 'Ish tavsifini kiriting', 'BAD_DESCRIPTION')
  const requirements = Array.isArray(body.requirements)
    ? body.requirements.map((line) => clean(line, 200)).filter(Boolean)
    : String(body.requirements || '')
        .split('\n')
        .map((line) => clean(line, 200))
        .filter(Boolean)
  const { rows } = await query(
    `INSERT INTO jobs (user_id, title, company, type, location, salary, description, requirements, contact)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) RETURNING *`,
    [
      ctx.user.id,
      title,
      clean(body.company, 150) || ctx.user.name,
      clean(body.type, 40) || "To'liq kun",
      clean(body.location, 100) || ctx.user.region || 'Toshkent',
      clean(body.salary, 100) || 'Kelishilgan holda',
      description,
      JSON.stringify(requirements),
      clean(body.contact, 120) || ctx.user.phone || '',
    ],
  )
  return { job: toJob(rows[0]) }
}

async function updateJob(ctx) {
  const body = await readBody(ctx.req)
  const existing = await query('SELECT * FROM jobs WHERE id = $1', [ctx.params.id])
  const job = existing.rows[0]
  if (!job) throw new HttpError(404, 'Ish topilmadi', 'JOB_NOT_FOUND')
  if (job.user_id !== ctx.user.id && ctx.user.role !== 'admin') {
    throw new HttpError(403, "Ruxsat yo'q", 'FORBIDDEN')
  }
  const status = ['active', 'paused'].includes(body.status) ? body.status : ''
  if (!status) throw new HttpError(400, "Noto'g'ri e'lon holati", 'BAD_STATUS')
  const { rows } = await query(
    'UPDATE jobs SET status = $1 WHERE id = $2 RETURNING *',
    [status, job.id],
  )
  return { job: toJob(rows[0]) }
}

async function deleteJob(ctx) {
  const existing = await query('SELECT * FROM jobs WHERE id = $1', [ctx.params.id])
  const job = existing.rows[0]
  if (!job) throw new HttpError(404, 'Ish topilmadi', 'JOB_NOT_FOUND')
  if (job.user_id !== ctx.user.id && ctx.user.role !== 'admin') {
    throw new HttpError(403, "Ruxsat yo'q", 'FORBIDDEN')
  }
  await query('DELETE FROM jobs WHERE id = $1', [job.id])
  return { deleted: true }
}

async function applyToJob(ctx) {
  const body = await readBody(ctx.req)
  const job = await query('SELECT * FROM jobs WHERE id = $1', [ctx.params.id])
  if (!job.rows[0]) throw new HttpError(404, 'Ish topilmadi', 'JOB_NOT_FOUND')
  if (job.rows[0].user_id === ctx.user.id) {
    throw new HttpError(400, "O'z e'loningizga ariza yubora olmaysiz", 'OWN_JOB')
  }
  if (job.rows[0].status !== 'active') {
    throw new HttpError(400, "Bu e'lon faol emas", 'JOB_INACTIVE')
  }
  const existing = await query('SELECT 1 FROM applications WHERE job_id = $1 AND user_id = $2', [
    ctx.params.id,
    ctx.user.id,
  ])
  if (existing.rowCount > 0) {
    throw new HttpError(400, 'Siz bu ishga allaqachon ariza yuborgansiz', 'ALREADY_APPLIED')
  }
  const { rows } = await query(
    `INSERT INTO applications (job_id, user_id, name, phone, message)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [
      ctx.params.id,
      ctx.user.id,
      clean(body.name, 100) || ctx.user.name,
      clean(body.phone, 40) || ctx.user.phone || '',
      clean(body.message, 1000),
    ],
  )
  await query('UPDATE jobs SET applicants = applicants + 1 WHERE id = $1', [ctx.params.id])
  return { application: toApplication(rows[0]) }
}

async function createVideo(ctx) {
  const body = await readBody(ctx.req)
  const url = clean(body.url, 1000)
  const title = clean(body.title, 200)
  if (title.length < 3) throw new HttpError(400, 'Video nomini kiriting', 'BAD_TITLE')
  if (!url) throw new HttpError(400, 'Video havolasini kiriting', 'BAD_URL')
  const source = getVideoEmbed(url)
  if (!source) {
    throw new HttpError(
      400,
      "Bu havolani video sifatida ijro etib bo'lmaydi. YouTube, Vimeo, Instagram, TikTok, Rutube, OK.ru, Dailymotion, Google Drive yoki to'g'ridan-to'g'ri .mp4 havolasini kiriting.",
      'BAD_VIDEO_URL',
    )
  }
  const youtubeId = source.type === 'youtube' ? source.id : ''
  const { rows } = await query(
    `INSERT INTO videos (user_id, title, channel, category, emoji, gradient, youtube_id, url, description)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *`,
    [
      ctx.user.id,
      title,
      clean(body.channel, 100) || ctx.user.name,
      clean(body.category, 60) || 'Agrotexnika',
      clean(body.emoji, 16) || '🎬',
      clean(body.gradient, 120) || 'from-emerald-400 via-green-500 to-teal-600',
      youtubeId,
      url,
      clean(body.description, 2000),
    ],
  )
  return { video: toVideo(rows[0]) }
}

async function deleteVideo(ctx) {
  const existing = await query('SELECT * FROM videos WHERE id = $1', [ctx.params.id])
  const video = existing.rows[0]
  if (!video) throw new HttpError(404, 'Video topilmadi', 'VIDEO_NOT_FOUND')
  if (video.user_id !== ctx.user.id && ctx.user.role !== 'admin') {
    throw new HttpError(403, "Ruxsat yo'q", 'FORBIDDEN')
  }
  await query('DELETE FROM videos WHERE id = $1', [video.id])
  return { deleted: true }
}

async function addReview(ctx) {
  const body = await readBody(ctx.req)
  const targetType = body.targetType === 'service' ? 'service' : 'product'
  const targetId = clean(body.targetId, 60)
  const stars = Math.max(1, Math.min(5, Math.round(Number(body.stars) || 0)))
  const comment = clean(body.comment, 1500)
  if (!targetId) throw new HttpError(400, 'Target topilmadi', 'BAD_TARGET')

  return withTransaction(async (client) => {
    const table = targetType === 'product' ? 'products' : 'services'
    const target = await client.query(`SELECT id FROM ${table} WHERE id = $1`, [targetId])
    if (!target.rows[0]) throw new HttpError(404, 'Element topilmadi', 'NOT_FOUND')
    const { rows } = await client.query(
      `INSERT INTO reviews (user_id, target_type, target_id, stars, comment)
       VALUES ($1,$2,$3,$4,$5)
       ON CONFLICT (user_id, target_type, target_id)
       DO UPDATE SET stars = $4, comment = $5, created_at = now()
       RETURNING *`,
      [ctx.user.id, targetType, targetId, stars, comment],
    )
    const stats = await client.query(
      `SELECT coalesce(avg(stars),0)::numeric(3,2) AS rating, count(*)::int AS count
       FROM reviews WHERE target_type = $1 AND target_id = $2`,
      [targetType, targetId],
    )
    await client.query(
      `UPDATE ${table} SET rating = $1, reviews_count = $2, updated_at = now() WHERE id = $3`,
      [stats.rows[0].rating, stats.rows[0].count, targetId],
    )
    return {
      review: toReview({ ...rows[0], user_name: ctx.user.name }),
      rating: Number(stats.rows[0].rating),
      reviewsCount: stats.rows[0].count,
    }
  })
}

async function sendMessage(ctx) {
  const body = await readBody(ctx.req)
  rateLimit(`message:${getIp(ctx.req)}`, 8, 60 * 60 * 1000)
  const name = clean(body.name, 100)
  const email = normalizeEmail(body.email)
  const message = clean(body.message, 3000)
  if (!name || !isEmail(email) || !message) {
    throw new HttpError(400, "Barcha maydonlarni to'ldiring", 'BAD_MESSAGE')
  }
  const { rows } = await query(
    `INSERT INTO messages (user_id, name, email, subject, message)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [ctx.user?.id || null, name, email, clean(body.subject, 150) || 'Umumiy savol', message],
  )
  return { message: toMessage(rows[0]) }
}

async function markMessageRead(ctx) {
  const { rows } = await query('UPDATE messages SET read = true WHERE id = $1 RETURNING *', [ctx.params.id])
  if (!rows[0]) throw new HttpError(404, 'Xabar topilmadi', 'MESSAGE_NOT_FOUND')
  return { message: toMessage(rows[0]) }
}

async function deleteMessage(ctx) {
  const { rowCount } = await query('DELETE FROM messages WHERE id = $1', [ctx.params.id])
  if (!rowCount) throw new HttpError(404, 'Xabar topilmadi', 'MESSAGE_NOT_FOUND')
  return { deleted: true }
}

async function subscribeNewsletter(ctx) {
  const body = await readBody(ctx.req)
  rateLimit(`newsletter:${getIp(ctx.req)}`, 10, 60 * 60 * 1000)
  const email = normalizeEmail(body.email)
  if (!isEmail(email)) throw new HttpError(400, "Email manzil noto'g'ri", 'BAD_EMAIL')
  const { rowCount } = await query(
    'INSERT INTO subscribers (email) VALUES ($1) ON CONFLICT (email) DO NOTHING',
    [email],
  )
  if (!rowCount) throw new HttpError(409, "Siz allaqachon obuna bo'lgansiz", 'ALREADY_SUBSCRIBED')
  return { email }
}

async function addCard(ctx) {
  const body = await readBody(ctx.req)
  const number = String(body.number || '').replace(/\D/g, '')
  const holder = clean(body.holder, 100)
  if (number.length < 16 || !holder) {
    throw new HttpError(400, "Karta raqami va egasini to'liq kiriting", 'BAD_CARD')
  }
  const { rows } = await query(
    'INSERT INTO payment_cards (card_type, number, holder) VALUES ($1,$2,$3) RETURNING *',
    [clean(body.cardType, 40) || 'UzCard', number, holder],
  )
  return { card: toCard(rows[0]) }
}

async function toggleCard(ctx) {
  const { rows } = await query(
    'UPDATE payment_cards SET active = NOT active WHERE id = $1 RETURNING *',
    [ctx.params.id],
  )
  if (!rows[0]) throw new HttpError(404, 'Karta topilmadi', 'CARD_NOT_FOUND')
  return { card: toCard(rows[0]) }
}

async function deleteCard(ctx) {
  const { rowCount } = await query('DELETE FROM payment_cards WHERE id = $1', [ctx.params.id])
  if (!rowCount) throw new HttpError(404, 'Karta topilmadi', 'CARD_NOT_FOUND')
  return { deleted: true }
}

async function updateSettings(ctx) {
  const body = await readBody(ctx.req)
  const allowed = [
    'siteName',
    'supportPhone',
    'supportEmail',
    'telegram',
    'adminTelegram',
    'commissionRate',
    'featuredPrice',
    'deliveryFee',
    'freeDeliveryFrom',
    'deliveryBasePay',
    'deliveryRatePerKm',
    'workingHours',
    'manualPaymentNote',
    'aiApiKey',
    'smsEmail',
    'smsPassword',
    'smsFrom',
    'cardVerifyUrl',
    'cardVerifyKey',
    'paylovBaseUrl',
    'paylovConsumerKey',
    'paylovConsumerSecret',
    'paylovUsername',
    'paylovPassword',
    'paylovProxyUrl',
  ]
  const numeric = new Set([
    'commissionRate',
    'featuredPrice',
    'deliveryFee',
    'freeDeliveryFrom',
    'deliveryBasePay',
    'deliveryRatePerKm',
  ])
  const secrets = new Set([
    'aiApiKey',
    'smsPassword',
    'cardVerifyKey',
    'paylovConsumerKey',
    'paylovConsumerSecret',
    'paylovUsername',
    'paylovPassword',
    'paylovProxyUrl',
  ])
  for (const key of allowed) {
    if (body[key] === undefined) continue
    if (secrets.has(key)) {
      const value = clean(body[key], 300)
      if (value) {
        await query(
          `INSERT INTO settings (key, value) VALUES ($1, $2::jsonb)
           ON CONFLICT (key) DO UPDATE SET value = $2::jsonb`,
          [key, JSON.stringify(value)],
        )
      } else {
        await query('DELETE FROM settings WHERE key = $1', [key])
      }
      continue
    }
    const value = numeric.has(key) ? Math.max(0, Number(body[key]) || 0) : clean(body[key], 500)
    await query(
      `INSERT INTO settings (key, value) VALUES ($1, $2::jsonb)
       ON CONFLICT (key) DO UPDATE SET value = $2::jsonb`,
      [key, JSON.stringify(value)],
    )
  }
  return { settings: await loadSettings() }
}

async function testPaylovConnection(ctx) {
  const body = await readBody(ctx.req)
  rateLimit(`paylov-test:${ctx.user.id}`, 20, 60 * 60 * 1000)
  const settings = await loadSettings(null, { withSecrets: true })
  const overrides = {}
  for (const key of [
    'paylovBaseUrl',
    'paylovConsumerKey',
    'paylovConsumerSecret',
    'paylovUsername',
    'paylovPassword',
    'paylovProxyUrl',
  ]) {
    const value = clean(body[key], 300)
    if (value) overrides[key] = value
  }
  return paylovTestConnection({ ...settings, ...overrides })
}

async function adminSetRole(ctx) {
  const body = await readBody(ctx.req)
  const role = String(body.role || '')
  if (![...SELF_ROLES, 'admin'].includes(role)) {
    throw new HttpError(400, "Noto'g'ri rol", 'BAD_ROLE')
  }
  if (ctx.params.id === ctx.user.id && role !== 'admin') {
    throw new HttpError(400, "O'zingizning admin rolini olib tashlay olmaysiz", 'SELF_ROLE')
  }
  const target = await query('SELECT * FROM users WHERE id = $1', [ctx.params.id])
  if (!target.rows[0]) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
  if (target.rows[0].role === 'admin' && role !== 'admin') {
    const admins = await query("SELECT count(*)::int AS c FROM users WHERE role = 'admin' AND status = 'active'")
    if (admins.rows[0].c <= 1) throw new HttpError(400, "Kamida bitta admin qolishi kerak", 'LAST_ADMIN')
  }
  const { rows } = await query('UPDATE users SET role = $1, updated_at = now() WHERE id = $2 RETURNING *', [
    role,
    ctx.params.id,
  ])
  return { user: toUser(rows[0], { admin: true }) }
}

async function adminAssignCourier(ctx) {
  const body = await readBody(ctx.req)
  const courierId = body.courierId ? String(body.courierId) : null
  const settings = await loadSettings(null, { withSecrets: true })

  return withTransaction(async (client) => {
    const orderResult = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [ctx.params.id])
    const order = orderResult.rows[0]
    if (!order) throw new HttpError(404, 'Buyurtma topilmadi', 'ORDER_NOT_FOUND')
    if (order.type !== 'product') {
      throw new HttpError(400, "Xizmat buyurtmasiga haydovchi biriktirilmaydi", 'NOT_DELIVERABLE')
    }

    const oldBatchId = order.courier_batch_id

    if (!courierId) {
      await client.query(
        `UPDATE orders SET courier_id = NULL, courier_batch_id = NULL, courier_payout = 0, updated_at = now()
         WHERE id = $1`,
        [order.id],
      )
      if (oldBatchId) await recalcBatch(client, oldBatchId)
    } else {
      const courierResult = await client.query(
        "SELECT * FROM users WHERE id = $1 AND role = 'delivery' AND status = 'active' FOR UPDATE",
        [courierId],
      )
      const courier = courierResult.rows[0]
      if (!courier) {
        throw new HttpError(400, "Yetkazib beruvchi topilmadi yoki bloklangan", 'COURIER_NOT_FOUND')
      }
      if (courier.delivery_status === 'delivering') {
        throw new HttpError(
          400,
          "Haydovchi hozir yo'lda. Boshqa haydovchi tanlang yoki yetkazish tugashini kuting.",
          'COURIER_DELIVERING',
        )
      }

      let batchResult = await client.query(
        `SELECT * FROM courier_batches
         WHERE courier_id = $1 AND status = 'loading'
         ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
        [courierId],
      )
      let batch = batchResult.rows[0]
      if (!batch) {
        const created = await client.query(
          'INSERT INTO courier_batches (courier_id) VALUES ($1) RETURNING *',
          [courierId],
        )
        batch = created.rows[0]
      }
      if (courier.delivery_status !== 'loading') {
        await client.query(
          "UPDATE users SET delivery_status = 'loading', delivery_queue_at = now(), updated_at = now() WHERE id = $1",
          [courierId],
        )
      }

      await client.query(
        `UPDATE orders
         SET courier_id = $1, courier_batch_id = $2, courier_payout = $3, updated_at = now()
         WHERE id = $4`,
        [courierId, batch.id, orderPayout(settings, order.distance_km), order.id],
      )
      await recalcBatch(client, batch.id)
      if (oldBatchId && oldBatchId !== batch.id) await recalcBatch(client, oldBatchId)
    }

    const full = await client.query(
      'SELECT o.*, b.name AS buyer_name FROM orders o JOIN users b ON b.id = o.buyer_id WHERE o.id = $1',
      [ctx.params.id],
    )
    return { order: toOrder(full.rows[0]) }
  })
}

async function adminToggleUser(ctx) {
  if (ctx.params.id === ctx.user.id) {
    throw new HttpError(400, "O'zingizni bloklay olmaysiz", 'SELF_BLOCK')
  }
  const target = await query('SELECT * FROM users WHERE id = $1', [ctx.params.id])
  if (!target.rows[0]) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
  if (target.rows[0].role === 'admin') {
    throw new HttpError(400, "Admin hisobini bloklash mumkin emas", 'ADMIN_BLOCK')
  }
  const next = target.rows[0].status === 'blocked' ? 'active' : 'blocked'
  const { rows } = await query('UPDATE users SET status = $1, updated_at = now() WHERE id = $2 RETURNING *', [
    next,
    ctx.params.id,
  ])
  return { user: toUser(rows[0], { admin: true }) }
}

async function adminAdjustWallet(ctx) {
  if (!isUuid(ctx.params.id)) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
  const body = await readBody(ctx.req)
  const amount = Math.round(Number(body.amount) || 0)
  if (!amount) throw new HttpError(400, 'Summani kiriting', 'BAD_AMOUNT')
  if (!Number.isSafeInteger(amount)) throw new HttpError(400, "Summa juda katta", 'BAD_AMOUNT')
  return withTransaction(async (client) => {
    const target = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [ctx.params.id])
    if (!target.rows[0]) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
    const current = Number(target.rows[0].wallet)
    const next = current + amount
    if (next < 0) {
      throw new HttpError(400, "Hamyon balansidan ko'p summa ayirib bo'lmaydi", 'INSUFFICIENT_WALLET')
    }
    const updated = await client.query('UPDATE users SET wallet = $1, updated_at = now() WHERE id = $2 RETURNING *', [
      next,
      ctx.params.id,
    ])
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, provider, status)
       VALUES ($1,'admin_adjust',$2,$3,$4,'admin','completed')`,
      [
        ctx.params.id,
        next - current,
        next,
        clean(body.note, 300) ||
          (amount > 0
            ? "Administrator tomonidan hamyon to'ldirildi"
            : 'Administrator tomonidan hamyon kamaytirildi'),
      ],
    )
    return { user: toUser(updated.rows[0], { admin: true }) }
  })
}

async function searchWalletRecipients(ctx) {
  const url = new URL(ctx.req.url || '/', 'http://local')
  const q = clean(url.searchParams.get('q'), 60)
  if (q.length < 2) return { recipients: [] }
  rateLimit(`wallet-recipients:${ctx.user.id}`, 60, 60_000)
  const pattern = `%${escapeLike(q)}%`
  const digits = q.replace(/\D/g, '')
  const phonePattern = digits.length >= 3 ? `%${digits}%` : null
  const { rows } = await query(
    `SELECT id, name, email, phone, avatar, avatar_url FROM users
     WHERE id <> $1 AND status = 'active'
       AND (
         name ILIKE $2 ESCAPE '\\'
         OR email ILIKE $2 ESCAPE '\\'
         OR phone ILIKE $2 ESCAPE '\\'
         OR ($5::text IS NOT NULL AND regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g') LIKE $5 ESCAPE '\\')
       )
     ORDER BY
       CASE
         WHEN lower(email) = lower($3) THEN 0
         WHEN name ILIKE $4 ESCAPE '\\' THEN 1
         ELSE 2
       END,
       name ASC
     LIMIT 10`,
    [ctx.user.id, pattern, q, `${escapeLike(q)}%`, phonePattern],
  )
  return {
    recipients: rows.map((row) => ({
      id: row.id,
      name: row.name,
      avatar: row.avatar || '🌱',
      email: maskEmailAddress(row.email),
      phone: maskPhoneNumber(row.phone),
    })),
  }
}

async function createWalletTransfer(ctx) {
  const body = await readBody(ctx.req)
  rateLimit(`wallet-transfer:${ctx.user.id}`, 20, 10 * 60 * 1000)
  const recipientId = String(body.recipientId || '').trim()
  if (!isUuid(recipientId)) {
    throw new HttpError(400, "Qabul qiluvchini tanlang", 'RECIPIENT_REQUIRED')
  }
  if (recipientId === ctx.user.id) {
    throw new HttpError(400, "O'zingizga pul o'tkaza olmaysiz", 'SELF_TRANSFER')
  }
  const rawAmount = Number(body.amount)
  if (!Number.isFinite(rawAmount) || !Number.isInteger(rawAmount)) {
    throw new HttpError(400, "Summani to'g'ri kiriting", 'BAD_AMOUNT')
  }
  if (rawAmount < 1000) throw new HttpError(400, "Minimal o'tkazma 1 000 so'm", 'MIN_TRANSFER')
  if (rawAmount > 50_000_000) {
    throw new HttpError(400, "Bitta o'tkazma uchun maksimal 50 000 000 so'm", 'MAX_TRANSFER')
  }
  const note = clean(body.note, 200)
  const requestId = clean(body.requestId, 80) || randomUUID()
  const password = String(body.password || '')
  if (ctx.user.password_hash) {
    if (!password) {
      throw new HttpError(400, "O'tkazmani tasdiqlash uchun parolingizni kiriting", 'PASSWORD_REQUIRED')
    }
    const valid = await verifyPassword(password, ctx.user.password_hash)
    if (!valid) throw new HttpError(400, "Parol noto'g'ri", 'BAD_PASSWORD')
  }

  return withTransaction(async (client) => {
    const locked = await client.query(
      'SELECT * FROM users WHERE id = ANY($1::uuid[]) ORDER BY id FOR UPDATE',
      [[ctx.user.id, recipientId]],
    )
    const sender = locked.rows.find((row) => row.id === ctx.user.id)
    const recipient = locked.rows.find((row) => row.id === recipientId)
    if (!sender) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')

    const existing = await client.query(
      `SELECT t.*, s.name AS sender_name, r.name AS recipient_name
       FROM wallet_transfers t
       JOIN users s ON s.id = t.sender_id
       JOIN users r ON r.id = t.recipient_id
       WHERE t.sender_id = $1 AND t.request_id = $2`,
      [sender.id, requestId],
    )
    if (existing.rows[0]) {
      return {
        transfer: toWalletTransfer(existing.rows[0]),
        wallet: Number(sender.wallet),
        duplicate: true,
      }
    }

    if (!recipient || recipient.status !== 'active') {
      throw new HttpError(400, "Qabul qiluvchi topilmadi yoki faol emas", 'RECIPIENT_UNAVAILABLE')
    }
    if (Number(sender.wallet) < rawAmount) {
      throw new HttpError(400, "Hamyon balansida yetarli mablag' yo'q", 'INSUFFICIENT_WALLET')
    }

    const daily = await client.query(
      `SELECT coalesce(sum(amount), 0)::bigint AS total FROM wallet_transfers
       WHERE sender_id = $1 AND created_at > now() - interval '24 hours'`,
      [sender.id],
    )
    if (Number(daily.rows[0].total) + rawAmount > 100_000_000) {
      throw new HttpError(400, "Kunlik o'tkazma limiti (100 000 000 so'm) oshib ketadi", 'DAILY_TRANSFER_LIMIT')
    }

    const senderUpdate = await client.query(
      `UPDATE users SET wallet = wallet - $1, updated_at = now()
       WHERE id = $2 AND wallet >= $1 RETURNING wallet`,
      [rawAmount, sender.id],
    )
    if (!senderUpdate.rows[0]) {
      throw new HttpError(400, "Hamyon balansida yetarli mablag' yo'q", 'INSUFFICIENT_WALLET')
    }
    const recipientUpdate = await client.query(
      'UPDATE users SET wallet = wallet + $1, updated_at = now() WHERE id = $2 RETURNING wallet',
      [rawAmount, recipient.id],
    )
    const transferResult = await client.query(
      `INSERT INTO wallet_transfers (sender_id, recipient_id, amount, note, request_id)
       VALUES ($1,$2,$3,$4,$5) RETURNING *`,
      [sender.id, recipient.id, rawAmount, note || null, requestId],
    )
    const transfer = transferResult.rows[0]
    const senderWallet = Number(senderUpdate.rows[0].wallet)
    const recipientWallet = Number(recipientUpdate.rows[0].wallet)
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
       VALUES ($1,'transfer_out',$2,$3,$4,$5,'wallet','completed')`,
      [
        sender.id,
        -rawAmount,
        senderWallet,
        `Hamyon o'tkazmasi → ${recipient.name}${note ? ` · ${note}` : ''}`,
        transfer.id,
      ],
    )
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
       VALUES ($1,'transfer_in',$2,$3,$4,$5,'wallet','completed')`,
      [
        recipient.id,
        rawAmount,
        recipientWallet,
        `Hamyon o'tkazmasi ← ${sender.name}${note ? ` · ${note}` : ''}`,
        transfer.id,
      ],
    )
    return {
      transfer: toWalletTransfer({
        ...transfer,
        sender_name: sender.name,
        recipient_name: recipient.name,
      }),
      wallet: senderWallet,
      duplicate: false,
    }
  })
}

function normalizeCardNumber(value = '') {
  return String(value || '').replace(/\D/g, '')
}

const OTP_PURPOSES = new Set(['card_link', 'card_unlink', 'withdrawal', 'checkout'])

async function sendOtp(ctx) {
  const body = await readBody(ctx.req)
  const purpose = clean(body.purpose, 40)
  if (!OTP_PURPOSES.has(purpose)) {
    throw new HttpError(400, "Tasdiqlash maqsadi noto'g'ri", 'BAD_PURPOSE')
  }
  rateLimit(`otp:${ctx.user.id}`, 20, 60 * 60 * 1000)

  let phone = ''
  if (purpose === 'card_link') {
    phone = normalizePhone(body.phone)
    if (!isValidUzPhone(phone)) {
      throw new HttpError(400, "Telefon raqami noto'g'ri. Masalan: +998 90 123 45 67", 'BAD_PHONE')
    }
  } else {
    if (!ctx.user.card_phone) {
      throw new HttpError(400, "Avval kartani ulang va SMS bilan tasdiqlang", 'CARD_NOT_LINKED')
    }
    phone = normalizePhone(ctx.user.card_phone)
  }

  const settings = await loadSettings(null, { withSecrets: true })
  if (purpose === 'card_link') {
    const provider = cardVerifyProvider(settings)
    if (provider === 'paylov') {
      throw new HttpError(
        400,
        "Karta tasdiqlash kodi Paylov orqali karta ulashni boshlaganda Uzcard/Humo tomonidan yuboriladi.",
        'USE_CARD_START',
      )
    }
    if (!cardVerifyConfigured(settings)) {
      throw new HttpError(
        503,
        "Karta va telefon mosligini tekshirish xizmati sozlanmagan. Karta ulash vaqtincha ishlamaydi. Admin bilan bog'laning.",
        'CARD_VERIFY_NOT_CONFIGURED',
      )
    }
  }
  const result = await issueOtp(
    { query },
    { userId: ctx.user.id, purpose, phone, settings },
  )
  return { ...result, phoneLast4: phone.slice(-4) }
}

async function linkCard(ctx) {
  const body = await readBody(ctx.req)
  const cardNumber = normalizeCardNumber(body.cardNumber)
  const holder = clean(body.cardHolder, 100)
  const phone = normalizePhone(body.phone)
  if (cardNumber.length !== 16) {
    throw new HttpError(400, "Karta raqami 16 xonali bo'lishi kerak", 'BAD_CARD')
  }
  if (!luhnValid(cardNumber)) {
    throw new HttpError(400, "Karta raqami noto'g'ri. Raqamlarni qayta tekshiring.", 'BAD_CARD')
  }
  if (holder.length < 3) {
    throw new HttpError(400, "Karta egasining ismini kiriting", 'BAD_HOLDER')
  }
  if (!isValidUzPhone(phone)) {
    throw new HttpError(400, "Kartaga ulangan telefon raqamini to'g'ri kiriting", 'BAD_PHONE')
  }

  const settings = await loadSettings(null, { withSecrets: true })
  rateLimit(`card-link:${ctx.user.id}`, 10, 60 * 60 * 1000)

  if (cardVerifyProvider(settings) === 'paylov') {
    throw new HttpError(
      400,
      "Paylov karta ulash oqimi faol. Kartani ulash uchun karta ma'lumotlarini yuborib, bank SMS kodini tasdiqlang.",
      'USE_CARD_CONFIRM',
    )
  }

  // Karta raqami va telefon raqami haqiqatan bog'langanini bank/provayder
  // orqali tekshiramiz. Provayder javob bermasa karta ulanmaydi. Tashqi
  // so'rovni DB tranzaksiyasidan tashqarida bajaramiz.
  await verifyCardPhone({ cardNumber, phone, holder, settings })

  return withTransaction(async (client) => {
    const otp = await consumeOtp(client, {
      userId: ctx.user.id,
      purpose: 'card_link',
      otpId: body.otpId,
      code: body.code,
    })
    if (normalizePhone(otp.phone) !== phone) {
      throw new HttpError(400, "Kod boshqa telefon raqamiga yuborilgan", 'OTP_PHONE_MISMATCH')
    }

    const { rows } = await client.query(
      `UPDATE users
       SET card_number = $1, card_holder = $2, card_phone = $3,
           card_provider = 'generic', card_provider_id = NULL,
           card_linked_at = now(), updated_at = now()
       WHERE id = $4 RETURNING *`,
      [cardNumber, holder, phone, ctx.user.id],
    )
    return { user: toUser(rows[0], { self: true }) }
  })
}

function normalizeExpireDate(value = '') {
  const digits = String(value || '').replace(/\D/g, '')
  if (!/^\d{4}$/.test(digits)) return ''
  const year = Number(digits.slice(0, 2))
  const month = Number(digits.slice(2, 4))
  if (month < 1 || month > 12) return ''
  // Karta amal qilish muddati shu oyning oxirigacha.
  const expiresAt = new Date(2000 + year, month, 1)
  if (expiresAt.getTime() <= Date.now()) return ''
  return digits
}

/**
 * Paylov orqali karta ulashni boshlaydi.
 * Paylov createUserCard chaqiruvi Uzcard/Humo protsessing markazi orqali
 * kartaga ulangan telefon raqamiga haqiqiy SMS kod yuboradi. Biz kodni
 * ko'rmaymiz va saqlamaymiz — faqat Paylov qaytargan cid ni sessiyada
 * saqlaymiz.
 */
async function startCardLink(ctx) {
  const body = await readBody(ctx.req)
  const cardNumber = normalizeCardNumber(body.cardNumber)
  const holder = clean(body.cardHolder, 100)
  const phone = normalizePhone(body.phone)
  const expireDate = normalizeExpireDate(body.expireDate)

  if (cardNumber.length !== 16) {
    throw new HttpError(400, "Karta raqami 16 xonali bo'lishi kerak", 'BAD_CARD')
  }
  if (!luhnValid(cardNumber)) {
    throw new HttpError(400, "Karta raqami noto'g'ri. Raqamlarni qayta tekshiring.", 'BAD_CARD')
  }
  if (holder.length < 3) {
    throw new HttpError(400, "Karta egasining ismini kiriting", 'BAD_HOLDER')
  }
  if (!isValidUzPhone(phone)) {
    throw new HttpError(400, "Kartaga ulangan telefon raqamini to'g'ri kiriting", 'BAD_PHONE')
  }
  if (!expireDate) {
    throw new HttpError(400, "Karta amal qilish muddatini MM/YY ko'rinishida kiriting", 'BAD_EXPIRY')
  }

  const settings = await loadSettings(null, { withSecrets: true })
  if (!paylovConfigured(settings)) {
    throw new HttpError(
      503,
      "Paylov provayderi sozlanmagan. Karta ulash vaqtincha ishlamaydi. Admin bilan bog'laning.",
      'CARD_VERIFY_NOT_CONFIGURED',
    )
  }
  rateLimit(`card-start:${ctx.user.id}`, 6, 60 * 60 * 1000)

  // Yangi urinish eski tugallanmagan sessiyalarni bekor qiladi.
  await query(
    `UPDATE card_link_sessions SET status = 'expired'
     WHERE user_id = $1 AND status = 'pending'`,
    [ctx.user.id],
  )

  const created = await paylovCreateUserCard(settings, {
    userId: ctx.user.id,
    cardNumber,
    expireDate,
    phoneNumber: phone,
  })

  const { rows } = await query(
    `INSERT INTO card_link_sessions
      (user_id, provider, provider_card_id, card_number, card_holder, phone,
       otp_phone_masked, expires_at)
     VALUES ($1, 'paylov', $2, $3, $4, $5, $6, now() + interval '10 minutes')
     RETURNING id, expires_at`,
    [
      ctx.user.id,
      created.cardId,
      cardNumber,
      holder,
      phone,
      created.otpSentPhone || `••• •• ${phone.slice(-4)}`,
    ],
  )

  return {
    provider: 'paylov',
    sessionId: rows[0].id,
    expiresAt: rows[0].expires_at,
    otpSentPhone: created.otpSentPhone || `••• •• ${phone.slice(-4)}`,
    phoneLast4: phone.slice(-4),
  }
}

/**
 * Paylov SMS kodini tasdiqlaydi, karta-phone mosligini provayder orqali
 * tekshiradi va kartani foydalanuvchiga ulaydi.
 */
async function confirmCardLink(ctx) {
  const body = await readBody(ctx.req)
  const sessionId = clean(body.sessionId, 60)
  const code = String(body.code || '').replace(/\D/g, '').slice(0, 8)
  if (!sessionId) {
    throw new HttpError(400, 'Karta sessiyasi topilmadi. Formani qayta yuboring.', 'CARD_SESSION_REQUIRED')
  }
  if (code.length < 4) {
    throw new HttpError(400, "SMS kodni to'liq kiriting", 'BAD_OTP')
  }
  rateLimit(`card-confirm:${ctx.user.id}`, 20, 60 * 60 * 1000)

  const { rows } = await query(
    `SELECT * FROM card_link_sessions
     WHERE id = $1 AND user_id = $2 AND provider = 'paylov'`,
    [sessionId, ctx.user.id],
  )
  const session = rows[0]
  if (!session) {
    throw new HttpError(400, 'Karta sessiyasi topilmadi. Formani qayta yuboring.', 'CARD_SESSION_NOT_FOUND')
  }
  if (session.status !== 'pending') {
    throw new HttpError(400, 'Bu sessiya allaqachon ishlatilgan. Yangi kod oling.', 'CARD_SESSION_USED')
  }
  if (new Date(session.expires_at).getTime() <= Date.now()) {
    await query(`UPDATE card_link_sessions SET status = 'expired' WHERE id = $1`, [session.id])
    throw new HttpError(400, 'Sessiya muddati tugagan. Yangi kod oling.', 'CARD_SESSION_EXPIRED')
  }
  if (Number(session.attempts) >= 5) {
    throw new HttpError(429, "Juda ko'p urinish. Yangi kod oling.", 'CARD_OTP_ATTEMPTS')
  }

  const settings = await loadSettings(null, { withSecrets: true })
  if (!paylovConfigured(settings)) {
    throw new HttpError(
      503,
      "Paylov provayderi sozlanmagan. Karta ulash vaqtincha ishlamaydi.",
      'CARD_VERIFY_NOT_CONFIGURED',
    )
  }

  let confirmed
  try {
    confirmed = await paylovConfirmUserCard(settings, {
      cardId: session.provider_card_id,
      otp: code,
      cardName: session.card_holder,
    })
  } catch (error) {
    if (error.code === 'PAYLOV_VALIDATION' || error.code === 'PAYLOV_ERROR') {
      await query(
        `UPDATE card_link_sessions SET attempts = attempts + 1 WHERE id = $1`,
        [session.id],
      )
      throw new HttpError(400, "Tasdiqlash kodi noto'g'ri yoki muddati tugagan.", 'CARD_OTP_INVALID')
    }
    throw error
  }

  const matched = await paylovCheckPhoneMatch(settings, {
    cardId: confirmed.cardId,
    phone: session.phone,
  })
  if (!matched) {
    await query(`UPDATE card_link_sessions SET status = 'failed' WHERE id = $1`, [session.id])
    throw new HttpError(
      400,
      "Karta raqami va telefon raqami mos emas. Bank kartangizga ulangan raqamni kiriting.",
      'CARD_PHONE_MISMATCH',
    )
  }

  return withTransaction(async (client) => {
    const consumed = await client.query(
      `UPDATE card_link_sessions
       SET status = 'confirmed', confirmed_at = now()
       WHERE id = $1 AND status = 'pending'
       RETURNING id`,
      [session.id],
    )
    if (!consumed.rows[0]) {
      throw new HttpError(400, 'Bu sessiya allaqachon ishlatilgan. Yangi kod oling.', 'CARD_SESSION_USED')
    }
    const { rows: userRows } = await client.query(
      `UPDATE users
       SET card_number = $1, card_holder = $2, card_phone = $3,
           card_provider = 'paylov', card_provider_id = $4,
           card_linked_at = now(), updated_at = now()
       WHERE id = $5 RETURNING *`,
      [session.card_number, session.card_holder, session.phone, confirmed.cardId, ctx.user.id],
    )
    return { user: toUser(userRows[0], { self: true }) }
  })
}

async function unlinkCard(ctx) {
  const body = await readBody(ctx.req)
  return withTransaction(async (client) => {
    if (!ctx.user.card_phone) {
      throw new HttpError(400, 'Ulangan karta yo‘q', 'CARD_NOT_LINKED')
    }
    await consumeOtp(client, {
      userId: ctx.user.id,
      purpose: 'card_unlink',
      otpId: body.otpId,
      code: body.code,
    })
    const { rows } = await client.query(
      `UPDATE users
       SET card_number = NULL, card_holder = NULL, card_phone = NULL,
           card_provider = NULL, card_provider_id = NULL,
           card_linked_at = NULL, updated_at = now()
       WHERE id = $1 RETURNING *`,
      [ctx.user.id],
    )
    return { user: toUser(rows[0], { self: true }) }
  })
}

async function createWithdrawal(ctx) {
  const body = await readBody(ctx.req)
  const amount = Math.round(Number(body.amount) || 0)

  if (amount < 1) throw new HttpError(400, "Kamida 1 so'm yechish mumkin", 'BAD_AMOUNT')
  if (amount > MAX_WITHDRAWAL) {
    throw new HttpError(
      400,
      "Bitta so'rovda maksimal 100 000 000 so'm yechish mumkin. Kattaroq summani bir necha so'rovga bo'lib yuboring.",
      'WITHDRAWAL_LIMIT',
    )
  }

  return withTransaction(async (client) => {
    const userResult = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [ctx.user.id])
    const user = userResult.rows[0]
    if (!user) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
    if (!user.card_number || !user.card_phone) {
      throw new HttpError(400, "Avval kartani ulang va SMS bilan tasdiqlang", 'CARD_NOT_LINKED')
    }
    if (Number(user.wallet) < amount) {
      throw new HttpError(400, "Hamyon balansida yetarli mablag' yo'q", 'INSUFFICIENT_WALLET')
    }

    await consumeOtp(client, {
      userId: user.id,
      purpose: 'withdrawal',
      otpId: body.otpId,
      code: body.code,
    })

    // Pul yechishda komissiya olinmaydi. 5% faqat savdo (hamyondan hamyonga
    // o'tkazma) amalga oshganda ushlanadi.
    const commission = 0
    const netAmount = amount
    const id = randomUUID()

    // To'lov kartaga chiqarilishi faqat admin bank o'tkazmasini amalga oshirib,
    // uning hujjat raqamini kiritgach tasdiqlanadi. So'rov yaratilganda summa
    // hamyonda vaqtincha ushlab turiladi.
    await client.query(
      `INSERT INTO withdrawals
        (id, user_id, amount, commission, net_amount, phone, card_number, card_holder,
         status, auto_approved)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'pending',false)`,
      [
        id,
        user.id,
        amount,
        commission,
        netAmount,
        user.card_phone,
        user.card_number,
        user.card_holder || user.name,
      ],
    )

    const updated = await client.query(
      `UPDATE users SET wallet = wallet - $1, updated_at = now()
       WHERE id = $2 AND wallet >= $1 RETURNING wallet`,
      [amount, user.id],
    )
    if (!updated.rows[0]) {
      throw new HttpError(400, "Hamyon balansida yetarli mablag' yo'q", 'INSUFFICIENT_WALLET')
    }

    const balance = Number(updated.rows[0].wallet)
    const last4 = String(user.card_number).slice(-4)
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
       VALUES ($1,'withdrawal',$2,$3,$4,$5,'manual','pending')`,
      [
        user.id,
        -amount,
        balance,
        `Pul yechish so'rovi · •••• ${last4} · komissiyasiz · admin tasdig'i kutilmoqda`,
        id,
      ],
    )

    const row = await client.query(
      'SELECT w.*, u.name AS user_name FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE w.id = $1',
      [id],
    )
    return {
      withdrawal: toWithdrawal(row.rows[0]),
      wallet: balance,
      commission,
      netAmount,
    }
  })
}

async function adminApproveWithdrawal(ctx) {
  if (!isUuid(ctx.params.id)) {
    throw new HttpError(404, "Pul yechish so'rovi topilmadi", 'WITHDRAWAL_NOT_FOUND')
  }
  const body = await readBody(ctx.req)
  const reference = clean(body.reference, 120)
  if (!reference) {
    throw new HttpError(400, "Bank o'tkazmasi raqami yoki chekini kiriting", 'REFERENCE_REQUIRED')
  }
  const note = clean(body.note, 300)
  return withTransaction(async (client) => {
    const result = await client.query('SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE', [ctx.params.id])
    const withdrawal = result.rows[0]
    if (!withdrawal) throw new HttpError(404, "Pul yechish so'rovi topilmadi", 'WITHDRAWAL_NOT_FOUND')
    if (withdrawal.status !== 'pending') {
      throw new HttpError(400, "Bu so'rov allaqachon ko'rib chiqilgan", 'WITHDRAWAL_NOT_PENDING')
    }
    await client.query(
      `UPDATE withdrawals
       SET status = 'approved', payout_ref = $1, paid_at = now(), paid_by = $2,
           reviewed_by = $2, reviewed_at = now(),
           admin_note = CASE WHEN $3 <> '' THEN $3 ELSE admin_note END
       WHERE id = $4`,
      [reference, ctx.user.id, note, withdrawal.id],
    )
    await client.query(
      `UPDATE transactions SET status = 'completed'
       WHERE reference = $1 AND type = 'withdrawal' AND status = 'pending'`,
      [withdrawal.id],
    )
    const row = await client.query(
      'SELECT w.*, u.name AS user_name FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE w.id = $1',
      [withdrawal.id],
    )
    return { withdrawal: toWithdrawal(row.rows[0]) }
  })
}

async function adminRejectWithdrawal(ctx) {
  if (!isUuid(ctx.params.id)) {
    throw new HttpError(404, "Pul yechish so'rovi topilmadi", 'WITHDRAWAL_NOT_FOUND')
  }
  const body = await readBody(ctx.req)
  const reason = clean(body.reason, 300)
  if (!reason) throw new HttpError(400, 'Rad etish sababini kiriting', 'REASON_REQUIRED')
  return withTransaction(async (client) => {
    const result = await client.query('SELECT * FROM withdrawals WHERE id = $1 FOR UPDATE', [ctx.params.id])
    const withdrawal = result.rows[0]
    if (!withdrawal) throw new HttpError(404, "Pul yechish so'rovi topilmadi", 'WITHDRAWAL_NOT_FOUND')
    if (withdrawal.status !== 'pending') {
      throw new HttpError(400, "Bu so'rov allaqachon ko'rib chiqilgan", 'WITHDRAWAL_NOT_PENDING')
    }
    const userResult = await client.query('SELECT * FROM users WHERE id = $1 FOR UPDATE', [withdrawal.user_id])
    if (!userResult.rows[0]) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
    const refund = Number(withdrawal.amount)
    const userUpdate = await client.query(
      'UPDATE users SET wallet = wallet + $1, updated_at = now() WHERE id = $2 RETURNING wallet',
      [refund, withdrawal.user_id],
    )
    const balance = Number(userUpdate.rows[0].wallet)
    await client.query(
      `UPDATE transactions SET status = 'cancelled'
       WHERE reference = $1 AND type = 'withdrawal' AND status = 'pending'`,
      [withdrawal.id],
    )
    await client.query(
      `INSERT INTO transactions (user_id, type, amount, balance_after, description, reference, provider, status)
       VALUES ($1,'withdrawal_refund',$2,$3,$4,$5,'wallet','completed')`,
      [
        withdrawal.user_id,
        refund,
        balance,
        `Pul yechish rad etildi — hamyonga qaytarildi: ${reason}`,
        withdrawal.id,
      ],
    )
    await client.query(
      `UPDATE withdrawals
       SET status = 'rejected', admin_note = $1, reviewed_by = $2, reviewed_at = now(),
           paid_at = NULL, payout_ref = NULL
       WHERE id = $3`,
      [reason, ctx.user.id, withdrawal.id],
    )
    const row = await client.query(
      'SELECT w.*, u.name AS user_name FROM withdrawals w JOIN users u ON u.id = w.user_id WHERE w.id = $1',
      [withdrawal.id],
    )
    return { withdrawal: toWithdrawal(row.rows[0]), refunded: refund, wallet: balance }
  })
}

async function adminSetPassword(ctx) {
  const body = await readBody(ctx.req)
  const password = String(body.password || '')
  if (password && password.length < 8) {
    throw new HttpError(400, "Parol kamida 8 ta belgidan iborat bo'lsin", 'BAD_PASSWORD')
  }
  const target = await query('SELECT id FROM users WHERE id = $1', [ctx.params.id])
  if (!target.rows[0]) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
  const finalPassword = password || `Agro${Math.random().toString(36).slice(2, 8)}!`
  const hash = await hashPassword(finalPassword)
  await query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [hash, ctx.params.id])
  await query('DELETE FROM sessions WHERE user_id = $1', [ctx.params.id])
  return { password: finalPassword }
}

async function confirmPayment(ctx) {
  const settings = await loadSettings(null, { withSecrets: true })
  const result = await withTransaction(async (client) => {
    const payment = await applyPaidPayment(client, ctx.params.id, 'admin')
    await assignPendingOrders(client, settings)
    return { payment: toPayment(payment) }
  })
  return result
}

async function courierMarkFull(ctx) {
  const settings = await loadSettings(null, { withSecrets: true })
  const result = await withTransaction((client) => markBatchFull(client, ctx.user.id, settings))
  return { ...result, batch: toBatch(result.batch) }
}

async function courierMarkDelivered(ctx) {
  const settings = await loadSettings(null, { withSecrets: true })
  const result = await withTransaction((client) => markBatchDelivered(client, ctx.user.id, settings))
  return { ...result, batch: toBatch(result.batch) }
}

async function adminPayBatch(ctx) {
  const batch = await withTransaction((client) => payBatch(client, ctx.params.id))
  return { batch: toBatch(batch) }
}

async function cancelOwnPayment(ctx) {
  if (!isUuid(ctx.params.id)) throw new HttpError(404, "To'lov topilmadi", 'PAYMENT_NOT_FOUND')
  return withTransaction(async (client) => {
    const paymentResult = await client.query(
      'SELECT * FROM payments WHERE id = $1 AND user_id = $2 FOR UPDATE',
      [ctx.params.id, ctx.user.id],
    )
    const payment = paymentResult.rows[0]
    if (!payment) throw new HttpError(404, "To'lov topilmadi", 'PAYMENT_NOT_FOUND')
    if (payment.status !== 'pending') {
      throw new HttpError(400, "Bu to'lovni bekor qilib bo'lmaydi", 'BAD_STATUS')
    }
    await client.query("UPDATE payments SET status = 'cancelled' WHERE id = $1", [payment.id])
    if (payment.purpose === 'order') {
      const orderResult = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [
        payment.reference,
      ])
      const order = orderResult.rows[0]
      if (order && order.status === 'pending') {
        await client.query("UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1", [
          order.id,
        ])
        const items = Array.isArray(order.items) ? order.items : []
        for (const item of items) {
          if (item.type === 'product') {
            await client.query(
              `UPDATE products SET stock = stock + $1, sales = GREATEST(0, sales - $1), updated_at = now()
               WHERE id = $2`,
              [item.qty, item.refId],
            )
          } else if (item.type === 'service') {
            await client.query(
              `UPDATE services SET completed_orders = GREATEST(0, completed_orders - 1), updated_at = now()
               WHERE id = $1`,
              [item.refId],
            )
          }
        }
        if (order.promo_code) await releasePromo(client, order.promo_code)
      }
    }
    if (payment.meta?.promoCode) await releasePromo(client, payment.meta.promoCode)
    return { cancelled: true }
  })
}

async function cancelPayment(ctx) {
  const body = await readBody(ctx.req)
  const result = await withTransaction(async (client) => {
    const paymentResult = await client.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [ctx.params.id])
    const payment = paymentResult.rows[0]
    if (!payment) throw new HttpError(404, "To'lov topilmadi", 'PAYMENT_NOT_FOUND')
    if (payment.status === 'paid') {
      throw new HttpError(400, "To'langan to'lovni bekor qilish uchun buyurtmani bekor qiling", 'PAID_PAYMENT')
    }
    if (payment.status === 'cancelled') return { payment: toPayment(payment) }
    await client.query("UPDATE payments SET status = 'cancelled' WHERE id = $1", [payment.id])
    if (payment.purpose === 'order') {
      const order = await client.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [payment.reference])
      if (order.rows[0] && order.rows[0].status === 'pending') {
        await client.query(
          `UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1`,
          [payment.reference],
        )
        const items = Array.isArray(order.rows[0].items) ? order.rows[0].items : []
        for (const item of items) {
          if (item.type === 'product') {
            await client.query(
              `UPDATE products SET stock = stock + $1, sales = GREATEST(0, sales - $1), updated_at = now()
               WHERE id = $2`,
              [item.qty, item.refId],
            )
          } else if (item.type === 'service') {
            await client.query(
              `UPDATE services SET completed_orders = GREATEST(0, completed_orders - 1), updated_at = now()
               WHERE id = $1`,
              [item.refId],
            )
          }
        }
        if (order.rows[0].promo_code) await releasePromo(client, order.rows[0].promo_code)
      }
    }
    if (payment.meta?.promoCode) await releasePromo(client, payment.meta.promoCode)
    const updated = await client.query('SELECT * FROM payments WHERE id = $1', [payment.id])
    return { payment: toPayment(updated.rows[0]), note: clean(body.note, 300) }
  })
  return result
}

async function resolvePasswordReset(ctx) {
  const body = await readBody(ctx.req)
  return withTransaction(async (client) => {
    const reset = await client.query('SELECT * FROM password_resets WHERE id = $1 FOR UPDATE', [ctx.params.id])
    if (!reset.rows[0]) throw new HttpError(404, "So'rov topilmadi", 'RESET_NOT_FOUND')
    if (reset.rows[0].status !== 'pending') throw new HttpError(400, "So'rov allaqachon ko'rib chiqilgan", 'RESET_DONE')
    const user = await client.query('SELECT * FROM users WHERE id = $1', [reset.rows[0].user_id])
    if (!user.rows[0]) throw new HttpError(404, 'Foydalanuvchi topilmadi', 'USER_NOT_FOUND')
    const password = String(body.password || '') || `Agro${Math.random().toString(36).slice(2, 8)}!`
    if (password.length < 8) throw new HttpError(400, 'Parol juda qisqa', 'BAD_PASSWORD')
    const hash = await hashPassword(password)
    await client.query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [
      hash,
      user.rows[0].id,
    ])
    await client.query('DELETE FROM sessions WHERE user_id = $1', [user.rows[0].id])
    await client.query(
      "UPDATE password_resets SET status = 'resolved', resolved_at = now() WHERE id = $1",
      [reset.rows[0].id],
    )
    return { password, email: reset.rows[0].email }
  })
}

async function rejectPasswordReset(ctx) {
  const { rows } = await query(
    "UPDATE password_resets SET status = 'rejected', resolved_at = now() WHERE id = $1 AND status = 'pending' RETURNING *",
    [ctx.params.id],
  )
  if (!rows[0]) throw new HttpError(404, "So'rov topilmadi", 'RESET_NOT_FOUND')
  return { rejected: true }
}

/* ---------------- Payment provider webhooks ---------------- */

function paymeError(res, id, code, message) {
  send(res, 200, { jsonrpc: '2.0', id, error: { code, message } })
}

function paymeAuthOk(req) {
  const key = process.env.PAYME_KEY
  if (!key) return false
  const header = String(req.headers.authorization || '')
  if (!header.startsWith('Basic ')) return false
  try {
    const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8')
    const [, password] = decoded.split(':')
    return password === key
  } catch {
    return false
  }
}

async function paymeWebhook(ctx) {
  const { req, res } = ctx
  const body = await readBody(req)
  const id = body.id ?? null
  if (!paymeAuthOk(req)) {
    paymeError(res, id, -32504, 'Authorization failed')
    return
  }
  const method = body.method
  const params = body.params || {}

  try {
    if (method === 'CheckPerformTransaction') {
      const payment = await query('SELECT * FROM payments WHERE id = $1', [params.account?.payment_id])
      if (!payment.rows[0]) return paymeError(res, id, -31001, 'Payment not found')
      if (Number(payment.rows[0].amount) * 100 !== Number(params.amount)) {
        return paymeError(res, id, -31003, 'Invalid amount')
      }
      return send(res, 200, { jsonrpc: '2.0', id, result: { allow: true } })
    }

    if (method === 'CreateTransaction') {
      const paymentId = params.account?.payment_id
      return withTransaction(async (client) => {
        const payment = await client.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [paymentId])
        if (!payment.rows[0]) return paymeError(res, id, -31001, 'Payment not found')
        if (payment.rows[0].status === 'paid') return paymeError(res, id, -31008, 'Already paid')
        if (Number(payment.rows[0].amount) * 100 !== Number(params.amount)) {
          return paymeError(res, id, -31003, 'Invalid amount')
        }
        if (payment.rows[0].provider_tx_id && payment.rows[0].provider_tx_id !== params.id) {
          return paymeError(res, id, -31008, 'Transaction busy')
        }
        await client.query('UPDATE payments SET provider_tx_id = $1 WHERE id = $2', [params.id, paymentId])
        return send(res, 200, {
          jsonrpc: '2.0',
          id,
          result: {
            create_time: Number(params.time),
            transaction: params.id,
            state: 1,
          },
        })
      })
    }

    if (method === 'PerformTransaction') {
      return withTransaction(async (client) => {
        const payment = await client.query('SELECT * FROM payments WHERE provider_tx_id = $1 FOR UPDATE', [
          params.id,
        ])
        if (!payment.rows[0]) return paymeError(res, id, -31001, 'Transaction not found')
        const settings = await loadSettings(client, { withSecrets: true })
        const paid = await applyPaidPayment(client, payment.rows[0].id, params.id)
        await assignPendingOrders(client, settings)
        return send(res, 200, {
          jsonrpc: '2.0',
          id,
          result: {
            perform_time: new Date(paid.paid_at || Date.now()).getTime(),
            transaction: params.id,
            state: 2,
          },
        })
      })
    }

    if (method === 'CancelTransaction') {
      return withTransaction(async (client) => {
        const payment = await client.query('SELECT * FROM payments WHERE provider_tx_id = $1 FOR UPDATE', [
          params.id,
        ])
        if (!payment.rows[0]) return paymeError(res, id, -31001, 'Transaction not found')
        if (payment.rows[0].status === 'paid') {
          const order = await client.query('SELECT * FROM orders WHERE id = $1', [payment.rows[0].reference])
          if (order.rows[0] && order.rows[0].status !== 'cancelled') {
            await client.query("UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1", [
              order.rows[0].id,
            ])
          }
        }
        await client.query("UPDATE payments SET status = 'cancelled' WHERE id = $1", [payment.rows[0].id])
        return send(res, 200, {
          jsonrpc: '2.0',
          id,
          result: { cancel_time: Date.now(), transaction: params.id, state: -2 },
        })
      })
    }

    if (method === 'CheckTransaction') {
      const payment = await query('SELECT * FROM payments WHERE provider_tx_id = $1', [params.id])
      if (!payment.rows[0]) return paymeError(res, id, -31001, 'Transaction not found')
      const state = payment.rows[0].status === 'paid' ? 2 : payment.rows[0].status === 'cancelled' ? -2 : 1
      return send(res, 200, {
        jsonrpc: '2.0',
        id,
        result: {
          create_time: new Date(payment.rows[0].created_at).getTime(),
          perform_time: payment.rows[0].paid_at ? new Date(payment.rows[0].paid_at).getTime() : 0,
          cancel_time: 0,
          transaction: params.id,
          state,
          reason: null,
        },
      })
    }

    if (method === 'GetStatement') {
      const { rows } = await query(
        `SELECT * FROM payments WHERE provider = 'payme' AND created_at BETWEEN to_timestamp($1/1000.0) AND to_timestamp($2/1000.0)
         ORDER BY created_at`,
        [params.from || 0, params.to || Date.now()],
      )
      return send(res, 200, {
        jsonrpc: '2.0',
        id,
        result: {
          transactions: rows.map((row) => ({
            id: row.provider_tx_id,
            time: new Date(row.created_at).getTime(),
            amount: Number(row.amount) * 100,
            account: { payment_id: row.id },
            create_time: new Date(row.created_at).getTime(),
            perform_time: row.paid_at ? new Date(row.paid_at).getTime() : 0,
            cancel_time: 0,
            transaction: row.provider_tx_id,
            state: row.status === 'paid' ? 2 : row.status === 'cancelled' ? -2 : 1,
            reason: null,
          })),
        },
      })
    }

    return paymeError(res, id, -32601, 'Method not found')
  } catch (error) {
    console.error('Payme webhook error:', error)
    return paymeError(res, id, -31008, "To'lovni amalga oshirib bo'lmadi")
  }
}

function clickSign({ clickTransId, serviceId, secretKey, merchantTransId, amount, action, signTime }) {
  return createHash('md5')
    .update(`${clickTransId}${serviceId}${secretKey}${merchantTransId}${amount}${action}${signTime}`)
    .digest('hex')
}

async function clickWebhook(ctx, action) {
  const body = await readBody(ctx.req)
  const res = ctx.res
  const serviceId = String(body.service_id || '')
  const secret = process.env.CLICK_SECRET_KEY || ''
  const expected = clickSign({
    clickTransId: body.click_trans_id,
    serviceId,
    secretKey: secret,
    merchantTransId: body.merchant_trans_id,
    amount: body.amount,
    action: body.action,
    signTime: body.sign_time,
  })
  const reply = (error, note, extra = {}) =>
    send(res, 200, { error, error_note: note, ...extra })

  if (!secret) return reply(-1, 'Click sozlanmagan')
  if (!expected || expected !== body.sign_string) return reply(-1, 'Invalid sign')
  if (serviceId !== String(process.env.CLICK_SERVICE_ID)) return reply(-1, 'Invalid service')

  const paymentId = body.merchant_trans_id
  try {
    if (action === 'prepare') {
      const payment = await query('SELECT * FROM payments WHERE id = $1', [paymentId])
      if (!payment.rows[0]) return reply(-5, 'Payment not found')
      if (payment.rows[0].status === 'paid') return reply(-4, 'Already paid')
      if (Number(payment.rows[0].amount) !== Number(body.amount)) return reply(-2, 'Invalid amount')
      return reply(0, 'Success', {
        merchant_trans_id: paymentId,
        click_trans_id: body.click_trans_id,
        merchant_prepare_id: paymentId,
      })
    }

    if (action === 'complete') {
      return withTransaction(async (client) => {
        const payment = await client.query('SELECT * FROM payments WHERE id = $1 FOR UPDATE', [paymentId])
        if (!payment.rows[0]) return reply(-5, 'Payment not found')
        if (Number(payment.rows[0].amount) !== Number(body.amount)) return reply(-2, 'Invalid amount')
        if (Number(body.error) !== 0) {
          await client.query("UPDATE payments SET status = 'cancelled' WHERE id = $1", [paymentId])
          return reply(-9, 'Cancelled by Click')
        }
        await applyPaidPayment(client, paymentId, body.click_trans_id)
        const settings = await loadSettings(client, { withSecrets: true })
        await assignPendingOrders(client, settings)
        return reply(0, 'Success', {
          merchant_trans_id: paymentId,
          click_trans_id: body.click_trans_id,
          merchant_confirm_id: paymentId,
        })
      })
    }
    return reply(-3, 'Unknown action')
  } catch (error) {
    console.error('Click webhook error:', error)
    return reply(-9, "To'lovni amalga oshirib bo'lmadi")
  }
}

/* ---------------- Routing ---------------- */

const routes = []

function route(method, path, handler, options = {}) {
  routes.push({
    method,
    segments: path.split('/').filter(Boolean),
    handler,
    ...options,
  })
}

function matchRoute(routeEntry, segments) {
  if (routeEntry.segments.length !== segments.length) return null
  const params = {}
  for (let index = 0; index < segments.length; index += 1) {
    const expected = routeEntry.segments[index]
    if (expected.startsWith(':')) {
      params[expected.slice(1)] = decodeURIComponent(segments[index])
    } else if (expected !== segments[index]) {
      return null
    }
  }
  return params
}

// Public
route('GET', '/health', async () => {
  await query('SELECT 1')
  return { time: new Date().toISOString() }
}, { public: true })
route('GET', '/bootstrap', bootstrap, { public: true })
route('POST', '/newsletter', subscribeNewsletter, { public: true })
route('POST', '/messages', sendMessage, { public: true })
route('POST', '/promo/validate', validatePromoRoute, { public: true })
route('GET', '/payments/providers', async () => ({ providers: providersConfig() }), { public: true })
route('GET', '/market-prices', marketPrices, { public: true })
route('POST', '/payments/payme', paymeWebhook, { public: true, webhook: true })
route('POST', '/payments/click/prepare', (ctx) => clickWebhook(ctx, 'prepare'), {
  public: true,
  webhook: true,
})
route('POST', '/payments/click/complete', (ctx) => clickWebhook(ctx, 'complete'), {
  public: true,
  webhook: true,
})

// Auth
route('POST', '/auth/register', register, { public: true })
route('POST', '/auth/login', login, { public: true })
route('POST', '/auth/google', googleAuth, { public: true })
route('POST', '/auth/logout', async (ctx) => {
  await destroySession(ctx.req, ctx.res)
  return { signedOut: true }
}, { public: true })
route('GET', '/auth/me', async (ctx) => ({ user: ctx.user ? toUser(ctx.user, { self: true }) : null }), {
  public: true,
})
route('POST', '/auth/forgot', forgotPassword, { public: true })
route('POST', '/auth/password-reset/confirm', confirmPasswordReset, { public: true })
route('POST', '/auth/change-password', changePassword)
route('PATCH', '/profile', updateProfile)
route('POST', '/profile/role', setSelfRole)
route('POST', '/profile/card', linkCard)
route('POST', '/profile/card/start', startCardLink)
route('POST', '/profile/card/confirm', confirmCardLink)
route('POST', '/profile/card/unlink', unlinkCard)
route('POST', '/otp/send', sendOtp)

// User
route('POST', '/cart', addToCart)
route('PATCH', '/cart/:productId', updateCartQty)
route('DELETE', '/cart/:productId', async (ctx) => {
  await query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [
    ctx.user.id,
    ctx.params.productId,
  ])
  return { removed: true }
})
route('DELETE', '/cart', async (ctx) => {
  await query('DELETE FROM cart_items WHERE user_id = $1', [ctx.user.id])
  return { cleared: true }
})
route('POST', '/favorites/:productId', toggleFavorite)
route('POST', '/checkout', checkout)
route('PATCH', '/orders/:id/status', updateOrderStatus)
route('POST', '/plans/purchase', plansRemoved)
route('POST', '/wallet/topup', topUpWallet)
route('GET', '/wallet/recipients', searchWalletRecipients)
route('POST', '/wallet/transfer', createWalletTransfer)
route('POST', '/withdrawals', createWithdrawal)
route('POST', '/courier/batch/full', courierMarkFull)
route('POST', '/courier/batch/delivered', courierMarkDelivered)
route('POST', '/products/:id/promote', promoteProduct)
route('POST', '/ai/consume', consumeAi)
route('POST', '/ai/chat', aiChat)
route('POST', '/payments/:id/cancel', cancelOwnPayment)

// Catalog
route('GET', '/products/:id/image', productImage, { public: true })
route('POST', '/products', createProduct)
route('PATCH', '/products/:id', updateProduct)
route('DELETE', '/products/:id', deleteProduct)
route('POST', '/services', createService)
route('PATCH', '/services/:id', updateService)
route('DELETE', '/services/:id', deleteService)
route('POST', '/jobs', createJob)
route('PATCH', '/jobs/:id', updateJob)
route('DELETE', '/jobs/:id', deleteJob)
route('POST', '/jobs/:id/apply', applyToJob)
route('POST', '/videos', createVideo)
route('DELETE', '/videos/:id', deleteVideo)
route('POST', '/reviews', addReview)

// Admin
route('PATCH', '/admin/users/:id/role', adminSetRole, { admin: true })
route('PATCH', '/admin/orders/:id/courier', adminAssignCourier, { admin: true })
route('PATCH', '/admin/users/:id/status', adminToggleUser, { admin: true })
route('POST', '/admin/users/:id/wallet', adminAdjustWallet, { admin: true })
route('POST', '/admin/courier-batches/:id/pay', adminPayBatch, { admin: true })
route('POST', '/admin/users/:id/password', adminSetPassword, { admin: true })
route('POST', '/admin/payments/:id/confirm', confirmPayment, { admin: true })
route('POST', '/admin/payments/:id/cancel', cancelPayment, { admin: true })
route('POST', '/admin/withdrawals/:id/approve', adminApproveWithdrawal, { admin: true })
route('POST', '/admin/withdrawals/:id/reject', adminRejectWithdrawal, { admin: true })
route('POST', '/admin/password-resets/:id/resolve', resolvePasswordReset, { admin: true })
route('POST', '/admin/password-resets/:id/reject', rejectPasswordReset, { admin: true })
route('PATCH', '/messages/:id/read', markMessageRead, { admin: true })
route('DELETE', '/messages/:id', deleteMessage, { admin: true })
route('POST', '/cards', addCard, { admin: true })
route('PATCH', '/cards/:id/toggle', toggleCard, { admin: true })
route('DELETE', '/cards/:id', deleteCard, { admin: true })
route('PATCH', '/settings', updateSettings, { admin: true })
route('POST', '/admin/siat/sync', adminSyncSiat, { admin: true })
route('POST', '/settings/paylov/test', testPaylovConnection, { admin: true })

export async function handle(req, res) {
  const method = String(req.method || 'GET').toUpperCase()
  const path = getPath(req)
  const segments = path.split('/').filter(Boolean)

  for (const entry of routes) {
    if (entry.method !== method) continue
    const params = matchRoute(entry, segments)
    if (!params) continue

    try {
      if (!entry.webhook && method !== 'GET' && method !== 'HEAD') {
        assertSameOrigin(req)
      }
      let user = null
      if (!entry.webhook) {
        const cookies = parseCookies(req)
        if (cookies.agroserv_session) {
          user = await getAuthUser(req)
          if (user?.status === 'blocked') {
            throw new HttpError(403, 'Hisobingiz bloklangan', 'BLOCKED')
          }
        }
      }
      if (!entry.public && !user) throw new HttpError(401, 'Avval tizimga kiring', 'UNAUTHORIZED')
      if (entry.admin && user?.role !== 'admin') throw new HttpError(403, "Ruxsat yo'q", 'FORBIDDEN')

      const result = await entry.handler({ req, res, user, params })
      if (result !== undefined) ok(res, result)
      return
    } catch (error) {
      handleError(res, error)
      return
    }
  }

  fail(res, 404, 'Endpoint topilmadi', 'NOT_FOUND')
}
