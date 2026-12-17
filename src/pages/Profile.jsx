import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import toast from 'react-hot-toast'
import {
  ArrowDownToLine,
  ArrowRight,
  BadgeCheck,
  Bot,
  Clock,
  CreditCard,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Pencil,
  Save,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  User,
  Wallet,
  X,
} from 'lucide-react'
import { useStore } from '../context/StoreContext'
import { REGIONS, ROLES, ROLE_GROUPS, LEGACY_ROLES } from '../lib/constants'
import { formatDateTime, formatSom } from '../lib/format'
import { RoleBadge } from '../components/Badges'
import OtpModal from '../components/OtpModal'
import PhoneInput, { toUzPhone } from '../components/PhoneInput'

const AVATARS = ['🌱', '🌾', '🚜', '🍎', '🧪', '🌿', '🐄', '👨‍🌾', '👩‍🌾', '🛡️', '🍇', '🔧']

const WALLET_LABELS = {
  topup: "To'ldirish",
  purchase: 'Xarid',
  earning: 'Tushum',
  subscription: 'Eski obuna',
  feature: 'Top mahsulot',
  refund: 'Qaytarish',
  refund_deduction: 'Qaytarish ayirmasi',
  admin_adjust: 'Admin tuzatishi',
  withdrawal: 'Pul yechish',
  withdrawal_refund: 'Yechish qaytarildi',
  withdrawal_commission: 'Yechish komissiyasi (eski)',
  delivery_payout: 'Yetkazish haqi',
  commission: 'Savdo komissiyasi',
  commission_refund: 'Savdo komissiyasi qaytarildi',
  commission_deduction: 'Naqd savdo komissiyasi',
  transfer_in: "Hamyon o'tkazmasi (kirdi)",
  transfer_out: "Hamyon o'tkazmasi (chiqdi)",
}

const PAYMENT_LABELS = {
  manual: "Bank o'tkazmasi",
  payme: 'Payme',
  click: 'Click',
}

const WITHDRAWAL_STATUS = {
  pending: { label: "Admin tasdig'i kutilmoqda", className: 'bg-amber-50 text-amber-700' },
  approved: { label: "To'langan", className: 'bg-emerald-50 text-emerald-700' },
  rejected: { label: 'Rad etilgan', className: 'bg-rose-50 text-rose-600' },
  cancelled: { label: 'Bekor qilingan', className: 'bg-stone-100 text-stone-500' },
}

function luhnValid(cardNumber = '') {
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

function formatCardInput(value = '') {
  return String(value)
    .replace(/\D/g, '')
    .slice(0, 16)
    .replace(/(.{4})/g, '$1 ')
    .trim()
}

function formatExpiryInput(value = '') {
  const digits = String(value).replace(/\D/g, '').slice(0, 4)
  return digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2)}` : digits
}

export default function Profile() {
  const {
    currentUser,
    updateProfile,
    changePassword,
    setSelfRole,
    walletTx,
    withdrawals,
    walletTransfers,
    payments,
    transactions,
    requestWithdrawal,
    searchWalletRecipients,
    transferWallet,
    cancelPayment,
    linkCard,
    startCardLink: startPaylovCardLink,
    confirmCardLink: confirmPaylovCardLink,
    settings,
    usedToday,
    aiRemaining,
  } = useStore()

  const [profile, setProfile] = useState({
    name: currentUser.name,
    phone: currentUser.phone || '',
    region: currentUser.region || 'Toshkent',
    bio: currentUser.bio || '',
    avatar: currentUser.avatar || '🌱',
  })
  const [passwordForm, setPasswordForm] = useState({ current: '', next: '', confirm: '' })
  const [role, setRole] = useState(currentUser.role)
  const [tab, setTab] = useState('profile')
  const [withdrawForm, setWithdrawForm] = useState({ amount: '' })
  const [withdrawing, setWithdrawing] = useState(false)
  const [withdrawPreview, setWithdrawPreview] = useState(null)
  const [withdrawOtpOpen, setWithdrawOtpOpen] = useState(false)
  const [cardForm, setCardForm] = useState({
    cardNumber: '',
    cardHolder: currentUser.cardHolder || currentUser.name,
    expireDate: '',
    phone: toUzPhone(currentUser.phone || ''),
  })
  const [editingCard, setEditingCard] = useState(!currentUser.hasCard)
  const [cardOtpOpen, setCardOtpOpen] = useState(false)
  const [cardSession, setCardSession] = useState(null)
  const [cardStarting, setCardStarting] = useState(false)
  const [recipientQuery, setRecipientQuery] = useState('')
  const [recipientResults, setRecipientResults] = useState([])
  const [recipientSearching, setRecipientSearching] = useState(false)
  const [recipientSearched, setRecipientSearched] = useState(false)
  const [transferRecipient, setTransferRecipient] = useState(null)
  const [transferForm, setTransferForm] = useState({ amount: '', note: '', password: '' })
  const [transferring, setTransferring] = useState(false)
  const [cancellingPaymentId, setCancellingPaymentId] = useState('')
  const transferRequestRef = useRef({ key: '', id: '' })

  const myWalletTx = walletTx.filter((entry) => entry.userId === currentUser.id)
  const myTransactions = transactions.filter((entry) => entry.userId === currentUser.id)
  const myWithdrawals = withdrawals.filter((entry) => entry.userId === currentUser.id)
  const myPendingTopups = payments.filter(
    (entry) => entry.userId === currentUser.id && entry.purpose === 'wallet_topup' && entry.status === 'pending',
  )
  const myTransfers = walletTransfers.filter(
    (entry) => entry.senderId === currentUser.id || entry.recipientId === currentUser.id,
  )

  function newTransferRequestId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID()
    }
    return `tr-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  }

  async function searchTransferRecipients(event) {
    event?.preventDefault()
    const query = recipientQuery.trim()
    if (query.length < 2) {
      toast.error("Qidirish uchun kamida 2 ta belgi kiriting")
      return
    }
    setRecipientSearching(true)
    const result = await searchWalletRecipients(query)
    setRecipientSearching(false)
    setRecipientSearched(true)
    if (result.ok) {
      setRecipientResults(result.recipients || [])
    } else {
      setRecipientResults([])
      toast.error(result.error)
    }
  }

  function chooseTransferRecipient(recipient) {
    setTransferRecipient(recipient)
    setRecipientResults([])
    setRecipientSearched(false)
  }

  function resetTransferRecipient() {
    setTransferRecipient(null)
    setTransferForm({ amount: '', note: '', password: '' })
  }

  async function submitWalletTransfer(event) {
    event.preventDefault()
    if (!transferRecipient) {
      toast.error("Avval qabul qiluvchini tanlang")
      return
    }
    const amount = Number(transferForm.amount)
    if (!Number.isInteger(amount) || amount < 1000) {
      toast.error("Minimal o'tkazma 1 000 so'm")
      return
    }
    if (amount > 50000000) {
      toast.error("Bitta o'tkazma uchun maksimal 50 000 000 so'm")
      return
    }
    if (amount > (currentUser.wallet || 0)) {
      toast.error("Hamyon balansida yetarli mablag' yo'q")
      return
    }
    if (currentUser.hasPassword && !transferForm.password) {
      toast.error("O'tkazmani tasdiqlash uchun parolingizni kiriting")
      return
    }
    const note = transferForm.note.trim()
    const key = `${transferRecipient.id}|${amount}|${note}|${transferForm.password}`
    if (transferRequestRef.current.key !== key) {
      transferRequestRef.current = { key, id: newTransferRequestId() }
    }
    setTransferring(true)
    const result = await transferWallet({
      recipientId: transferRecipient.id,
      amount,
      note,
      password: transferForm.password,
      requestId: transferRequestRef.current.id,
    })
    setTransferring(false)
    if (result.ok) {
      toast.success(
        result.duplicate
          ? "Bu o'tkazma allaqachon bajarilgan"
          : `${formatSom(amount)} ${transferRecipient.name} ga o'tkazildi. Komissiya 0 so'm.`,
      )
      transferRequestRef.current = { key: '', id: '' }
      setTransferRecipient(null)
      setTransferForm({ amount: '', note: '', password: '' })
      setRecipientQuery('')
      setRecipientResults([])
      setRecipientSearched(false)
    } else {
      toast.error(result.error)
    }
  }

  async function cancelPendingTopup(paymentId) {
    if (!window.confirm("To'lov so'rovini bekor qilmoqchimisiz? So'rov o'chiriladi.")) return
    setCancellingPaymentId(paymentId)
    const result = await cancelPayment(paymentId)
    setCancellingPaymentId('')
    if (result.ok) toast.success("To'lov so'rovi bekor qilindi")
    else toast.error(result.error)
  }

  async function saveProfile(event) {
    event.preventDefault()
    const result = await updateProfile(profile)
    if (result.ok) toast.success("Profil ma'lumotlari saqlandi")
    else toast.error(result.error)
  }

  async function savePassword(event) {
    event.preventDefault()
    if (passwordForm.next !== passwordForm.confirm) {
      toast.error('Yangi parollar mos kelmadi')
      return
    }
    const result = await changePassword(passwordForm.current, passwordForm.next)
    if (result.ok) {
      toast.success("Parol muvaffaqiyatli o'zgartirildi")
      setPasswordForm({ current: '', next: '', confirm: '' })
    } else {
      toast.error(result.error)
    }
  }

  async function saveRole() {
    const result = await setSelfRole(role)
    if (result.ok) toast.success(`Rol «${ROLES[role].label}» ga o'zgartirildi`)
    else toast.error(result.error)
  }

  function validateCardForm() {
    const digits = cardForm.cardNumber.replace(/\D/g, '')
    if (digits.length !== 16) {
      toast.error("Karta raqami 16 xonali bo'lishi kerak")
      return false
    }
    if (!luhnValid(digits)) {
      toast.error("Karta raqami noto'g'ri. Raqamlarni qayta tekshiring.")
      return false
    }
    if (cardForm.cardHolder.trim().length < 3) {
      toast.error('Karta egasining ismini kiriting')
      return false
    }
    const expiryDigits = cardForm.expireDate.replace(/\D/g, '')
    if (isPaylovCard) {
      if (expiryDigits.length !== 4) {
        toast.error("Karta amal qilish muddatini MM/YY ko'rinishida kiriting")
        return false
      }
      const month = Number(expiryDigits.slice(0, 2))
      if (month < 1 || month > 12) {
        toast.error("Amal qilish muddati noto'g'ri (oy 01-12 bo'lishi kerak)")
        return false
      }
    }
    if (!/^998\d{9}$/.test(cardForm.phone.replace(/\D/g, ''))) {
      toast.error("Kartaga ulangan telefon raqamini to'g'ri kiriting")
      return false
    }
    return true
  }

  function cardPayload() {
    const expiryDigits = cardForm.expireDate.replace(/\D/g, '')
    return {
      cardNumber: cardForm.cardNumber.replace(/\D/g, ''),
      cardHolder: cardForm.cardHolder.trim(),
      phone: cardForm.phone,
      // Paylov YYMM formatini kutadi (masalan, 12/29 -> 2912).
      expireDate: `${expiryDigits.slice(2, 4)}${expiryDigits.slice(0, 2)}`,
    }
  }

  async function prepareCardLink(event) {
    event.preventDefault()
    if (cardStarting || !validateCardForm()) return

    if (isPaylovCard) {
      setCardStarting(true)
      const result = await startPaylovCardLink(cardPayload())
      setCardStarting(false)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setCardSession({
        sessionId: result.sessionId,
        otpSentPhone: result.otpSentPhone,
      })
      setCardOtpOpen(true)
      return
    }

    setCardSession(null)
    setCardOtpOpen(true)
  }

  async function resendCardLink() {
    if (!validateCardForm()) {
      return { ok: false, error: 'Karta ma’lumotlarini qayta tekshiring' }
    }
    const result = await startPaylovCardLink(cardPayload())
    if (result.ok) {
      setCardSession({
        sessionId: result.sessionId,
        otpSentPhone: result.otpSentPhone,
      })
    }
    return result
  }

  async function confirmCardOtp(code, otpId) {
    const payload = cardPayload()
    const result = isPaylovCard
      ? await confirmPaylovCardLink({ sessionId: otpId, code })
      : await linkCard({
          cardNumber: payload.cardNumber,
          cardHolder: payload.cardHolder,
          phone: payload.phone,
          otpId,
          code,
        })
    if (result.ok) {
      toast.success(
        isPaylovCard
          ? 'Karta bank SMS kodi bilan tasdiqlandi va telefon raqamiga mosligi tekshirildi'
          : 'Karta SMS kod bilan tasdiqlandi va ulandi',
      )
      setEditingCard(false)
      setCardSession(null)
      setCardForm({
        cardNumber: '',
        cardHolder: currentUser.name,
        expireDate: '',
        phone: toUzPhone(currentUser.phone || ''),
      })
    } else {
      toast.error(result.error)
    }
    return result
  }

  function prepareWithdraw(event) {
    event.preventDefault()
    const amount = Math.floor(Number(withdrawForm.amount) || 0)
    if (amount < 1) {
      toast.error("Kamida 1 so'm yechish mumkin")
      return
    }
    if (amount > 100000000) {
      toast.error("Bitta so'rovda maksimal 100 000 000 so'm. Kattaroq summani bo'lib yuboring.")
      return
    }
    if (amount > (currentUser.wallet || 0)) {
      toast.error("Hamyon balansida yetarli mablag' yo'q")
      return
    }
    if (!currentUser.hasCard) {
      toast.error('Avval kartani ulang va SMS bilan tasdiqlang')
      setEditingCard(true)
      return
    }
    const commission = 0
    setWithdrawPreview({ amount, commission, netAmount: amount })
    setWithdrawOtpOpen(true)
  }

  async function confirmWithdraw(code, otpId) {
    if (!withdrawPreview) return { ok: false, error: 'Summani qayta kiriting' }
    setWithdrawing(true)
    const result = await requestWithdrawal({ amount: withdrawPreview.amount, otpId, code })
    setWithdrawing(false)
    if (result.ok) {
      toast.success(
        "So'rov yuborildi. Admin bank o'tkazmasini tasdiqlagach kartangizga o'tkaziladi. Komissiya olinmaydi.",
      )
      setWithdrawForm({ amount: '' })
      setWithdrawPreview(null)
    } else {
      toast.error(result.error)
    }
    return result
  }

  const isAdmin = currentUser.role === 'admin'
  const isPaylovCard = settings.cardVerifyProvider === 'paylov'
  const cardLinkAvailable = isPaylovCard
    ? Boolean(settings.cardVerifyConfigured)
    : Boolean(settings.cardVerifyConfigured && settings.smsConfigured)
  const tabs = [
    { id: 'profile', label: 'Profil', icon: User },
    { id: 'wallet', label: 'Hamyon', icon: Wallet },
    { id: 'security', label: 'Xavfsizlik', icon: Lock },
    { id: 'settings', label: 'Sozlamalar', icon: ShieldCheck },
  ]

  return (
    <div className="bg-cream">
      <div className="container-page py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-emerald-600">
              <span className="h-px w-6 bg-emerald-500" /> Profil
            </div>
            <h1 className="mt-2 text-2xl font-black tracking-tight text-emerald-950 sm:text-3xl">
              Profil va sozlamalar
            </h1>
            <p className="mt-1 text-xs text-stone-500">
              {isAdmin
                ? "Shaxsiy ma'lumotlar, hamyon va xavfsizlik"
                : "Shaxsiy ma'lumotlar, hamyon, xavfsizlik va rol boshqaruvi"}
            </p>
          </div>
          <Link
            to={currentUser.role === 'admin' ? '/admin' : '/kabinet'}
            className="btn btn-secondary btn-sm"
          >
            {currentUser.role === 'admin' ? 'Admin panelga qaytish' : 'Kabinetga qaytish'}
          </Link>
        </div>

        <div className="mt-5 grid gap-4 lg:grid-cols-[0.7fr_1.3fr]">
          {/* SIDEBAR */}
          <div className="space-y-3">
            <div className="card overflow-hidden">
              <div className="relative h-20 bg-gradient-to-br from-emerald-600 via-emerald-700 to-emerald-900">
                <div className="pattern-grid absolute inset-0 opacity-25" />
              </div>
              <div className="px-4 pb-4">
                <div className="-mt-8 flex items-end justify-between">
                  <span className="flex h-16 w-16 items-center justify-center rounded-2xl border-4 border-white bg-emerald-50 text-3xl shadow-sm">
                    {currentUser.avatar || '🌱'}
                  </span>
                  <RoleBadge role={currentUser.role} />
                </div>
                <h2 className="mt-2 text-base font-black text-emerald-950">{currentUser.name}</h2>
                <p className="text-[10px] text-stone-400">{currentUser.email}</p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {!isAdmin && (
                    <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
                      🌱 Bepul platforma
                    </span>
                  )}
                  <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[9px] font-bold text-stone-500">
                    {currentUser.region}
                  </span>
                  {currentUser.status === 'active' && (
                    <span className="flex items-center gap-1 rounded-full bg-lime-50 px-2 py-0.5 text-[9px] font-bold text-lime-700">
                      <BadgeCheck size={9} /> Faol
                    </span>
                  )}
                </div>
                <div className="mt-3 rounded-xl bg-gradient-to-br from-emerald-50 to-lime-50 p-3">
                  <p className="text-[9px] font-bold uppercase tracking-wide text-emerald-600">Hamyon balansi</p>
                  <p className="mt-0.5 text-lg font-black text-emerald-800">{formatSom(currentUser.wallet || 0)}</p>
                  <Link
                    to="/tolov"
                    state={{ type: 'topup', amount: 100000 }}
                    className="btn btn-primary btn-sm mt-2 w-full"
                  >
                    <Wallet size={13} /> Hamyonni to'ldirish
                  </Link>
                </div>
              </div>
            </div>

            <div className="card p-2">
              {tabs.map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setTab(item.id)}
                    className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-xs font-bold transition ${
                      tab === item.id
                        ? 'bg-emerald-50 text-emerald-800'
                        : 'text-stone-600 hover:bg-stone-50'
                    }`}
                  >
                    <Icon size={15} /> {item.label}
                    <ArrowRight size={12} className="ml-auto text-stone-300" />
                  </button>
                )
              })}
            </div>

            <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-black text-emerald-950">
                <Bot size={14} /> AI limit
              </p>
              <p className="mt-1 text-[10px] text-stone-500">
                Bugun {usedToday} ta savol · {aiRemaining === Infinity ? 'cheksiz' : `${aiRemaining} ta qoldi`}
              </p>
              <Link to="/ai-maslahatchi" className="mt-2 inline-flex text-[10px] font-bold text-emerald-700 hover:underline">
                AI maslahatga o'tish →
              </Link>
            </div>
          </div>

          {/* CONTENT */}
          <div>
            {tab === 'profile' && (
              <form onSubmit={saveProfile} className="card p-5 sm:p-6">
                <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                  <User size={16} className="text-emerald-600" /> Shaxsiy ma'lumotlar
                </h2>
                <p className="mt-1 text-[11px] text-stone-500">Profil ma'lumotlari barcha bo'limlarda ko'rinadi.</p>

                <div className="mt-4">
                  <label className="label">Avatar</label>
                  <div className="flex flex-wrap gap-1.5">
                    {AVATARS.map((avatar) => (
                      <button
                        key={avatar}
                        type="button"
                        onClick={() => setProfile({ ...profile, avatar })}
                        className={`flex h-10 w-10 items-center justify-center rounded-xl border text-xl transition ${
                          profile.avatar === avatar
                            ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-100'
                            : 'border-stone-200 bg-white hover:border-emerald-300'
                        }`}
                      >
                        {avatar}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="label">Ism-familiya</label>
                    <div className="relative">
                      <User size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                      <input
                        value={profile.name}
                        onChange={(event) => setProfile({ ...profile, name: event.target.value })}
                        className="input pl-10"
                        required
                      />
                    </div>
                  </div>
                  <div>
                    <label className="label">Telefon</label>
                    <PhoneInput
                      value={profile.phone}
                      onChange={(phone) => setProfile({ ...profile, phone })}
                    />
                  </div>
                  <div>
                    <label className="label">Viloyat</label>
                    <div className="relative">
                      <MapPin size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                      <select
                        value={profile.region}
                        onChange={(event) => setProfile({ ...profile, region: event.target.value })}
                        className="input pl-10"
                      >
                        {REGIONS.map((region) => (
                          <option key={region} value={region}>{region}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label className="label">Email (o'zgartirilmaydi)</label>
                    <div className="relative">
                      <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
                      <input value={currentUser.email} disabled className="input pl-10" />
                    </div>
                  </div>
                </div>

                <div className="mt-3">
                  <label className="label">O'zingiz haqingizda</label>
                  <textarea
                    value={profile.bio}
                    onChange={(event) => setProfile({ ...profile, bio: event.target.value })}
                    rows={3}
                    className="input resize-none"
                    placeholder="Fermer xo'jaligingiz, tajribangiz yoki mutaxassisligingiz haqida..."
                  />
                </div>

                <button type="submit" className="btn btn-primary mt-4">
                  <Save size={15} /> O'zgarishlarni saqlash
                </button>
              </form>
            )}

            {tab === 'wallet' && (
              <div className="space-y-3">
                <div className="relative overflow-hidden rounded-2xl bg-emerald-950 p-5 text-white">
                  <div className="pattern-grid absolute inset-0 opacity-25" />
                  <div className="relative flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                      <p className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-lime-300">
                        <Wallet size={12} /> AgroServ hamyoni
                      </p>
                      <p className="mt-2 text-3xl font-black tracking-tight">{formatSom(currentUser.wallet || 0)}</p>
                      <p className="mt-1 text-[10px] text-emerald-100/55">Karta yoki hamyon orqali xarid qilish uchun ishlatiladi</p>
                    </div>
                    <Link
                      to="/tolov"
                      state={{ type: 'topup', amount: 100000 }}
                      className="btn btn-lime btn-sm shrink-0"
                    >
                      <Wallet size={14} /> To'ldirish
                    </Link>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-3">
                  {[
                    ['Jami tushum', myWalletTx.filter((entry) => entry.amount > 0).reduce((sum, entry) => sum + entry.amount, 0), 'text-emerald-700'],
                    ['Jami xarajat', Math.abs(myWalletTx.filter((entry) => entry.amount < 0).reduce((sum, entry) => sum + entry.amount, 0)), 'text-rose-600'],
                    ['Tranzaksiyalar', myWalletTx.length, 'text-emerald-950'],
                  ].map(([label, value, tone]) => (
                    <div key={label} className="card p-4">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-stone-400">{label}</p>
                      <p className={`mt-1 text-lg font-black ${tone}`}>
                        {typeof value === 'number' && label !== 'Tranzaksiyalar' ? formatSom(value) : value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                        <Send size={16} className="text-emerald-600" /> Boshqa foydalanuvchiga o'tkazma
                      </h2>
                      <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-stone-500">
                        Hamyondan hamyonga bir zumda o'tkazma. Komissiya 0%. Minimal 1 000 so'm,
                        bitta o'tkazmada maksimal 50 000 000 so'm, kunlik limit 100 000 000 so'm.
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                      Komissiya 0%
                    </span>
                  </div>

                  {!transferRecipient ? (
                    <>
                      <form onSubmit={searchTransferRecipients} className="mt-4 flex flex-col gap-2 sm:flex-row">
                        <div className="relative flex-1">
                          <Search
                            size={15}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
                          />
                          <input
                            value={recipientQuery}
                            onChange={(event) => setRecipientQuery(event.target.value)}
                            className="input pl-10"
                            placeholder="Ism, email yoki telefon raqami"
                            autoComplete="off"
                          />
                        </div>
                        <button
                          type="submit"
                          className="btn btn-secondary shrink-0"
                          disabled={recipientSearching}
                        >
                          {recipientSearching ? (
                            <Loader2 size={15} className="animate-spin" />
                          ) : (
                            <Search size={15} />
                          )}
                          Qidirish
                        </button>
                      </form>
                      {recipientSearched && (
                        <div className="mt-2">
                          {recipientResults.length === 0 ? (
                            <p className="rounded-xl bg-stone-50 p-3 text-[11px] text-stone-500">
                              Foydalanuvchi topilmadi. Email yoki telefon raqamini to'liqroq kiriting.
                            </p>
                          ) : (
                            <div className="space-y-1.5">
                              {recipientResults.map((recipient) => (
                                <button
                                  key={recipient.id}
                                  type="button"
                                  onClick={() => chooseTransferRecipient(recipient)}
                                  className="flex w-full items-center gap-2.5 rounded-xl border border-stone-100 p-2.5 text-left transition hover:border-emerald-200 hover:bg-emerald-50/40"
                                >
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-base">
                                    {recipient.avatar || '🌱'}
                                  </span>
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-[11px] font-black text-emerald-950">
                                      {recipient.name}
                                    </span>
                                    <span className="block truncate text-[9px] text-stone-400">
                                      {[recipient.email, recipient.phone].filter(Boolean).join(' · ')}
                                    </span>
                                  </span>
                                  <span className="shrink-0 text-[10px] font-bold text-emerald-700">Tanlash</span>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  ) : (
                    <form onSubmit={submitWalletTransfer} className="mt-4 space-y-3">
                      <div className="flex items-center gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/60 p-2.5">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-base">
                          {transferRecipient.avatar || '🌱'}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-black text-emerald-950">
                            {transferRecipient.name}
                          </p>
                          <p className="truncate text-[9px] text-stone-500">
                            {[transferRecipient.email, transferRecipient.phone].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={resetTransferRecipient}
                          className="rounded-lg p-1.5 text-stone-400 transition hover:bg-white hover:text-stone-700"
                          aria-label="Qabul qiluvchini o'zgartirish"
                        >
                          <X size={15} />
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="label">Summa (so'm) *</label>
                          <input
                            type="number"
                            min={1000}
                            max={50000000}
                            step={1}
                            value={transferForm.amount}
                            onChange={(event) =>
                              setTransferForm({ ...transferForm, amount: event.target.value })
                            }
                            className="input"
                            placeholder="50000"
                            required
                          />
                        </div>
                        <div>
                          <label className="label">Izoh (ixtiyoriy)</label>
                          <input
                            value={transferForm.note}
                            onChange={(event) => setTransferForm({ ...transferForm, note: event.target.value })}
                            className="input"
                            maxLength={200}
                            placeholder="Masalan: mahsulot uchun"
                          />
                        </div>
                      </div>
                      {currentUser.hasPassword && (
                        <div>
                          <label className="label">Parolingiz *</label>
                          <div className="relative">
                            <Lock
                              size={15}
                              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
                            />
                            <input
                              type="password"
                              value={transferForm.password}
                              onChange={(event) =>
                                setTransferForm({ ...transferForm, password: event.target.value })
                              }
                              className="input pl-10"
                              placeholder="Joriy parolingiz"
                              autoComplete="current-password"
                              required
                            />
                          </div>
                        </div>
                      )}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-stone-50 p-3 text-[10px]">
                        <span className="text-stone-500">
                          Komissiya: <span className="font-bold text-emerald-700">0 so'm</span> · Qabul
                          qiluvchiga to'liq summa tushadi
                        </span>
                        <span className="font-bold text-emerald-950">
                          Balans: {formatSom(currentUser.wallet || 0)}
                        </span>
                      </div>
                      <button type="submit" className="btn btn-primary w-full" disabled={transferring}>
                        {transferring ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
                        {transferring ? "O'tkazilmoqda..." : "O'tkazmani tasdiqlash"}
                      </button>
                    </form>
                  )}

                  {myTransfers.length > 0 && (
                    <div className="mt-4 border-t border-stone-100 pt-4">
                      <h3 className="text-xs font-black text-emerald-950">So'nggi o'tkazmalar</h3>
                      <div className="mt-2 space-y-1.5">
                        {myTransfers.slice(0, 8).map((entry) => {
                          const outgoing = entry.senderId === currentUser.id
                          return (
                            <div
                              key={entry.id}
                              className="flex items-center justify-between gap-3 rounded-xl border border-stone-100 p-2.5"
                            >
                              <div className="min-w-0">
                                <p className="truncate text-[11px] font-bold text-emerald-950">
                                  {outgoing ? `→ ${entry.recipientName}` : `← ${entry.senderName}`}
                                </p>
                                <p className="truncate text-[9px] text-stone-400">
                                  {outgoing ? 'Yuborildi' : 'Qabul qilindi'}
                                  {entry.note ? ` · ${entry.note}` : ''} · {formatDateTime(entry.createdAt)}
                                </p>
                              </div>
                              <span
                                className={`shrink-0 text-[11px] font-black ${
                                  outgoing ? 'text-rose-600' : 'text-emerald-700'
                                }`}
                              >
                                {outgoing ? '−' : '+'}
                                {formatSom(entry.amount)}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>

                {myPendingTopups.length > 0 && (
                  <div className="card p-5">
                    <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                      <Clock size={16} className="text-amber-600" /> Tasdiq kutayotgan to'lovlar
                    </h2>
                    <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
                      Bank o'tkazmasini amalga oshirib, to'lov sahifasidagi kartaga yuboring. Admin
                      tasdiqlagach summa hamyoningizga tushadi. Bekor qilsangiz so'rov o'chiriladi.
                    </p>
                    <div className="mt-3 space-y-1.5">
                      {myPendingTopups.map((payment) => (
                        <div
                          key={payment.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-100 bg-amber-50/50 p-2.5"
                        >
                          <div className="min-w-0">
                            <p className="text-[11px] font-black text-emerald-950">
                              {formatSom(payment.amount)} · {PAYMENT_LABELS[payment.provider] || payment.provider}
                            </p>
                            <p className="text-[9px] text-stone-400">
                              {formatDateTime(payment.createdAt)} · To'lov ID: {String(payment.id).slice(0, 8)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => cancelPendingTopup(payment.id)}
                            disabled={cancellingPaymentId === payment.id}
                            className="btn btn-secondary btn-sm shrink-0"
                          >
                            {cancellingPaymentId === payment.id ? 'Bekor qilinmoqda...' : 'Bekor qilish'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                        <CreditCard size={16} className="text-emerald-600" /> To'lov kartasi
                      </h2>
                      <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-stone-500">
                        Karta bir marta SMS kodi va bank tekshiruvi bilan ulanadi; pul yechish shu kartaga tushadi.
                        O'zgartirish uchun yangi karta va telefon raqamini qayta tasdiqlang.
                      </p>
                    </div>
                    {currentUser.hasCard && !editingCard && (
                      <button
                        type="button"
                        onClick={() => setEditingCard(true)}
                        className="btn btn-secondary btn-sm"
                      >
                        <Pencil size={13} /> O'zgartirish
                      </button>
                    )}
                  </div>

                  {currentUser.hasCard && !editingCard ? (
                    <div className="mt-4 rounded-xl border border-emerald-100 bg-emerald-50/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <p className="text-sm font-black tracking-[0.18em] text-emerald-950">
                            {currentUser.cardMasked || '•••• •••• •••• ••••'}
                          </p>
                          <p className="mt-1 text-[11px] font-semibold text-stone-600">{currentUser.cardHolder}</p>
                          <p className="text-[10px] text-stone-500">
                            Telefon: {currentUser.cardPhoneMasked || '—'}
                          </p>
                        </div>
                        <span className="flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                          <BadgeCheck size={11} /> Karta va telefon tekshirilgan
                        </span>
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={prepareCardLink} className="mt-4 grid gap-3 sm:grid-cols-2">
                      <div
                        className={`sm:col-span-2 rounded-xl border p-3 text-[10px] leading-relaxed ${
                          cardLinkAvailable
                            ? 'border-emerald-100 bg-emerald-50/60 text-emerald-800'
                            : 'border-amber-200 bg-amber-50 text-amber-900'
                        }`}
                      >
                        {cardLinkAvailable
                          ? isPaylovCard
                            ? "Karta raqami, muddati va telefon raqami Paylov orqali Uzcard/Humo bilan tekshiriladi. Tasdiqlash kodi bank kartangizga ulangan raqamga keladi. Mos kelmasa karta ulanmaydi."
                            : "Karta raqami va telefon raqami bank provayderi orqali tekshiriladi. Mos kelmasa karta ulanmaydi."
                          : !settings.cardVerifyConfigured
                            ? "Karta-telefon tekshirish provayderi sozlanmagan. Hozircha kartani ulash mumkin emas — admin bilan bog'laning."
                            : "SMS xizmati sozlanmagan. Tasdiqlash kodi yuborilmaydi, shuning uchun kartani ulash vaqtincha mumkin emas."}
                      </div>
                      <div className="sm:col-span-2">
                        <label className="label">Karta raqami *</label>
                        <div className="relative">
                          <CreditCard
                            size={15}
                            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
                          />
                          <input
                            inputMode="numeric"
                            value={cardForm.cardNumber}
                            onChange={(event) =>
                              setCardForm({ ...cardForm, cardNumber: formatCardInput(event.target.value) })
                            }
                            className="input pl-10"
                            placeholder="8600 1234 5678 9012"
                            maxLength={19}
                            required
                          />
                        </div>
                      </div>
                      <div>
                        <label className="label">Karta egasi *</label>
                        <input
                          value={cardForm.cardHolder}
                          onChange={(event) => setCardForm({ ...cardForm, cardHolder: event.target.value })}
                          className="input"
                          placeholder="F.I.Sh."
                          required
                        />
                      </div>
                      {isPaylovCard && (
                        <div>
                          <label className="label">Amal qilish muddati *</label>
                          <input
                            inputMode="numeric"
                            value={cardForm.expireDate}
                            onChange={(event) =>
                              setCardForm({ ...cardForm, expireDate: formatExpiryInput(event.target.value) })
                            }
                            className="input"
                            placeholder="MM/YY"
                            maxLength={5}
                            autoComplete="cc-exp"
                            required
                          />
                        </div>
                      )}
                      <div className="sm:col-span-2">
                        <label className="label">Kartaga ulangan telefon raqami *</label>
                        <PhoneInput
                          value={cardForm.phone}
                          onChange={(phone) => setCardForm({ ...cardForm, phone })}
                          required
                        />
                        <p className="mt-1 text-[10px] text-stone-400">
                          {isPaylovCard
                            ? "Tasdiqlash kodi Uzcard/Humo tomonidan shu raqamga yuboriladi. Kod kelmasa, bankdagi raqamni tekshiring."
                            : 'Tasdiqlash kodi shu raqamga yuboriladi. Kod kelmasa, operatoringizni tekshiring.'}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2 sm:col-span-2">
                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={!cardLinkAvailable || cardStarting}
                        >
                          <ShieldCheck size={15} />
                          {cardStarting
                            ? 'Bank sessiyasi ochilmoqda...'
                            : isPaylovCard
                              ? 'Karta ulash va SMS kod olish'
                              : 'SMS kod olish va kartani ulash'}
                        </button>
                        {currentUser.hasCard && (
                          <button type="button" onClick={() => setEditingCard(false)} className="btn btn-secondary">
                            Bekor qilish
                          </button>
                        )}
                      </div>
                    </form>
                  )}
                </div>

                <div className="card p-5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                        <ArrowDownToLine size={16} className="text-emerald-600" /> Pul yechish
                      </h2>
                      <p className="mt-1 max-w-xl text-[11px] leading-relaxed text-stone-500">
                        1 so'mdan boshlab yechish mumkin. Bitta so'rovda maksimal 100 000 000 so'm.
                        So'rov SMS kod bilan tasdiqlanadi, so'ng admin bank o'tkazmasini amalga oshirib
                        tasdiqlaydi. Pul yechishda komissiya olinmaydi.
                      </p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-bold text-emerald-700">
                      Mavjud: {formatSom(currentUser.wallet || 0)}
                    </span>
                  </div>

                  {!currentUser.hasCard && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-semibold text-amber-800">
                      Pul yechish uchun avval yuqorida kartani ulang va SMS kod bilan tasdiqlang.
                    </div>
                  )}
                  {currentUser.hasCard && !settings.smsConfigured && (
                    <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-[11px] font-semibold text-amber-800">
                      SMS xizmati sozlanmagan. Tasdiqlash kodini faqat haqiqiy SMS orqali olish mumkin,
                      shuning uchun pul yechish so'rovi hozircha yuborilmaydi. Admin bilan bog'laning.
                    </div>
                  )}

                  <form onSubmit={prepareWithdraw} className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="label">Summa (so'm) *</label>
                      <input
                        type="number"
                        min={1}
                        max={100000000}
                        value={withdrawForm.amount}
                        onChange={(event) => setWithdrawForm({ amount: event.target.value })}
                        className="input"
                        placeholder="100000"
                        required
                      />
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {[100000, 500000, 1000000].map((value) => (
                          <button
                            key={value}
                            type="button"
                            onClick={() => setWithdrawForm({ amount: String(value) })}
                            className="rounded-lg bg-stone-100 px-2 py-1 text-[9px] font-bold text-stone-600 transition hover:bg-emerald-50 hover:text-emerald-700"
                          >
                            {formatSom(value)}
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            setWithdrawForm({
                              amount: String(Math.min(currentUser.wallet || 0, 100000000)),
                            })
                          }
                          className="rounded-lg bg-emerald-50 px-2 py-1 text-[9px] font-bold text-emerald-700 transition hover:bg-emerald-100"
                        >
                          Hammasi
                        </button>
                      </div>
                    </div>
                    <div className="rounded-xl bg-stone-50 p-3">
                      <p className="text-[9px] font-bold uppercase tracking-wide text-stone-400">Hisob-kitob</p>
                      <div className="mt-1.5 space-y-1 text-[11px]">
                        <div className="flex justify-between gap-2">
                          <span className="text-stone-500">Yechish summasi</span>
                          <span className="font-bold text-emerald-950">
                            {formatSom(Math.floor(Number(withdrawForm.amount) || 0))}
                          </span>
                        </div>
                        <div className="flex justify-between gap-2">
                          <span className="font-bold text-emerald-950">Kartaga tushadi</span>
                          <span className="font-black text-emerald-700">
                            {formatSom(Math.floor(Number(withdrawForm.amount) || 0))}
                          </span>
                        </div>
                        <p className="text-[9px] leading-relaxed text-emerald-600">
                          Pul yechishda komissiya olinmaydi.
                        </p>
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="btn btn-primary w-full"
                        disabled={withdrawing || !currentUser.hasCard || !settings.smsConfigured}
                      >
                        <ShieldCheck size={15} />
                        {withdrawing ? 'Yuborilmoqda...' : 'SMS kod olish va so‘rov yuborish'}
                      </button>
                      <p className="mt-2 text-[10px] leading-relaxed text-stone-400">
                        Tasdiqlash kodi kartaga ulangan telefon raqamiga yuboriladi. So'rov admin
                        tasdig'idan keyin kartangizga o'tkaziladi. Komissiya olinmaydi.
                      </p>
                    </div>
                  </form>

                  {myWithdrawals.length > 0 && (
                    <div className="mt-4 border-t border-stone-100 pt-4">
                      <h3 className="text-xs font-black text-emerald-950">Yechish tarixi</h3>
                      <div className="mt-2 space-y-1.5">
                        {myWithdrawals.map((entry) => {
                          const status = WITHDRAWAL_STATUS[entry.status] || WITHDRAWAL_STATUS.approved
                          return (
                            <div
                              key={entry.id}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-stone-100 p-2.5"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="break-words text-[11px] font-black text-emerald-950">
                                  {formatSom(entry.amount)}
                                  {entry.netAmount != null && entry.netAmount !== entry.amount && (
                                    <span className="ml-1 text-[10px] font-semibold text-stone-400">
                                      → {formatSom(entry.netAmount)} kartaga
                                    </span>
                                  )}
                                </p>
                                <p className="break-words text-[9px] text-stone-400">
                                  •••• {String(entry.cardNumber).slice(-4)} ·{' '}
                                  {Number(entry.commission || 0) > 0
                                    ? `komissiya ${formatSom(entry.commission)}`
                                    : 'komissiyasiz'}{' '}
                                  · {formatDateTime(entry.createdAt)}
                                </p>
                                {entry.payoutRef && entry.status === 'approved' && (
                                  <p className="mt-0.5 break-words text-[9px] font-semibold text-emerald-700">
                                    Bank o'tkazmasi raqami: {entry.payoutRef}
                                    {entry.paidAt ? ` · ${formatDateTime(entry.paidAt)}` : ''}
                                  </p>
                                )}
                                {entry.adminNote && (
                                  <p
                                    className={`mt-0.5 break-words text-[9px] font-semibold ${
                                      entry.status === 'rejected' ? 'text-rose-500' : 'text-stone-500'
                                    }`}
                                  >
                                    {entry.status === 'rejected' ? `Sabab: ${entry.adminNote}` : entry.adminNote}
                                  </p>
                                )}
                              </div>
                              <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold ${status.className}`}>
                                {entry.autoApproved && entry.status === 'approved'
                                  ? 'Avtomatik tasdiqlangan'
                                  : status.label}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="card p-5">
                  <h2 className="text-sm font-black text-emerald-950">Hamyon harakatlari</h2>
                  {myWalletTx.length === 0 ? (
                    <p className="mt-2 rounded-xl bg-stone-50 p-4 text-xs text-stone-500">
                      Hozircha tranzaksiya yo'q. Hamyonni to'ldirib boshlang.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-1.5">
                      {myWalletTx.map((entry) => (
                        <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-100 p-2.5">
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <span
                              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-xs font-black ${
                                entry.amount > 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-600'
                              }`}
                            >
                              {entry.amount > 0 ? '+' : '−'}
                            </span>
                            <div className="min-w-0">
                              <p className="break-words text-[10px] font-bold text-emerald-950">
                                {WALLET_LABELS[entry.type] || entry.type}
                                {entry.status === 'pending'
                                  ? ' · Kutilmoqda'
                                  : entry.status === 'cancelled'
                                    ? ' · Bekor qilingan'
                                    : ''}
                              </p>
                              <p className="break-words text-[9px] text-stone-400">
                                {entry.description} · {formatDateTime(entry.createdAt)}
                              </p>
                            </div>
                          </div>
                          <span className={`shrink-0 text-[11px] font-black ${entry.amount > 0 ? 'text-emerald-700' : 'text-rose-600'}`}>
                            {entry.amount > 0 ? '+' : ''}{formatSom(entry.amount)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card p-5">
                  <h2 className="text-sm font-black text-emerald-950">To'lovlar tarixi</h2>
                  {myTransactions.length === 0 ? (
                    <p className="mt-2 rounded-xl bg-stone-50 p-4 text-xs text-stone-500">
                      Hozircha platforma to'lovlari yo'q.
                    </p>
                  ) : (
                    <div className="mt-3 space-y-1.5">
                      {myTransactions.map((entry) => (
                        <div key={entry.id} className="flex items-center justify-between gap-3 rounded-xl border border-stone-100 p-2.5">
                          <div className="min-w-0 flex-1">
                            <p className="break-words text-[10px] font-bold text-emerald-950">{entry.description}</p>
                            <p className="text-[9px] text-stone-400">
                              {formatDateTime(entry.createdAt)} ·{' '}
                              {entry.status === 'pending'
                                ? 'kutilmoqda'
                                : entry.status === 'cancelled'
                                  ? 'bekor qilingan'
                                  : 'bajarilgan'}
                            </p>
                          </div>
                          <span className="shrink-0 text-[11px] font-black text-emerald-800">{formatSom(entry.amount)}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'security' && (
              <div className="space-y-3">
                <form onSubmit={savePassword} className="card p-5 sm:p-6">
                  <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                    <KeyRound size={16} className="text-emerald-600" /> Parolni o'zgartirish
                  </h2>
                  <p className="mt-1 text-[11px] text-stone-500">
                    Xavfsizlik uchun kamida 8 belgidan iborat yangi parol o'rnating.
                  </p>
                  <div className="mt-4 space-y-3">
                    <div>
                      <label className="label">Joriy parol</label>
                      <input
                        type="password"
                        value={passwordForm.current}
                        onChange={(event) => setPasswordForm({ ...passwordForm, current: event.target.value })}
                        className="input"
                        placeholder="••••••••"
                        required
                      />
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div>
                        <label className="label">Yangi parol</label>
                        <input
                          type="password"
                          value={passwordForm.next}
                          onChange={(event) => setPasswordForm({ ...passwordForm, next: event.target.value })}
                          className="input"
                          placeholder="Kamida 8 belgi"
                          minLength={8}
                          required
                        />
                      </div>
                      <div>
                        <label className="label">Yangi parolni tasdiqlang</label>
                        <input
                          type="password"
                          value={passwordForm.confirm}
                          onChange={(event) => setPasswordForm({ ...passwordForm, confirm: event.target.value })}
                          className="input"
                          placeholder="Qayta kiriting"
                          minLength={8}
                          required
                        />
                      </div>
                    </div>
                  </div>
                  <button type="submit" className="btn btn-primary mt-4">
                    <Lock size={15} /> Parolni yangilash
                  </button>
                </form>

                {!isAdmin && (
                  <div className="card p-5 sm:p-6">
                    <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                      <Sparkles size={16} className="text-emerald-600" /> Rolni o'zgartirish
                    </h2>
                    <p className="mt-1 text-[11px] text-stone-500">
                      Faoliyatingizga mos rolni tanlang. Rol kabinet imkoniyatlarini o'zgartiradi.
                    </p>
                    <div className="mt-3">
                      <label className="label" htmlFor="profile-role">Rol</label>
                      <select
                        id="profile-role"
                        value={role}
                        onChange={(event) => setRole(event.target.value)}
                        className="input"
                      >
                        {LEGACY_ROLES.includes(currentUser.role) && (
                          <option value={currentUser.role}>
                            {ROLES[currentUser.role].icon} {ROLES[currentUser.role].label} — joriy
                          </option>
                        )}
                        {ROLE_GROUPS.map((group) => (
                          <optgroup key={group.id} label={group.label}>
                            {group.roles.map((roleId) => (
                              <option key={roleId} value={roleId}>
                                {ROLES[roleId].icon} {ROLES[roleId].label}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                      </select>
                      <p className="mt-1.5 text-[10px] leading-relaxed text-stone-500">
                        {role ? ROLES[role].description : "Faoliyatingizga mos rolni tanlang."}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={saveRole}
                      disabled={role === currentUser.role}
                      className="btn btn-primary mt-3"
                    >
                      <Save size={15} /> Rolni saqlash
                    </button>
                  </div>
                )}
              </div>
            )}

            {tab === 'settings' && (
              <div className="space-y-3">
                {!isAdmin && (
                  <div className="card p-5 sm:p-6">
                    <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                      <Sparkles size={16} className="text-emerald-600" /> Bepul platforma
                    </h2>
                    <div className="mt-3 flex flex-col justify-between gap-3 rounded-xl bg-gradient-to-br from-emerald-50 to-lime-50 p-4 sm:flex-row sm:items-center">
                      <div>
                        <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-600">Sizning imkoniyatingiz</p>
                        <p className="mt-0.5 text-lg font-black text-emerald-950">🌱 Obuna yo'q</p>
                        <p className="mt-1 text-[10px] text-stone-500">
                          Cheksiz e'lon · 5% komissiya · kuniga 50 ta AI savol. Oylik yoki yillik to'lov yo'q.
                        </p>
                      </div>
                      <Link to="/narxlar" className="btn btn-secondary btn-sm shrink-0">
                        Batafsil
                      </Link>
                    </div>
                  </div>
                )}

                <div className="card p-5 sm:p-6">
                  <h2 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                    <ShieldCheck size={16} className="text-emerald-600" /> Ma'lumotlar xavfsizligi
                  </h2>
                  <p className="mt-1 text-[11px] leading-relaxed text-stone-500">
                    Profilingiz, buyurtmalaringiz va hamyon harakatlaringiz serverda himoyalangan
                    holda saqlanadi. Parolni unutgan bo'lsangiz, kirish sahifasidagi
                    «Parolni unutdingizmi?» orqali administratorga so'rov yuboring.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link to="/login" className="btn btn-secondary">
                      <KeyRound size={15} /> Parolni tiklash so'rovi
                    </Link>
                  </div>
                  <p className="mt-2 flex items-center gap-1 text-[9px] text-stone-400">
                    <ShieldCheck size={10} /> Sessiya 30 kun amal qiladi va serverda tekshiriladi
                  </p>
                </div>

                <div className="card p-5 sm:p-6">
                  <h2 className="text-sm font-black text-emerald-950">Hisob ma'lumotlari</h2>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    {[
                      ['Foydalanuvchi ID', currentUser.id],
                      ['Ro\'yxatdan o\'tgan', formatDateTime(currentUser.createdAt)],
                      ['Rol', ROLES[currentUser.role].label],
                      ['Holat', currentUser.status === 'active' ? 'Faol' : 'Bloklangan'],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-xl bg-stone-50 p-3">
                        <p className="text-[9px] font-bold uppercase tracking-wide text-stone-400">{label}</p>
                        <p className="mt-0.5 truncate text-[11px] font-bold text-emerald-950">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <OtpModal
        open={cardOtpOpen}
        onClose={() => {
          setCardOtpOpen(false)
          setCardSession(null)
        }}
        purpose="card_link"
        phone={cardForm.phone}
        title="Kartani SMS bilan tasdiqlash"
        subtitle={
          isPaylovCard
            ? `Kod ${cardSession?.otpSentPhone || 'kartaga ulangan raqam'} raqamiga Uzcard/Humo tomonidan yuborildi.`
            : 'Kartaga ulangan telefon raqamiga 6 xonali kod yuborildi.'
        }
        notice={
          isPaylovCard
            ? "Tasdiqlash kodini Uzcard/Humo protsessing markazi kartangizga ulangan telefon raqamiga yubordi. Bu kod Paylov yoki AgroServ emas — bank SMS'i."
            : ''
        }
        confirmLabel="Kartani ulash"
        autoSend={!isPaylovCard}
        initialId={isPaylovCard ? cardSession?.sessionId || '' : ''}
        initialPhoneLast4={isPaylovCard ? String(cardSession?.otpSentPhone || '').slice(-4) : ''}
        onResend={isPaylovCard ? resendCardLink : null}
        onConfirm={confirmCardOtp}
      />

      <OtpModal
        open={withdrawOtpOpen}
        onClose={() => {
          setWithdrawOtpOpen(false)
          setWithdrawPreview(null)
        }}
        purpose="withdrawal"
        title="Pul yechishni tasdiqlash"
        subtitle={
          withdrawPreview
            ? `${formatSom(withdrawPreview.netAmount)} uchun so'rov yuboriladi. Admin bank o'tkazmasini tasdiqlagach kartangizga o'tkaziladi. Komissiya olinmaydi.`
            : 'Kartaga ulangan telefon raqamiga kod yuboriladi.'
        }
        confirmLabel="Yechishni tasdiqlash"
        onConfirm={confirmWithdraw}
      />
    </div>
  )
}
