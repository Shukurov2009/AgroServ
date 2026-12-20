import { createHash, randomUUID } from 'node:crypto'
import { handle } from '../api/_lib/router.js'
import { query } from '../api/_lib/db.js'
import { getMarketDataset } from '../api/_lib/siat.js'
import { buildMarketInsight } from '../api/_lib/marketAnalysis.js'

function makeReq({ method = 'GET', path = '/', body, headers = {} }) {
  return {
    method,
    url: path,
    body,
    headers: {
      origin: 'http://localhost:5173',
      host: 'localhost:3000',
      'user-agent': 'agroserv-api-test',
      ...headers,
    },
    socket: { remoteAddress: '127.0.0.1' },
  }
}

function makeRes() {
  return {
    statusCode: 200,
    headers: {},
    payload: null,
    setHeader(key, value) {
      this.headers[key.toLowerCase()] = value
    },
    getHeader(key) {
      return this.headers[key.toLowerCase()]
    },
    end(raw) {
      this.payload = raw ? JSON.parse(raw) : null
    },
  }
}

async function call(method, path, { body, cookie, headers } = {}) {
  const req = makeReq({
    method,
    path,
    body,
    headers: { ...(cookie ? { cookie } : {}), ...(headers || {}) },
  })
  const res = makeRes()
  await handle(req, res)
  const setCookie = res.getHeader('set-cookie')
  const cookieValue = Array.isArray(setCookie)
    ? setCookie.find((value) => value.startsWith('agroserv_session='))
    : setCookie
  return {
    status: res.statusCode,
    data: res.payload,
    cookie: cookieValue ? cookieValue.split(';')[0] : null,
  }
}

function assert(condition, label, detail) {
  if (!condition) {
    console.error(`✗ ${label}`, detail ?? '')
    throw new Error(label)
  }
  console.log(`✓ ${label}`)
}

const suffix = randomUUID().slice(0, 8)
const sellerEmail = `test+seller-${suffix}@example.test`
const buyerEmail = `test+buyer-${suffix}@example.test`
const workerEmail = `test+worker-${suffix}@example.test`
const deliveryEmail = `test+delivery-${suffix}@example.test`
const ogitBuyerEmail = `test+ogitbuyer-${suffix}@example.test`
const password = 'TestParol#2026'
const adminPassword = process.env.TEST_ADMIN_PASSWORD
let promoUsesBefore = null
let adminCookie = null
let adminId = null

async function deleteTestUsers(ids) {
  if (!ids.length) return
  await query('DELETE FROM transactions WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM wallet_transfers WHERE sender_id = ANY($1) OR recipient_id = ANY($1)', [ids])
  await query('DELETE FROM withdrawals WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM payments WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM orders WHERE buyer_id = ANY($1) OR seller_id = ANY($1) OR courier_id = ANY($1)', [ids])
  await query('DELETE FROM courier_batches WHERE courier_id = ANY($1)', [ids])
  await query('DELETE FROM otp_codes WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM products WHERE seller_id = ANY($1)', [ids])
  await query('DELETE FROM services WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM jobs WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM reviews WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM applications WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM cart_items WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM favorites WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM ai_usage WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM password_resets WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM sessions WHERE user_id = ANY($1)', [ids])
  await query('DELETE FROM users WHERE id = ANY($1)', [ids])
}

async function cleanup() {
  const emails = [sellerEmail, buyerEmail, workerEmail, deliveryEmail, ogitBuyerEmail]
  const users = await query('SELECT id FROM users WHERE email = ANY($1)', [emails])
  if (promoUsesBefore !== null) {
    await query('UPDATE promo_codes SET uses = $1 WHERE code = $2', [promoUsesBefore, 'AGRO10'])
  }
  await deleteTestUsers(users.rows.map((row) => row.id))
}

// Oldingi uzilgan testlardan qolgan hisoblarni tozalaymiz — navbat testi izolyatsiyasi uchun.
async function cleanupStaleTestUsers() {
  const users = await query("SELECT id FROM users WHERE email LIKE 'test+%@example.test'")
  await deleteTestUsers(users.rows.map((row) => row.id))
}

try {
  await cleanupStaleTestUsers()
  const promoBefore = await query('SELECT uses FROM promo_codes WHERE code = $1', ['AGRO10'])
  promoUsesBefore = promoBefore.rows[0]?.uses ?? null

  const health = await call('GET', '/api/health')
  assert(health.status === 200 && health.data.ok, 'health endpoint ishlaydi', health)

  const bootstrap = await call('GET', '/api/bootstrap')
  assert(
    bootstrap.status === 200 && Array.isArray(bootstrap.data.products) && bootstrap.data.currentUser === null,
    'public bootstrap ishlaydi',
    bootstrap.data,
  )

  const seller = await call('POST', '/api/auth/register', {
    body: { name: 'Test Sotuvchi', email: sellerEmail, password, role: 'product_seller', region: 'Toshkent' },
  })
  assert(seller.status === 200 && seller.data.user.role === 'product_seller', "sotuvchi rolida ro'yxatdan o'tish", seller)
  const sellerCookie = seller.cookie
  assert(Boolean(sellerCookie), 'session cookie berildi')

  const badRole = await call('POST', '/api/auth/register', {
    body: { name: 'Test Admin', email: `test+admin-${suffix}@example.test`, password, role: 'admin' },
  })
  assert(badRole.status === 400, 'admin rolida ommaviy ro‘yxatdan o‘tish taqiqlangan', badRole)

  const product = await call('POST', '/api/products', {
    cookie: sellerCookie,
    body: {
      title: 'Test pomidor',
      category: 'meva',
      price: 50000,
      stock: 10,
      unit: 'kg',
      description: 'Test mahsulot',
      region: 'Toshkent',
      imageUrl: 'https://example.test/pomidor.jpg',
    },
  })
  assert(product.status === 200 && product.data.product.title === 'Test pomidor', 'mahsulot yaratish', product)
  const productId = product.data.product.id

  const noImageProduct = await call('POST', '/api/products', {
    cookie: sellerCookie,
    body: {
      title: 'Rasmsiz mahsulot',
      category: 'meva',
      price: 10000,
      stock: 1,
      unit: 'kg',
    },
  })
  assert(
    noImageProduct.status === 400 && noImageProduct.data.code === 'BAD_IMAGE',
    'rasmsiz mahsulot rad etiladi',
    noImageProduct,
  )

  const worker = await call('POST', '/api/auth/register', {
    body: { name: 'Test Agronom', email: workerEmail, password, role: 'agronomist', region: 'Toshkent' },
  })
  assert(worker.status === 200 && worker.data.user.role === 'agronomist', "agronom rolida ro'yxatdan o'tish", worker)
  const workerCookie = worker.cookie

  const service = await call('POST', '/api/services', {
    cookie: workerCookie,
    body: {
      type: 'agronomist',
      serviceType: 'Agronom maslahati',
      specialization: 'Pomidor kasalliklari',
      price: 200000,
      unit: 'tashrif',
      region: 'Toshkent',
      description: 'Test xizmat',
    },
  })
  assert(service.status === 200 && service.data.service.price === 200000, 'xizmat yaratish', service)
  const serviceId = service.data.service.id

  const buyer = await call('POST', '/api/auth/register', {
    body: { name: 'Test Xaridor', email: buyerEmail, password, role: 'buyer', region: 'Toshkent' },
  })
  assert(buyer.status === 200 && buyer.data.user.role === 'buyer', "xaridor rolida ro'yxatdan o'tish", buyer)
  const buyerCookie = buyer.cookie

  const delivery = await call('POST', '/api/auth/register', {
    body: { name: 'Test Kuryer', email: deliveryEmail, password, role: 'delivery', region: 'Toshkent' },
  })
  assert(delivery.status === 200 && delivery.data.user.role === 'delivery', "yetkazib beruvchi rolida ro'yxatdan o'tish", delivery)
  const deliveryCookie = delivery.cookie

  const buyerProduct = await call('POST', '/api/products', {
    cookie: buyerCookie,
    body: { title: 'Ruxsatsiz mahsulot', category: 'meva', price: 10000, stock: 1, unit: 'kg' },
  })
  assert(
    buyerProduct.status === 403 && buyerProduct.data.code === 'FORBIDDEN',
    'xaridor mahsulot joylay olmaydi',
    buyerProduct,
  )

  const buyerService = await call('POST', '/api/services', {
    cookie: buyerCookie,
    body: { type: 'worker', serviceType: 'Ruxsatsiz xizmat', price: 10000 },
  })
  assert(
    buyerService.status === 403 && buyerService.data.code === 'FORBIDDEN',
    'xaridor xizmat joylay olmaydi',
    buyerService,
  )

  const wrongPassword = await call('POST', '/api/auth/login', {
    body: { email: buyerEmail, password: 'notogri-parol' },
  })
  assert(wrongPassword.status === 401, "noto'g'ri parol rad etiladi", wrongPassword)

  const shortPassword = await call('POST', '/api/auth/register', {
    body: { name: 'Qisqa Parol', email: `test+short-${suffix}@example.test`, password: '1234567', role: 'buyer' },
  })
  assert(
    shortPassword.status === 400 && shortPassword.data.code === 'BAD_PASSWORD',
    '8 belgidan qisqa parol rad etiladi',
    shortPassword,
  )

  const google = await call('POST', '/api/auth/google', { body: { credential: 'fake-google-token' } })
  if (process.env.GOOGLE_CLIENT_ID) {
    assert(
      google.status === 401 && google.data.code === 'BAD_GOOGLE_TOKEN',
      "soxta Google token rad etiladi",
      google,
    )
  } else {
    assert(
      google.status === 503 && google.data.code === 'GOOGLE_NOT_CONFIGURED',
      'Google sozlanmaganini aniq qaytaradi',
      google,
    )
  }

  if (adminPassword) {
    const admin = await call('POST', '/api/auth/login', {
      body: { email: 'admin@agroserv.uz', password: adminPassword },
    })
    assert(admin.status === 200 && admin.data.user.role === 'admin', 'admin login ishlaydi', admin)
    adminCookie = admin.cookie
    adminId = admin.data.user.id

    const overdraw = await call('POST', `/api/admin/users/${buyer.data.user.id}/wallet`, {
      cookie: adminCookie,
      body: { amount: -100, note: 'API test overdraft' },
    })
    assert(
      overdraw.status === 400 && overdraw.data.code === 'INSUFFICIENT_WALLET',
      'admin balansdan ko‘p summa ayira olmaydi',
      overdraw,
    )

    const adjust = await call('POST', `/api/admin/users/${buyer.data.user.id}/wallet`, {
      cookie: adminCookie,
      body: { amount: 1000000, note: 'API test' },
    })
    assert(adjust.status === 200 && adjust.data.user.wallet === 1000000, 'admin hamyon to‘ldirdi', adjust)

    const buyerBootstrap = await call('GET', '/api/bootstrap', { cookie: buyerCookie })
    assert(
      buyerBootstrap.status === 200 && buyerBootstrap.data.currentUser.wallet === 1000000,
      'xaridor balansi real DB‘dan',
      buyerBootstrap.data.currentUser,
    )

    const checkout = await call('POST', '/api/checkout', {
      cookie: buyerCookie,
      body: {
        method: 'wallet',
        items: [{ type: 'product', refId: productId, qty: 2 }],
        info: { name: 'Test Xaridor', phone: '+998901112233', address: 'Toshkent, test', note: '' },
        promoCode: 'AGRO10',
        clearCartAfter: true,
      },
    })
    assert(
      checkout.status === 200 && checkout.data.order.total === 110000,
      'checkout wallet ishlaydi',
      checkout,
    )
    assert(
      checkout.data.order.courierId === delivery.data.user.id,
      'buyurtma avtomatik navbatdagi kuryerga biriktirildi',
      checkout.data.order,
    )

    const courierAssign = await call('PATCH', `/api/admin/orders/${checkout.data.order.id}/courier`, {
      cookie: adminCookie,
      body: { courierId: delivery.data.user.id },
    })
    assert(
      courierAssign.status === 200 && courierAssign.data.order.courierId === delivery.data.user.id,
      'admin buyurtmaga kuryer biriktirdi',
      courierAssign,
    )

    const courierBootstrap = await call('GET', '/api/bootstrap', { cookie: deliveryCookie })
    assert(
      courierBootstrap.status === 200 &&
        courierBootstrap.data.orders.some((order) => order.id === checkout.data.order.id),
      'kuryer biriktirilgan buyurtmani ko‘radi',
      courierBootstrap.data.orders,
    )
    assert(
      courierBootstrap.data.currentUser.deliveryStatus === 'loading' &&
        courierBootstrap.data.courierBatches.some((batch) => batch.status === 'loading'),
      'kuryer yuk yig‘ish holatida va faol partiya bor',
      {
        status: courierBootstrap.data.currentUser.deliveryStatus,
        batches: courierBootstrap.data.courierBatches,
      },
    )

    const markFull = await call('POST', '/api/courier/batch/full', {
      cookie: deliveryCookie,
      body: {},
    })
    assert(
      markFull.status === 200 &&
        markFull.data.batch.status === 'delivering' &&
        markFull.data.batch.orderCount >= 1,
      '«Mashina to‘ldi» partiyani yo‘lga chiqaradi',
      markFull,
    )

    const courierComplete = await call('PATCH', `/api/orders/${checkout.data.order.id}/status`, {
      cookie: deliveryCookie,
      body: { status: 'completed' },
    })
    assert(
      courierComplete.status === 403 && courierComplete.data.code === 'FORBIDDEN',
      'kuryer buyurtmani yakunlay olmaydi',
      courierComplete,
    )

    const markDelivered = await call('POST', '/api/courier/batch/delivered', {
      cookie: deliveryCookie,
      body: {},
    })
    assert(
      markDelivered.status === 200 &&
        markDelivered.data.batch.status === 'delivered' &&
        markDelivered.data.deliveredCount >= 1,
      '«Buyurtmalar topshirildi» partiyani yakunlaydi',
      markDelivered,
    )

    const courierAfterDelivered = await call('GET', '/api/bootstrap', { cookie: deliveryCookie })
    const deliveredOrder = courierAfterDelivered.data.orders.find(
      (order) => order.id === checkout.data.order.id,
    )
    assert(
      ['idle', 'loading'].includes(courierAfterDelivered.data.currentUser.deliveryStatus) &&
        deliveredOrder?.status === 'completed',
      'yetkazgandan keyin kuryer bo‘shaydi va buyurtma yakunlanadi',
      {
        status: courierAfterDelivered.data.currentUser.deliveryStatus,
        order: deliveredOrder,
      },
    )

    const payBatchResult = await call(
      'POST',
      `/api/admin/courier-batches/${markDelivered.data.batch.id}/pay`,
      { cookie: adminCookie, body: {} },
    )
    assert(
      payBatchResult.status === 200 && payBatchResult.data.batch.paid,
      'admin kuryer haqini hamyoniga o‘tkazadi',
      payBatchResult,
    )

    const courierPaid = await call('GET', '/api/bootstrap', { cookie: deliveryCookie })
    assert(
      courierPaid.data.currentUser.wallet === markDelivered.data.batch.payout,
      'kuryer haqi hamyon balansiga qo‘shildi',
      {
        wallet: courierPaid.data.currentUser.wallet,
        payout: markDelivered.data.batch.payout,
      },
    )

    const sellerBootstrap = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
    assert(
      sellerBootstrap.status === 200 && sellerBootstrap.data.currentUser.wallet > 0,
      'sotuvchi hamyoniga tushum yozildi',
      sellerBootstrap.data.currentUser,
    )
    const sellerProduct = sellerBootstrap.data.products.find((item) => item.id === productId)
    assert(sellerProduct.stock === 8 && sellerProduct.sales === 2, 'ombor va savdo yangilandi', sellerProduct)

    const adminBootstrap = await call('GET', '/api/bootstrap', { cookie: adminCookie })
    assert(
      adminBootstrap.status === 200 &&
        adminBootstrap.data.users.length >= 3 &&
        adminBootstrap.data.orders.length >= 1 &&
        adminBootstrap.data.payments.length >= 1,
      'admin panel real DB ma’lumotlarini oladi',
      {
        users: adminBootstrap.data.users.length,
        orders: adminBootstrap.data.orders.length,
        payments: adminBootstrap.data.payments.length,
      },
    )

    const plan = await call('POST', '/api/plans/purchase', {
      cookie: sellerCookie,
      body: { planId: 'plus', billing: 'monthly', method: 'wallet' },
    })
    assert(
      plan.status === 410 && plan.data.code === 'PLANS_REMOVED',
      'obuna tariflari butunlay olib tashlangan',
      plan,
    )

    const sellerAfterPlan = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
    assert(
      sellerAfterPlan.data.currentUser.plan === 'free' && !sellerAfterPlan.data.currentUser.planExpiresAt,
      'sotuvchi bepul rejimda qoladi',
      sellerAfterPlan.data.currentUser,
    )

    const promo = await call('POST', '/api/promo/validate', {
      body: { code: 'AGRO10', scope: 'order', amount: 500000 },
    })
    assert(promo.status === 200 && promo.data.discount === 50000, 'promo kod serverda tekshiriladi', promo)

    const complete = await call('PATCH', `/api/orders/${checkout.data.order.id}/status`, {
      cookie: adminCookie,
      body: { status: 'completed' },
    })
    assert(complete.status === 200 && complete.data.order.status === 'completed', 'buyurtma yakunlash', complete)

    const orderInfo = {
      name: 'Test Xaridor',
      phone: '+998901112233',
      address: 'Toshkent, test',
      note: '',
    }

    const manualOrder = await call('POST', '/api/checkout', {
      cookie: buyerCookie,
      body: {
        method: 'manual',
        items: [{ type: 'product', refId: productId, qty: 1 }],
        info: orderInfo,
      },
    })
    assert(
      manualOrder.status === 200 &&
        manualOrder.data.order.paymentStatus === 'pending' &&
        manualOrder.data.payment?.status === 'pending',
      'manual buyurtma pending yaratildi',
      manualOrder,
    )
    const manualPaymentId = manualOrder.data.payment.id

    const confirmManual = await call('POST', `/api/admin/payments/${manualPaymentId}/confirm`, {
      cookie: adminCookie,
    })
    assert(
      confirmManual.status === 200 && confirmManual.data.payment.status === 'paid',
      'admin manual to‘lovni tasdiqladi',
      confirmManual,
    )

    const afterManual = await call('GET', '/api/bootstrap', { cookie: adminCookie })
    const confirmedOrder = afterManual.data.orders.find((order) => order.id === manualOrder.data.order.id)
    assert(
      confirmedOrder?.status === 'processing' && confirmedOrder?.paymentStatus === 'paid',
      'manual to‘lov buyurtmani faollashtirdi',
      confirmedOrder,
    )
    const stockBeforeCancel = afterManual.data.products.find((item) => item.id === productId).stock

    const cancelOrder = await call('POST', '/api/checkout', {
      cookie: buyerCookie,
      body: {
        method: 'manual',
        items: [{ type: 'product', refId: productId, qty: 1 }],
        info: orderInfo,
      },
    })
    assert(cancelOrder.status === 200 && cancelOrder.data.payment?.id, 'bekor qilish uchun buyurtma yaratildi', cancelOrder)

    const cancelManual = await call('POST', `/api/admin/payments/${cancelOrder.data.payment.id}/cancel`, {
      cookie: adminCookie,
      body: { note: 'API test bekor qilish' },
    })
    assert(
      cancelManual.status === 200 && cancelManual.data.payment.status === 'cancelled',
      'admin manual to‘lovni bekor qildi',
      cancelManual,
    )

    const afterCancel = await call('GET', '/api/bootstrap', { cookie: adminCookie })
    const cancelledOrder = afterCancel.data.orders.find((order) => order.id === cancelOrder.data.order.id)
    const stockAfterCancel = afterCancel.data.products.find((item) => item.id === productId).stock
    assert(
      cancelledOrder?.status === 'cancelled' && stockAfterCancel === stockBeforeCancel,
      'bekor qilinganda ombor qaytarildi',
      { cancelledOrder, stockBeforeCancel, stockAfterCancel },
    )

    const ownCancelOrder = await call('POST', '/api/checkout', {
      cookie: buyerCookie,
      body: {
        method: 'manual',
        items: [{ type: 'product', refId: productId, qty: 1 }],
        info: orderInfo,
      },
    })
    assert(
      ownCancelOrder.status === 200 && ownCancelOrder.data.payment?.id,
      'foydalanuvchi bekor qilishi uchun buyurtma yaratildi',
      ownCancelOrder,
    )
    const stockBeforeOwnCancel = afterCancel.data.products.find((item) => item.id === productId).stock
    const ownCancel = await call('POST', `/api/payments/${ownCancelOrder.data.payment.id}/cancel`, {
      cookie: buyerCookie,
    })
    assert(
      ownCancel.status === 200 && ownCancel.data.cancelled,
      'foydalanuvchi o‘z to‘lovini bekor qiladi',
      ownCancel,
    )
    const afterOwnCancel = await call('GET', '/api/bootstrap', { cookie: adminCookie })
    const ownCancelledOrder = afterOwnCancel.data.orders.find(
      (order) => order.id === ownCancelOrder.data.order.id,
    )
    const stockAfterOwnCancel = afterOwnCancel.data.products.find((item) => item.id === productId).stock
    assert(
      ownCancelledOrder?.status === 'cancelled' && stockAfterOwnCancel === stockBeforeOwnCancel,
      'foydalanuvchi bekor qilganda ombor qaytarildi',
      { ownCancelledOrder, stockBeforeOwnCancel, stockAfterOwnCancel },
    )

    const cashOrder = await call('POST', '/api/checkout', {
      cookie: buyerCookie,
      body: {
        method: 'cash',
        items: [{ type: 'product', refId: productId, qty: 1 }],
        info: orderInfo,
      },
    })
    assert(
      cashOrder.status === 200 && cashOrder.data.order.paymentStatus === 'pending' && !cashOrder.data.payment,
      'naqd buyurtma pending yaratildi',
      cashOrder,
    )

    const sellerBeforeCash = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
    const walletBeforeCash = sellerBeforeCash.data.currentUser.wallet
    const completeCash = await call('PATCH', `/api/orders/${cashOrder.data.order.id}/status`, {
      cookie: adminCookie,
      body: { status: 'completed' },
    })
    assert(
      completeCash.status === 200 &&
        completeCash.data.order.status === 'completed' &&
        completeCash.data.order.paymentStatus === 'paid',
      'naqd buyurtma yakunlandi',
      completeCash,
    )

    const sellerAfterCash = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
    assert(
      cashOrder.data.order.platformFee === 2500 &&
        sellerAfterCash.data.currentUser.wallet === walletBeforeCash - cashOrder.data.order.platformFee,
      'naqd savdoda 5% komissiya yechildi',
      {
        walletBeforeCash,
        walletAfterCash: sellerAfterCash.data.currentUser.wallet,
        fee: cashOrder.data.order.platformFee,
      },
    )

    const serviceOrder = await call('POST', '/api/checkout', {
      cookie: buyerCookie,
      body: {
        method: 'wallet',
        items: [{ type: 'service', refId: serviceId, qty: 1 }],
        info: orderInfo,
      },
    })
    assert(
      serviceOrder.status === 200 &&
        serviceOrder.data.order.total === 200000 &&
        serviceOrder.data.order.items[0]?.type === 'service',
      'xizmat buyurtmasi wallet orqali ishlaydi',
      serviceOrder,
    )

    const workerBootstrap = await call('GET', '/api/bootstrap', { cookie: workerCookie })
    assert(
      serviceOrder.data.order.platformFee === 10000 &&
        workerBootstrap.data.currentUser.wallet === 200000 - serviceOrder.data.order.platformFee,
      'xizmat sotuvchisiga tushum yozildi (5% komissiya)',
      workerBootstrap.data.currentUser,
    )
    const serviceAfterOrder = workerBootstrap.data.services.find((item) => item.id === serviceId)
    assert(serviceAfterOrder?.completedOrders >= 1, 'xizmat buyurtmalari hisoblandi', serviceAfterOrder)

    const forgot = await call('POST', '/api/auth/forgot', { body: { email: buyerEmail } })
    assert(forgot.status === 200, 'parol tiklash so‘rovi yaratildi', forgot)

    const resetBootstrap = await call('GET', '/api/bootstrap', { cookie: adminCookie })
    const resetRequest = resetBootstrap.data.passwordResets.find(
      (reset) => reset.email === buyerEmail && reset.status === 'pending',
    )
    assert(Boolean(resetRequest), 'admin parol so‘rovini ko‘radi', resetRequest)

    const resolved = await call('POST', `/api/admin/password-resets/${resetRequest.id}/resolve`, {
      cookie: adminCookie,
      body: { password: 'YangiParol#2026' },
    })
    assert(
      resolved.status === 200 && resolved.data.password === 'YangiParol#2026',
      'admin yangi parol yaratdi',
      resolved,
    )

    const oldSession = await call('GET', '/api/bootstrap', { cookie: buyerCookie })
    assert(oldSession.data.currentUser === null, 'parol tiklanganda eski sessiyalar o‘chirildi', oldSession.data.currentUser)

    const relogin = await call('POST', '/api/auth/login', {
      body: { email: buyerEmail, password: 'YangiParol#2026' },
    })
    assert(relogin.status === 200, 'yangi parol bilan kirish ishlaydi', relogin)

    const badToken = await call('POST', '/api/auth/password-reset/confirm', {
      body: { token: 'not-a-real-reset-token-1234567890', password: 'YangiParol#2026' },
    })
    assert(badToken.status === 400, "noto'g'ri tiklash havolasi rad etiladi", badToken)

    const shortReset = await call('POST', '/api/auth/password-reset/confirm', {
      body: { token: 'not-a-real-reset-token-1234567890', password: '123' },
    })
    assert(shortReset.status === 400, 'qisqa yangi parol rad etiladi', shortReset)

    const resetToken = `test-${randomUUID()}`
    const resetTokenHash = createHash('sha256').update(resetToken).digest('hex')
    const buyerRow = await query('SELECT id FROM users WHERE email = $1', [buyerEmail])
    await query(
      `INSERT INTO password_resets (user_id, email, status, token_hash, expires_at, note)
       VALUES ($1, $2, 'pending', $3, now() + interval '30 minutes', 'test')`,
      [buyerRow.rows[0].id, buyerEmail, resetTokenHash],
    )
    const confirmed = await call('POST', '/api/auth/password-reset/confirm', {
      body: { token: resetToken, password: 'HavolaParol#2026' },
    })
    assert(confirmed.status === 200, 'email havolasi orqali parol yangilanadi', confirmed)

    const reloginHavola = await call('POST', '/api/auth/login', {
      body: { email: buyerEmail, password: 'HavolaParol#2026' },
    })
    assert(reloginHavola.status === 200, 'havola orqali yangilangan parol ishlaydi', reloginHavola)

    const reused = await call('POST', '/api/auth/password-reset/confirm', {
      body: { token: resetToken, password: 'BoshqaParol#2026' },
    })
    assert(reused.status === 400, 'ishlatilgan havola qayta ishlamaydi', reused)
  } else {
    console.log('- TEST_ADMIN_PASSWORD berilmagan, admin oqimi o‘tkazib yuborildi')
  }

  const aiChat = await call('POST', '/api/ai/chat', {
    cookie: sellerCookie,
    body: { message: "Pomidor ko'chatini qanday ekish kerak? Barcha usullarini ayt." },
  })
  if (aiChat.status === 200) {
    assert(
      typeof aiChat.data.reply === 'string' && aiChat.data.reply.length > 0,
      'AI chat javob beradi',
      aiChat,
    )
    assert(Boolean(aiChat.data.source), 'AI javob manbasi qaytadi', aiChat.data.source)
  } else {
    assert(
      aiChat.status === 503 && aiChat.data.code === 'AI_UNAVAILABLE',
      'AI ishlamaganda aniq xato qaytadi',
      aiChat,
    )
    assert(
      String(aiChat.data.error || '').includes('adminga'),
      "AI xatosida foydalanuvchi adminga yo'naltiriladi",
      aiChat.data.error,
    )
    assert(
      !String(aiChat.data.error || '').includes('Gemini API kalitini'),
      "AI xatosida sozlash yo'riqnomasi ko'rsatilmaydi",
      aiChat.data.error,
    )
  }

  const aiBadImage = await call('POST', '/api/ai/chat', {
    cookie: sellerCookie,
    body: { message: 'Rasmni tahlil qil', imageDataUrl: 'data:text/plain;base64,AAAA' },
  })
  assert(aiBadImage.status === 400, "AI noto'g'ri rasm formatini rad etadi", aiBadImage)

  const aiOffTopic = await call('POST', '/api/ai/chat', {
    cookie: sellerCookie,
    body: { message: 'Python dasturlashni qanday o‘rganaman?' },
  })
  assert(
    aiOffTopic.status === 200 && aiOffTopic.data.offTopic === true,
    "AI agro bo'lmagan savolni rad etadi",
    aiOffTopic,
  )

  const publicSettingsNow = (await call('GET', '/api/bootstrap')).data.settings || {}

  // Karta- telefon mosligi faqat real provayder orqali tekshiriladi.
  if (!publicSettingsNow.cardVerifyConfigured) {
    const cardOtp = await call('POST', '/api/otp/send', {
      cookie: sellerCookie,
      body: { purpose: 'card_link', phone: '+998901234567' },
    })
    assert(
      cardOtp.status === 503 && cardOtp.data.code === 'CARD_VERIFY_NOT_CONFIGURED',
      "provayder bo'lmasa karta uchun SMS kod yuborilmaydi",
      cardOtp,
    )
    assert(
      !('testCode' in cardOtp.data) && !/\b\d{6}\b/.test(JSON.stringify(cardOtp.data)),
      'OTP javobida tasdiqlash kodi qaytmaydi',
      cardOtp.data,
    )

    const cardBlocked = await call('POST', '/api/profile/card', {
      cookie: sellerCookie,
      body: {
        cardNumber: '8600123456789012',
        cardHolder: 'Test Sotuvchi',
        phone: '+998901234567',
        otpId: randomUUID(),
        code: '000000',
      },
    })
    assert(
      cardBlocked.status === 503 && cardBlocked.data.code === 'CARD_VERIFY_NOT_CONFIGURED',
      "provaydersiz karta ulanmaydi",
      cardBlocked,
    )
  } else {
    console.log('- Karta tekshiruv provayderi sozlangan, bloklash testi o‘tkazib yuborildi')
  }

  const sellerRow = await query('SELECT id FROM users WHERE email = $1', [sellerEmail])
  const workerRow = await query('SELECT id FROM users WHERE email = $1', [workerEmail])
  const sellerId = sellerRow.rows[0].id
  const workerId = workerRow.rows[0].id

  // --- SIAT STAT bozor narxlari API va tahlil moduli ---
  const marketList = await call('GET', '/api/market-prices')
  assert(
    marketList.status === 200 &&
      marketList.data.productCount >= 40 &&
      marketList.data.products.length >= 40 &&
      marketList.data.source?.name === 'SIAT STAT' &&
      marketList.data.source?.datasetCode === '1.11.03.0002' &&
      /^\d{4}-\d{2}$/.test(marketList.data.latestPeriod || '') &&
      marketList.data.periods.length >= 100,
    'SIAT bozor mahsulotlari ro‘yxati qaytadi',
    {
      status: marketList.status,
      count: marketList.data?.productCount,
      latest: marketList.data?.latestPeriod,
    },
  )

  const appleSummary = marketList.data.products.find((item) => item.code === '0040')
  const eggSummary = marketList.data.products.find((item) => item.code === '034')
  assert(
    appleSummary?.unit === '1 kg' &&
      eggSummary?.unit === '10 dona' &&
      appleSummary?.latest?.price > 0 &&
      eggSummary?.latest?.price > 0,
    "SIAT mahsulotlarining o'lchov birligi va oxirgi narxi to'g'ri qaytadi",
    { apple: appleSummary, egg: eggSummary },
  )

  const appleDetail = await call('GET', '/api/market-prices?code=0040')
  const appleAnalysis = appleDetail.data?.analysis
  assert(
    appleDetail.status === 200 &&
      appleDetail.data.product?.code === '0040' &&
      appleDetail.data.product.prices.length >= 100 &&
      appleDetail.data.product.prices.at(-1).period === appleDetail.data.product.latest.period &&
      appleAnalysis?.seasonal?.peakMonths?.length === 3 &&
      appleAnalysis?.seasonal?.troughMonths?.length === 3 &&
      appleAnalysis.influencers.length > 0,
    'SIAT mahsulot tafsiloti, to‘liq narxlar va mavsumiy tahlilni qaytaradi',
    {
      status: appleDetail.status,
      prices: appleDetail.data?.product?.prices?.length,
      peak: appleAnalysis?.seasonal?.peakMonths,
      influencers: appleAnalysis?.influencers?.length,
    },
  )

  const missingMarket = await call('GET', '/api/market-prices?code=yoq')
  assert(
    missingMarket.status === 404 && missingMarket.data.code === 'MARKET_PRODUCT_NOT_FOUND',
    "mavjud bo'lmagan SIAT mahsuloti 404 qaytaradi",
    missingMarket,
  )

  const dataset = await getMarketDataset()
  const appleInsight = buildMarketInsight('Olmani qachon sotish kerak?', dataset)
  assert(
    appleInsight?.hasTarget &&
      appleInsight.targetCodes.includes('0040') &&
      appleInsight.analyses[0].seasonal?.peakMonths?.length === 3 &&
      appleInsight.analyses[0].seasonal?.troughMonths?.length === 3 &&
      appleInsight.analyses[0].influencers.length > 0 &&
      appleInsight.fallbackReply.includes('SIAT STAT') &&
      appleInsight.fallbackReply.includes('/kg'),
    'SIAT tahlili olma uchun cho‘qqi, pasayish va ta’sir qiluvchi mahsulotlarni aniqlaydi',
    { codes: appleInsight?.targetCodes, fallback: appleInsight?.fallbackReply?.slice(0, 200) },
  )

  const flourInsight = buildMarketInsight("Bug'doy narxi va un narxi qanday bog'liq?", dataset)
  assert(
    flourInsight?.targetCodes.includes('0004') && flourInsight.targetCodes.includes('0012'),
    "SIAT tahlili bir nechta mahsulotni va un iborasini taniydi",
    flourInsight?.targetCodes,
  )

  const eggInsight = buildMarketInsight("Tuxum narxi qachon ko'tariladi?", dataset)
  assert(
    eggInsight?.analyses?.[0]?.unit === '10 dona' &&
      eggInsight.fallbackReply.includes('/10 dona'),
    'tuxum tahlilida 10 dona birligi ishlatiladi',
    eggInsight?.fallbackReply?.slice(0, 180),
  )

  assert(
    buildMarketInsight("Bug'doyni qanday o'g'itlash kerak?", dataset) === null,
    "agronomik o'g'itlash savoli bozor tahliliga tortilmaydi",
  )

  const aiMarket = await call('POST', '/api/ai/chat', {
    cookie: sellerCookie,
    body: { message: 'Olmani qachon sotish kerak?' },
  })
  assert(
    aiMarket.status === 200 &&
      aiMarket.data.offTopic === false &&
      typeof aiMarket.data.reply === 'string' &&
      aiMarket.data.reply.length >= 120 &&
      /\d/.test(aiMarket.data.reply) &&
      [
        'siat',
        'gemini',
        'groq',
        'openrouter',
        'openai',
        'llm7',
        'ovh',
        'pollinations',
        'cache',
      ].includes(aiMarket.data.source),
    'AI bozor savoliga SIAT tahlili asosida javob beradi',
    {
      status: aiMarket.status,
      source: aiMarket.data?.source,
      provider: aiMarket.data?.provider,
      reply: aiMarket.data?.reply?.slice(0, 200),
    },
  )

  const anonSiatSync = await call('POST', '/api/admin/siat/sync')
  assert(anonSiatSync.status === 401, 'SIAT sinxronlash tizimga kirishni talab qiladi', anonSiatSync)
  const sellerSiatSync = await call('POST', '/api/admin/siat/sync', { cookie: sellerCookie })
  assert(sellerSiatSync.status === 403, 'oddiy foydalanuvchi SIAT sinxronlay olmaydi', sellerSiatSync)

  // --- O'g'it savdosi olib tashlangan: server tomonda kategoriya cheklovi ---
  const blockedOgitCreate = await call('POST', '/api/products', {
    cookie: sellerCookie,
    body: {
      title: "Karbamid o'g'it",
      category: 'ogit',
      price: 20000,
      stock: 5,
      unit: 'kg',
      region: 'Toshkent',
      imageUrl: 'https://example.test/ogit.jpg',
    },
  })
  assert(
    blockedOgitCreate.status === 400 && blockedOgitCreate.data.code === 'CATEGORY_REMOVED',
    "o'g'it kategoriyasida mahsulot yaratib bo'lmaydi",
    blockedOgitCreate,
  )

  const blockedOgitVariant = await call('POST', '/api/products', {
    cookie: sellerCookie,
    body: {
      title: 'Mineral fertilizer',
      category: 'O‘g‘it',
      price: 20000,
      stock: 5,
      unit: 'kg',
      region: 'Toshkent',
      imageUrl: 'https://example.test/ogit.jpg',
    },
  })
  assert(
    blockedOgitVariant.status === 400 && blockedOgitVariant.data.code === 'CATEGORY_REMOVED',
    "o'g'it kategoriyasining apostrofli varianti ham rad etiladi",
    blockedOgitVariant,
  )

  const blockedOgitPatch = await call('PATCH', `/api/products/${productId}`, {
    cookie: sellerCookie,
    body: { category: 'ogit' },
  })
  assert(
    blockedOgitPatch.status === 400 && blockedOgitPatch.data.code === 'CATEGORY_REMOVED',
    "mahsulot kategoriyasini o'g'itga o'zgartirib bo'lmaydi",
    blockedOgitPatch,
  )

  const legacyOgitResult = await query(
    `INSERT INTO products
       (seller_id, title, category, price, unit, stock, description, region, emoji, gradient, image_url, status)
     VALUES ($1, 'Eski o''g''it e''loni', 'ogit', 15000, 'kg', 5, 'Legacy e''lon', 'Toshkent', '🧪',
             'from-emerald-300 via-green-400 to-teal-600', 'https://example.test/legacy-ogit.jpg', 'active')
     RETURNING id`,
    [sellerId],
  )
  const legacyOgitId = legacyOgitResult.rows[0].id

  const publicBootstrapOgit = await call('GET', '/api/bootstrap')
  assert(
    !publicBootstrapOgit.data.products.some((item) => item.id === legacyOgitId),
    "eski o'g'it e'loni ommaviy bozordan yashiriladi",
    publicBootstrapOgit.data.products?.filter((item) => item.id === legacyOgitId),
  )
  // Xaridorning eski sessiyasi parol tiklash testlarida o'chirilgan bo'ladi — yangi sessiya olamiz.
  const ogitBuyer = await call('POST', '/api/auth/register', {
    body: { name: 'Test Ogit Xaridor', email: ogitBuyerEmail, password, role: 'buyer', region: 'Toshkent' },
  })
  assert(ogitBuyer.status === 200 && ogitBuyer.cookie, "o'g'it cheklovi uchun yangi xaridor yaratildi", ogitBuyer)
  const ogitBuyerCookie = ogitBuyer.cookie
  const buyerId = ogitBuyer.data.user.id

  const buyerBootstrapOgit = await call('GET', '/api/bootstrap', { cookie: ogitBuyerCookie })
  assert(
    !buyerBootstrapOgit.data.products.some((item) => item.id === legacyOgitId),
    "boshqa foydalanuvchi eski o'g'it e'lonini ko'rmaydi",
    buyerBootstrapOgit.data.products?.filter((item) => item.id === legacyOgitId),
  )
  const sellerBootstrapOgit = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
  assert(
    sellerBootstrapOgit.data.products.some((item) => item.id === legacyOgitId),
    "egasi eski o'g'it e'lonini ko'radi",
    sellerBootstrapOgit.data.products?.filter((item) => item.id === legacyOgitId),
  )

  const blockedOgitUpdate = await call('PATCH', `/api/products/${legacyOgitId}`, {
    cookie: sellerCookie,
    body: { title: 'Yangi nom' },
  })
  assert(
    blockedOgitUpdate.status === 400 && blockedOgitUpdate.data.code === 'CATEGORY_REMOVED',
    "eski o'g'it e'loni tahrirlanmaydi",
    blockedOgitUpdate,
  )

  const blockedOgitCart = await call('POST', '/api/cart', {
    cookie: ogitBuyerCookie,
    body: { productId: legacyOgitId, qty: 1 },
  })
  assert(
    blockedOgitCart.status === 400 && blockedOgitCart.data.code === 'CATEGORY_REMOVED',
    "eski o'g'it e'lonini savatga qo'shib bo'lmaydi",
    blockedOgitCart,
  )

  await query(
    `INSERT INTO cart_items (user_id, product_id, qty) VALUES ($1, $2, 1)
     ON CONFLICT (user_id, product_id) DO UPDATE SET qty = 1`,
    [buyerId, legacyOgitId],
  )
  const blockedOgitCartQty = await call('PATCH', `/api/cart/${legacyOgitId}`, {
    cookie: ogitBuyerCookie,
    body: { qty: 2 },
  })
  assert(
    blockedOgitCartQty.status === 400 && blockedOgitCartQty.data.code === 'CATEGORY_REMOVED',
    "savatdagi eski o'g'it e'loni miqdorini o'zgartirib bo'lmaydi",
    blockedOgitCartQty,
  )

  const blockedOgitCheckout = await call('POST', '/api/checkout', {
    cookie: ogitBuyerCookie,
    body: { items: [{ type: 'product', refId: legacyOgitId, qty: 1 }], method: 'cash' },
  })
  assert(
    blockedOgitCheckout.status === 400 && blockedOgitCheckout.data.code === 'CATEGORY_REMOVED',
    "eski o'g'it e'loni bo'yicha buyurtma berib bo'lmaydi",
    blockedOgitCheckout,
  )

  await query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [buyerId, legacyOgitId])
  const deletedLegacyOgit = await call('DELETE', `/api/products/${legacyOgitId}`, {
    cookie: sellerCookie,
  })
  assert(
    deletedLegacyOgit.status === 200 && deletedLegacyOgit.data.deleted,
    "egasi eski o'g'it e'lonini o'chira oladi",
    deletedLegacyOgit,
  )

  // Test uchun karta allaqachon ulangan holatga keltiramiz (real oqimda buni
  // faqat provayder + SMS kod tasdiqlaydi). Pul yechish mantiqini tekshiramiz.
  await query(
    `UPDATE users
     SET card_number = '8600123456789012', card_holder = 'Test Sotuvchi',
         card_phone = '+998901234567', card_linked_at = now()
     WHERE id = $1`,
    [sellerId],
  )

  async function insertKnownOtp(userId, purpose, code) {
    const hash = createHash('sha256').update(`${userId}:${purpose}:${code}`).digest('hex')
    const { rows } = await query(
      `INSERT INTO otp_codes (user_id, purpose, phone, code_hash, expires_at)
       VALUES ($1, $2, $3, $4, now() + interval '5 minutes') RETURNING id`,
      [userId, purpose, '+998901234567', hash],
    )
    return rows[0].id
  }

  if (!publicSettingsNow.smsConfigured) {
    const smsBlocked = await call('POST', '/api/otp/send', {
      cookie: sellerCookie,
      body: { purpose: 'withdrawal' },
    })
    assert(
      smsBlocked.status === 503 && smsBlocked.data.code === 'SMS_NOT_CONFIGURED',
      "SMS sozlanmagan bo'lsa pul yechish kodi yuborilmaydi",
      smsBlocked,
    )
    assert(
      !('testCode' in smsBlocked.data) && !/\b\d{6}\b/.test(JSON.stringify(smsBlocked.data)),
      'SMS javobida kod qaytmaydi',
      smsBlocked.data,
    )
  } else {
    console.log('- SMS sozlangan, SMS_NOT_CONFIGURED testi o‘tkazib yuborildi')
  }

  // --- Hamyondan hamyonga o'tkazmalar ---
  const workerPhoneUpdate = await call('PATCH', '/api/profile', {
    cookie: workerCookie,
    body: { phone: '+998901112233' },
  })
  assert(workerPhoneUpdate.status === 200, 'ishchi telefoni saqlandi', workerPhoneUpdate)

  const recipientSearch = await call(
    'GET',
    `/api/wallet/recipients?q=${encodeURIComponent(workerEmail)}`,
    { cookie: sellerCookie },
  )
  const foundWorker = recipientSearch.data?.recipients?.find((entry) => entry.id === workerId)
  assert(
    recipientSearch.status === 200 && Boolean(foundWorker),
    'hamyon qabul qiluvchisi qidiruvda topiladi',
    recipientSearch,
  )
  assert(
    foundWorker.email.includes('•') && !JSON.stringify(recipientSearch.data).includes(workerEmail),
    "qidiruv natijasida email to'liq ko'rsatilmaydi",
    foundWorker,
  )
  const phoneSearch = await call('GET', '/api/wallet/recipients?q=901112233', {
    cookie: sellerCookie,
  })
  const foundByPhone = phoneSearch.data?.recipients?.find((entry) => entry.id === workerId)
  assert(
    phoneSearch.status === 200 &&
      Boolean(foundByPhone) &&
      !JSON.stringify(phoneSearch.data).includes('901112233'),
    'telefon raqami bo‘yicha qidiruv va niqoblash ishlaydi',
    phoneSearch,
  )
  const selfSearch = await call(
    'GET',
    `/api/wallet/recipients?q=${encodeURIComponent(sellerEmail)}`,
    { cookie: sellerCookie },
  )
  assert(
    !selfSearch.data.recipients.some((entry) => entry.id === sellerId),
    "o'zini qabul qiluvchi sifatida topmaydi",
    selfSearch,
  )
  const anonSearch = await call('GET', '/api/wallet/recipients?q=test')
  assert(anonSearch.status === 401, 'qidiruv tizimga kirishni talab qiladi', anonSearch)
  const shortSearch = await call('GET', '/api/wallet/recipients?q=t', { cookie: sellerCookie })
  assert(
    shortSearch.status === 200 && shortSearch.data.recipients.length === 0,
    'juda qisqa qidiruv natija qaytarmaydi',
    shortSearch,
  )

  const sellerBeforeTransfer = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
  const workerBeforeTransfer = await call('GET', '/api/bootstrap', { cookie: workerCookie })
  const sellerWalletBefore = sellerBeforeTransfer.data.currentUser.wallet
  const workerWalletBefore = workerBeforeTransfer.data.currentUser.wallet
  assert(sellerWalletBefore >= 1000, "sotuvchida o'tkazma uchun balans bor", sellerWalletBefore)

  const selfTransfer = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: { recipientId: sellerId, amount: 1000, password },
  })
  assert(
    selfTransfer.status === 400 && selfTransfer.data.code === 'SELF_TRANSFER',
    "o'ziga pul o'tkaza olmaydi",
    selfTransfer,
  )
  const minTransfer = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: { recipientId: workerId, amount: 999, password },
  })
  assert(
    minTransfer.status === 400 && minTransfer.data.code === 'MIN_TRANSFER',
    "minimal o'tkazma 1000 so'm",
    minTransfer,
  )
  const maxTransfer = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: { recipientId: workerId, amount: 50000001, password },
  })
  assert(
    maxTransfer.status === 400 && maxTransfer.data.code === 'MAX_TRANSFER',
    "bitta o'tkazma maksimal 50 mln so'm",
    maxTransfer,
  )
  const fractionalTransfer = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: { recipientId: workerId, amount: 1000.5, password },
  })
  assert(
    fractionalTransfer.status === 400 && fractionalTransfer.data.code === 'BAD_AMOUNT',
    "kasr summa bilan o'tkazib bo'lmaydi",
    fractionalTransfer,
  )
  const missingPassword = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: { recipientId: workerId, amount: 1000 },
  })
  assert(
    missingPassword.status === 400 && missingPassword.data.code === 'PASSWORD_REQUIRED',
    "parolsiz o'tkazib bo'lmaydi",
    missingPassword,
  )
  const transferWrongPassword = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: { recipientId: workerId, amount: 1000, password: 'NotogriParol#1' },
  })
  assert(
    transferWrongPassword.status === 400 && transferWrongPassword.data.code === 'BAD_PASSWORD',
    "noto'g'ri parol bilan o'tkazib bo'lmaydi",
    transferWrongPassword,
  )
  const missingRecipient = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: { recipientId: randomUUID(), amount: 1000, password },
  })
  assert(
    missingRecipient.status === 400 && missingRecipient.data.code === 'RECIPIENT_UNAVAILABLE',
    "mavjud bo'lmagan qabul qiluvchiga o'tkazib bo'lmaydi",
    missingRecipient,
  )
  if (sellerWalletBefore < 50_000_000) {
    const insufficientTransfer = await call('POST', '/api/wallet/transfer', {
      cookie: sellerCookie,
      body: { recipientId: workerId, amount: sellerWalletBefore + 1, password },
    })
    assert(
      insufficientTransfer.status === 400 && insufficientTransfer.data.code === 'INSUFFICIENT_WALLET',
      "balansdan ko'p o'tkazib bo'lmaydi",
      insufficientTransfer,
    )
  }

  const transferRequestId = randomUUID()
  const transfer = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: {
      recipientId: workerId,
      amount: 5000,
      note: 'API test o‘tkazma',
      password,
      requestId: transferRequestId,
    },
  })
  assert(
    transfer.status === 200 &&
      transfer.data.duplicate === false &&
      transfer.data.transfer.amount === 5000 &&
      transfer.data.transfer.senderId === sellerId &&
      transfer.data.transfer.recipientId === workerId &&
      transfer.data.wallet === sellerWalletBefore - 5000,
    "hamyondan hamyonga o'tkazma 0% komissiya bilan bajariladi",
    transfer,
  )
  const sellerAfterTransfer = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
  const workerAfterTransfer = await call('GET', '/api/bootstrap', { cookie: workerCookie })
  assert(
    sellerAfterTransfer.data.currentUser.wallet === sellerWalletBefore - 5000 &&
      workerAfterTransfer.data.currentUser.wallet === workerWalletBefore + 5000,
    "o'tkazmada yuboruvchi va qabul qiluvchi balansi to'g'ri o'zgaradi",
    {
      seller: sellerAfterTransfer.data.currentUser.wallet,
      worker: workerAfterTransfer.data.currentUser.wallet,
    },
  )
  const transferTx = await query(
    "SELECT type, amount, status, provider FROM transactions WHERE reference = $1 ORDER BY type",
    [transfer.data.transfer.id],
  )
  assert(
    transferTx.rows.length === 2 &&
      transferTx.rows.some(
        (row) => row.type === 'transfer_in' && Number(row.amount) === 5000 && row.status === 'completed',
      ) &&
      transferTx.rows.some(
        (row) => row.type === 'transfer_out' && Number(row.amount) === -5000 && row.status === 'completed',
      ),
    "o'tkazma ikki tomonlama tranzaksiya bo'lib yoziladi",
    transferTx.rows,
  )
  assert(
    sellerAfterTransfer.data.walletTransfers.some((entry) => entry.id === transfer.data.transfer.id) &&
      workerAfterTransfer.data.walletTransfers.some((entry) => entry.id === transfer.data.transfer.id),
    'o‘tkazmalar tarixi foydalanuvchi bootstrapida qaytadi',
    sellerAfterTransfer.data.walletTransfers,
  )

  const replayTransfer = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: {
      recipientId: workerId,
      amount: 5000,
      note: 'API test o‘tkazma',
      password,
      requestId: transferRequestId,
    },
  })
  assert(
    replayTransfer.status === 200 &&
      replayTransfer.data.duplicate === true &&
      replayTransfer.data.transfer.id === transfer.data.transfer.id,
    'bir xil requestId bilan takroriy so‘rov ikki marta pul o‘tkazmaydi',
    replayTransfer,
  )
  const replayRows = await query(
    'SELECT count(*)::int AS count FROM wallet_transfers WHERE sender_id = $1 AND request_id = $2',
    [sellerId, transferRequestId],
  )
  const sellerAfterReplay = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
  assert(
    replayRows.rows[0].count === 1 &&
      sellerAfterReplay.data.currentUser.wallet === sellerWalletBefore - 5000,
    'idempotent takrorlash balans va yozuvni o‘zgartirmaydi',
    { count: replayRows.rows[0].count, wallet: sellerAfterReplay.data.currentUser.wallet },
  )

  const limitRequestId = `limit-${randomUUID()}`
  await query(
    `INSERT INTO wallet_transfers (sender_id, recipient_id, amount, note, request_id)
     VALUES ($1, $2, 99999500, 'kunlik limit testi', $3)`,
    [sellerId, workerId, limitRequestId],
  )
  const dailyLimit = await call('POST', '/api/wallet/transfer', {
    cookie: sellerCookie,
    body: { recipientId: workerId, amount: 1000, password, requestId: randomUUID() },
  })
  assert(
    dailyLimit.status === 400 && dailyLimit.data.code === 'DAILY_TRANSFER_LIMIT',
    "24 soatlik 100 mln o'tkazma limiti ishlaydi",
    dailyLimit,
  )
  await query('DELETE FROM wallet_transfers WHERE request_id = $1', [limitRequestId])

  // --- Hamyon to'ldirish: foydalanuvchi bekor qilishi va admin tasdig'i ---
  const smallTopup = await call('POST', '/api/wallet/topup', {
    cookie: workerCookie,
    body: { amount: 5000, method: 'manual' },
  })
  assert(
    smallTopup.status === 400 && smallTopup.data.code === 'MIN_TOPUP',
    "minimal to'ldirish 10 000 so'm",
    smallTopup,
  )
  const topupOne = await call('POST', '/api/wallet/topup', {
    cookie: workerCookie,
    body: { amount: 25000, method: 'manual' },
  })
  assert(
    topupOne.status === 200 &&
      topupOne.data.payment.status === 'pending' &&
      topupOne.data.payment.purpose === 'wallet_topup' &&
      topupOne.data.payment.provider === 'manual',
    "qo'lda hamyon to'ldirish so'rovi pending yaratiladi",
    topupOne,
  )
  const workerWithPending = await call('GET', '/api/bootstrap', { cookie: workerCookie })
  assert(
    workerWithPending.data.payments.some(
      (payment) => payment.id === topupOne.data.payment.id && payment.status === 'pending',
    ) &&
      workerWithPending.data.currentUser.wallet === workerWalletBefore + 5000,
    "to'lov tasdiqlanmaguncha hamyon balansi oshmaydi",
    workerWithPending.data.payments,
  )
  const cancelForeign = await call('POST', `/api/payments/${topupOne.data.payment.id}/cancel`, {
    cookie: sellerCookie,
    body: {},
  })
  assert(cancelForeign.status === 404, "birovning to'lov so'rovini bekor qilib bo'lmaydi", cancelForeign)
  const cancelTopup = await call('POST', `/api/payments/${topupOne.data.payment.id}/cancel`, {
    cookie: workerCookie,
    body: {},
  })
  assert(
    cancelTopup.status === 200 && cancelTopup.data.cancelled,
    "foydalanuvchi to'ldirish so'rovini bekor qiladi",
    cancelTopup,
  )
  const workerAfterCancelTopup = await call('GET', '/api/bootstrap', { cookie: workerCookie })
  assert(
    workerAfterCancelTopup.data.payments.find((payment) => payment.id === topupOne.data.payment.id)?.status ===
      'cancelled',
    "bekor qilingan to'ldirish cancelled holatida",
    workerAfterCancelTopup.data.payments,
  )

  const topupTwo = await call('POST', '/api/wallet/topup', {
    cookie: workerCookie,
    body: { amount: 30000, method: 'manual' },
  })
  assert(
    topupTwo.status === 200 && topupTwo.data.payment.status === 'pending',
    "ikkinchi to'ldirish so'rovi yaratildi",
    topupTwo,
  )
  if (adminCookie) {
    const workerBeforeConfirm = await call('GET', '/api/bootstrap', { cookie: workerCookie })
    const walletBeforeTopupConfirm = workerBeforeConfirm.data.currentUser.wallet
    const confirmTopup = await call('POST', `/api/admin/payments/${topupTwo.data.payment.id}/confirm`, {
      cookie: adminCookie,
      body: {},
    })
    assert(
      confirmTopup.status === 200 &&
        confirmTopup.data.payment.status === 'paid' &&
        confirmTopup.data.payment.purpose === 'wallet_topup',
      'admin hamyon to‘ldirishni tasdiqlaydi',
      confirmTopup,
    )
    const workerAfterTopupConfirm = await call('GET', '/api/bootstrap', { cookie: workerCookie })
    assert(
      workerAfterTopupConfirm.data.currentUser.wallet === walletBeforeTopupConfirm + 30000,
      'tasdiqlangach summa hamyonga tushadi',
      {
        before: walletBeforeTopupConfirm,
        after: workerAfterTopupConfirm.data.currentUser.wallet,
      },
    )
    const doubleConfirmTopup = await call('POST', `/api/admin/payments/${topupTwo.data.payment.id}/confirm`, {
      cookie: adminCookie,
      body: {},
    })
    const workerAfterDoubleConfirm = await call('GET', '/api/bootstrap', { cookie: workerCookie })
    assert(
      doubleConfirmTopup.status === 200 &&
        workerAfterDoubleConfirm.data.currentUser.wallet === walletBeforeTopupConfirm + 30000,
      'to‘langan to‘lovni qayta tasdiqlash balansni ikki marta oshirmaydi',
      doubleConfirmTopup,
    )
    const cancelPaidTopup = await call('POST', `/api/payments/${topupTwo.data.payment.id}/cancel`, {
      cookie: workerCookie,
      body: {},
    })
    assert(
      cancelPaidTopup.status === 400 && cancelPaidTopup.data.code === 'BAD_STATUS',
      "to'langan to'lovni bekor qilib bo'lmaydi",
      cancelPaidTopup,
    )
    const topupTxRows = await query(
      "SELECT amount, status FROM transactions WHERE type = 'topup' AND reference = $1",
      [topupTwo.data.payment.id],
    )
    assert(
      topupTxRows.rows.length === 1 &&
        Number(topupTxRows.rows[0].amount) === 30000 &&
        topupTxRows.rows[0].status === 'completed',
      "hamyon to'ldirish tranzaksiyasi yoziladi",
      topupTxRows.rows,
    )
  } else {
    console.log('- TEST_ADMIN_PASSWORD berilmagan, to‘ldirishni tasdiqlash testi o‘tkazib yuborildi')
  }

  // --- Pul yechish: pending -> admin tasdig'i yoki rad etish + refund ---
  const sellerWalletBeforeWithdrawals = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
  const walletBeforeWithdraw = sellerWalletBeforeWithdrawals.data.currentUser.wallet
  assert(walletBeforeWithdraw > 1000, 'sotuvchida yechish uchun balans bor', walletBeforeWithdraw)

  const withdrawNoOtp = await call('POST', '/api/withdrawals', {
    cookie: sellerCookie,
    body: { amount: 1 },
  })
  assert(
    withdrawNoOtp.status === 400 && withdrawNoOtp.data.code === 'OTP_REQUIRED',
    "OTP siz pul yechib bo'lmaydi",
    withdrawNoOtp,
  )

  const withdrawOtpId = await insertKnownOtp(sellerId, 'withdrawal', '246810')
  const withdrawBadOtp = await call('POST', '/api/withdrawals', {
    cookie: sellerCookie,
    body: { amount: 1000, otpId: withdrawOtpId, code: '000000' },
  })
  assert(
    withdrawBadOtp.status === 400 && withdrawBadOtp.data.code === 'OTP_INVALID',
    "noto'g'ri SMS kod bilan pul yechib bo'lmaydi",
    withdrawBadOtp,
  )
  const withdrawOne = await call('POST', '/api/withdrawals', {
    cookie: sellerCookie,
    body: { amount: 1000, otpId: withdrawOtpId, code: '246810' },
  })
  assert(
    withdrawOne.status === 200 &&
      withdrawOne.data.withdrawal.status === 'pending' &&
      withdrawOne.data.withdrawal.autoApproved === false,
    "pul yechish so'rovi admin tasdig'ini kutadi",
    withdrawOne,
  )
  assert(
    withdrawOne.data.withdrawal.commission === 0 &&
      withdrawOne.data.withdrawal.netAmount === 1000 &&
      withdrawOne.data.wallet === walletBeforeWithdraw - 1000,
    'pul yechishda komissiya 0% va summa hamyonda ushlanadi',
    withdrawOne,
  )
  const withdrawTx = await query(
    "SELECT amount, status, provider FROM transactions WHERE type = 'withdrawal' AND reference = $1",
    [withdrawOne.data.withdrawal.id],
  )
  assert(
    withdrawTx.rows.length === 1 &&
      Number(withdrawTx.rows[0].amount) === -1000 &&
      withdrawTx.rows[0].status === 'pending' &&
      withdrawTx.rows[0].provider === 'manual',
    'yechish tranzaksiyasi pending holatda yoziladi',
    withdrawTx.rows,
  )
  const commissionTx = await query(
    "SELECT * FROM transactions WHERE type = 'withdrawal_commission' AND reference = $1",
    [withdrawOne.data.withdrawal.id],
  )
  assert(commissionTx.rows.length === 0, 'pul yechishdan komissiya olinmaydi', commissionTx.rows)
  const tooBig = await call('POST', '/api/withdrawals', {
    cookie: sellerCookie,
    body: { amount: 100000001 },
  })
  assert(
    tooBig.status === 400 && tooBig.data.code === 'WITHDRAWAL_LIMIT',
    "100 mln dan ortiq summa bitta so'rovda rad etiladi",
    tooBig,
  )

  const anonApprove = await call('POST', `/api/admin/withdrawals/${withdrawOne.data.withdrawal.id}/approve`, {
    body: { reference: 'TEST-REF' },
  })
  assert(anonApprove.status === 401, 'admin tasdig‘i tizimga kirishni talab qiladi', anonApprove)
  const nonAdminApprove = await call('POST', `/api/admin/withdrawals/${withdrawOne.data.withdrawal.id}/approve`, {
    cookie: sellerCookie,
    body: { reference: 'TEST-REF' },
  })
  assert(nonAdminApprove.status === 403, 'oddiy foydalanuvchi yechishni tasdiqlay olmaydi', nonAdminApprove)
  const nonAdminReject = await call('POST', `/api/admin/withdrawals/${withdrawOne.data.withdrawal.id}/reject`, {
    cookie: sellerCookie,
    body: { reason: 'test' },
  })
  assert(nonAdminReject.status === 403, 'oddiy foydalanuvchi yechishni rad eta olmaydi', nonAdminReject)

  if (adminCookie) {
    const approveNoRef = await call('POST', `/api/admin/withdrawals/${withdrawOne.data.withdrawal.id}/approve`, {
      cookie: adminCookie,
      body: {},
    })
    assert(
      approveNoRef.status === 400 && approveNoRef.data.code === 'REFERENCE_REQUIRED',
      "bank o'tkazmasi raqamisiz tasdiqlab bo'lmaydi",
      approveNoRef,
    )
    const approveMissing = await call('POST', `/api/admin/withdrawals/${randomUUID()}/approve`, {
      cookie: adminCookie,
      body: { reference: 'TEST-REF' },
    })
    assert(approveMissing.status === 404, "mavjud bo'lmagan yechish so'rovi tasdiqlanmaydi", approveMissing)
    const payoutRef = `BANK-${suffix}-0001`
    const approveWithdraw = await call('POST', `/api/admin/withdrawals/${withdrawOne.data.withdrawal.id}/approve`, {
      cookie: adminCookie,
      body: { reference: payoutRef, note: 'Bank o‘tkazmasi bajarildi' },
    })
    assert(
      approveWithdraw.status === 200 &&
        approveWithdraw.data.withdrawal.status === 'approved' &&
        approveWithdraw.data.withdrawal.payoutRef === payoutRef &&
        approveWithdraw.data.withdrawal.paidBy === adminId &&
        Boolean(approveWithdraw.data.withdrawal.paidAt),
      "admin bank o'tkazmasi raqami bilan yechishni tasdiqlaydi",
      approveWithdraw,
    )
    const approvedWithdrawTx = await query(
      "SELECT status FROM transactions WHERE type = 'withdrawal' AND reference = $1",
      [withdrawOne.data.withdrawal.id],
    )
    assert(
      approvedWithdrawTx.rows[0]?.status === 'completed',
      "tasdiqlangach yechish tranzaksiyasi completed bo'ladi",
      approvedWithdrawTx.rows,
    )
    const approveAgain = await call('POST', `/api/admin/withdrawals/${withdrawOne.data.withdrawal.id}/approve`, {
      cookie: adminCookie,
      body: { reference: 'BANK-SECOND' },
    })
    assert(
      approveAgain.status === 400 && approveAgain.data.code === 'WITHDRAWAL_NOT_PENDING',
      "tasdiqlangan so'rovni qayta tasdiqlab bo'lmaydi",
      approveAgain,
    )
    const rejectApproved = await call('POST', `/api/admin/withdrawals/${withdrawOne.data.withdrawal.id}/reject`, {
      cookie: adminCookie,
      body: { reason: 'test' },
    })
    assert(
      rejectApproved.status === 400 && rejectApproved.data.code === 'WITHDRAWAL_NOT_PENDING',
      "tasdiqlangan so'rovni rad etib bo'lmaydi",
      rejectApproved,
    )

    const sellerBeforeSecondWithdraw = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
    const walletBeforeRejectWithdraw = sellerBeforeSecondWithdraw.data.currentUser.wallet
    const rejectOtpId = await insertKnownOtp(sellerId, 'withdrawal', '135790')
    const withdrawTwo = await call('POST', '/api/withdrawals', {
      cookie: sellerCookie,
      body: { amount: 500, otpId: rejectOtpId, code: '135790' },
    })
    assert(
      withdrawTwo.status === 200 &&
        withdrawTwo.data.withdrawal.status === 'pending' &&
        withdrawTwo.data.wallet === walletBeforeRejectWithdraw - 500,
      "ikkinchi yechish so'rovi yaratildi",
      withdrawTwo,
    )
    const rejectNoReason = await call('POST', `/api/admin/withdrawals/${withdrawTwo.data.withdrawal.id}/reject`, {
      cookie: adminCookie,
      body: {},
    })
    assert(
      rejectNoReason.status === 400 && rejectNoReason.data.code === 'REASON_REQUIRED',
      "rad etish sababisiz rad etib bo'lmaydi",
      rejectNoReason,
    )
    const rejectReason = 'Karta egasi ma’lumotlari mos emas'
    const rejectWithdraw = await call('POST', `/api/admin/withdrawals/${withdrawTwo.data.withdrawal.id}/reject`, {
      cookie: adminCookie,
      body: { reason: rejectReason },
    })
    assert(
      rejectWithdraw.status === 200 &&
        rejectWithdraw.data.withdrawal.status === 'rejected' &&
        rejectWithdraw.data.refunded === 500 &&
        rejectWithdraw.data.wallet === walletBeforeRejectWithdraw,
      "rad etilganda summa hamyonga qaytariladi",
      rejectWithdraw,
    )
    const sellerAfterReject = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
    assert(
      sellerAfterReject.data.currentUser.wallet === walletBeforeRejectWithdraw,
      'rad etishdan keyin hamyon balansi tiklanadi',
      sellerAfterReject.data.currentUser.wallet,
    )
    const rejectedTxRows = await query(
      'SELECT type, amount, status FROM transactions WHERE reference = $1 ORDER BY created_at',
      [withdrawTwo.data.withdrawal.id],
    )
    assert(
      rejectedTxRows.rows.some((row) => row.type === 'withdrawal' && row.status === 'cancelled') &&
        rejectedTxRows.rows.some(
          (row) =>
            row.type === 'withdrawal_refund' &&
            Number(row.amount) === 500 &&
            row.status === 'completed',
        ),
      'rad etishda asl tranzaksiya bekor qilinib, refund yoziladi',
      rejectedTxRows.rows,
    )
    const rejectAgain = await call('POST', `/api/admin/withdrawals/${withdrawTwo.data.withdrawal.id}/reject`, {
      cookie: adminCookie,
      body: { reason: 'yana' },
    })
    assert(
      rejectAgain.status === 400 && rejectAgain.data.code === 'WITHDRAWAL_NOT_PENDING',
      "rad etilgan so'rovni qayta rad etib bo'lmaydi",
      rejectAgain,
    )
    const sellerBootstrapFinal = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
    assert(
      sellerBootstrapFinal.data.withdrawals.find((entry) => entry.id === withdrawOne.data.withdrawal.id)
        ?.payoutRef === payoutRef &&
        sellerBootstrapFinal.data.withdrawals.find((entry) => entry.id === withdrawTwo.data.withdrawal.id)
          ?.adminNote === rejectReason,
      'foydalanuvchi yechish tarixida payout ref va rad etish sababini ko‘radi',
      sellerBootstrapFinal.data.withdrawals,
    )
    const adminWalletBootstrap = await call('GET', '/api/bootstrap', { cookie: adminCookie })
    assert(
      adminWalletBootstrap.data.walletTransfers.some((entry) => entry.id === transfer.data.transfer.id) &&
        adminWalletBootstrap.data.payments.some(
          (payment) => payment.id === topupTwo.data.payment.id && payment.status === 'paid',
        ),
      'admin hamyon bo‘limi uchun o‘tkazmalar va to‘lovlar bootstrapda mavjud',
      {
        transfers: adminWalletBootstrap.data.walletTransfers.length,
        payments: adminWalletBootstrap.data.payments.length,
      },
    )
  } else {
    console.log('- TEST_ADMIN_PASSWORD berilmagan, admin yechish testlari o‘tkazib yuborildi')
  }

  // Har bir rol o'z e'lonini qaytarib olishi yoki butunlay o'chirishi mumkin.
  const listingProduct = await call('POST', '/api/products', {
    cookie: sellerCookie,
    body: {
      title: 'Qaytarib olinadigan mahsulot',
      category: 'meva',
      price: 12000,
      stock: 3,
      unit: 'kg',
      region: 'Toshkent',
      imageUrl: 'https://example.test/listing.jpg',
    },
  })
  assert(listingProduct.status === 200, "mahsulot e'loni yaratildi", listingProduct)
  const listingProductId = listingProduct.data.product.id

  const pausedProduct = await call('PATCH', `/api/products/${listingProductId}`, {
    cookie: sellerCookie,
    body: { status: 'paused' },
  })
  assert(
    pausedProduct.status === 200 && pausedProduct.data.product.status === 'paused',
    "mahsulot e'loni qaytarib olindi",
    pausedProduct,
  )

  const publicAfterProductPause = await call('GET', '/api/bootstrap')
  assert(
    !publicAfterProductPause.data.products.some((item) => item.id === listingProductId),
    "qaytarib olingan mahsulot ommaviy bozorda ko'rinmaydi",
    publicAfterProductPause.data.products,
  )

  const ownerAfterProductPause = await call('GET', '/api/bootstrap', { cookie: sellerCookie })
  assert(
    ownerAfterProductPause.data.products.some((item) => item.id === listingProductId),
    "mahsulot egasi qaytarib olingan e'lonni ko'radi",
    ownerAfterProductPause.data.products,
  )

  const foreignProductPause = await call('PATCH', `/api/products/${listingProductId}`, {
    cookie: workerCookie,
    body: { status: 'active' },
  })
  assert(
    foreignProductPause.status === 403,
    "boshqa foydalanuvchi mahsulot e'lonini o'zgartira olmaydi",
    foreignProductPause,
  )

  const deletedProduct = await call('DELETE', `/api/products/${listingProductId}`, {
    cookie: sellerCookie,
  })
  assert(
    deletedProduct.status === 200 && deletedProduct.data.deleted,
    "mahsulot e'loni butunlay o'chirildi",
    deletedProduct,
  )

  const listingService = await call('POST', '/api/services', {
    cookie: workerCookie,
    body: {
      type: 'agronomist',
      serviceType: 'Qaytarib olinadigan xizmat',
      price: 50000,
      unit: 'tashrif',
      region: 'Toshkent',
    },
  })
  assert(listingService.status === 200, "xizmat e'loni yaratildi", listingService)
  const listingServiceId = listingService.data.service.id

  const pausedService = await call('PATCH', `/api/services/${listingServiceId}`, {
    cookie: workerCookie,
    body: { status: 'paused' },
  })
  assert(
    pausedService.status === 200 && pausedService.data.service.status === 'paused',
    "xizmat e'loni qaytarib olindi",
    pausedService,
  )

  const publicAfterServicePause = await call('GET', '/api/bootstrap')
  assert(
    !publicAfterServicePause.data.services.some((item) => item.id === listingServiceId),
    "qaytarib olingan xizmat ommaviy ro'yxatda ko'rinmaydi",
    publicAfterServicePause.data.services,
  )

  const deletedService = await call('DELETE', `/api/services/${listingServiceId}`, {
    cookie: workerCookie,
  })
  assert(
    deletedService.status === 200 && deletedService.data.deleted,
    "xizmat e'loni butunlay o'chirildi",
    deletedService,
  )

  const listingJob = await call('POST', '/api/jobs', {
    cookie: workerCookie,
    body: {
      title: 'Qaytarib olinadigan ish',
      company: 'Test ferma',
      type: "To'liq kun",
      location: 'Toshkent',
      salary: '5 000 000',
      description: 'Test ish tavsifi',
      requirements: 'Tajriba',
      contact: '+998901112233',
    },
  })
  assert(listingJob.status === 200, "ish e'loni yaratildi", listingJob)
  const listingJobId = listingJob.data.job.id

  const pausedJob = await call('PATCH', `/api/jobs/${listingJobId}`, {
    cookie: workerCookie,
    body: { status: 'paused' },
  })
  assert(
    pausedJob.status === 200 && pausedJob.data.job.status === 'paused',
    "ish e'loni qaytarib olindi",
    pausedJob,
  )

  const publicAfterJobPause = await call('GET', '/api/bootstrap')
  assert(
    !publicAfterJobPause.data.jobs.some((item) => item.id === listingJobId),
    "qaytarib olingan ish e'loni ommaviy ro'yxatda ko'rinmaydi",
    publicAfterJobPause.data.jobs,
  )

  const ownerAfterJobPause = await call('GET', '/api/bootstrap', { cookie: workerCookie })
  assert(
    ownerAfterJobPause.data.jobs.some((item) => item.id === listingJobId),
    "ish e'loni egasi qaytarib olingan e'lonni ko'radi",
    ownerAfterJobPause.data.jobs,
  )

  const applyPausedJob = await call('POST', `/api/jobs/${listingJobId}/apply`, {
    cookie: sellerCookie,
    body: { name: 'Test Sotuvchi', phone: '+998901112233', message: 'test' },
  })
  assert(
    applyPausedJob.status === 400 && applyPausedJob.data.code === 'JOB_INACTIVE',
    "qaytarib olingan ish e'loniga ariza yuborilmaydi",
    applyPausedJob,
  )

  const foreignJobDelete = await call('DELETE', `/api/jobs/${listingJobId}`, {
    cookie: sellerCookie,
  })
  assert(
    foreignJobDelete.status === 403,
    "boshqa foydalanuvchi ish e'lonini o'chira olmaydi",
    foreignJobDelete,
  )

  const deletedJob = await call('DELETE', `/api/jobs/${listingJobId}`, {
    cookie: workerCookie,
  })
  assert(
    deletedJob.status === 200 && deletedJob.data.deleted,
    "ish e'loni butunlay o'chirildi",
    deletedJob,
  )

  const ownerAfterJobDelete = await call('GET', '/api/bootstrap', { cookie: workerCookie })
  assert(
    !ownerAfterJobDelete.data.jobs.some((item) => item.id === listingJobId),
    "o'chirilgan ish e'loni bazadan yo'qoldi",
    ownerAfterJobDelete.data.jobs,
  )

  console.log('\nBarcha API testlari muvaffaqiyatli o‘tdi.')
} catch (error) {
  console.error('\nAPI testlari muvaffaqiyatsiz:', error.message)
  process.exitCode = 1
} finally {
  try {
    await cleanup()
  } catch (cleanupError) {
    console.error('Tozalashda xato:', cleanupError.message)
    process.exitCode = 1
  }
  process.exit(process.exitCode || 0)
}
