import { useEffect, useRef, useState } from 'react'
import toast from 'react-hot-toast'
import {
  ArrowRight,
  Bot,
  Camera,
  Image as ImageIcon,
  Leaf,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  User,
  X,
} from 'lucide-react'
import { useStore } from '../context/StoreContext'
import { AI_SUGGESTIONS } from '../lib/ai'
import { api } from '../lib/api'
import { formatSom } from '../lib/format'
import PageHero from '../components/PageHero'

const INITIAL_MESSAGES = [
  {
    id: 'welcome',
    role: 'assistant',
    text:
      "Assalomu alaykum! Men AgroServ AI agronom maslahatchisiman. 🌱\n\n" +
      "Ekinlar, ko'chat, kasalliklar, o'g'itlash, sug'orish, chorvachilik va bozor narxlari bo'yicha savol bering. " +
      "Mahsulotni qachon sotish kerakligini SIAT STAT rasmiy narxlari asosida tahlil qilib beraman. " +
      "Faqat qishloq xo'jaligi va agro sohaga oid savollarga javob beraman.",
    at: new Date().toISOString(),
  },
]

const ENGINE_NAMES = {
  gemini: 'Gemini',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  openai: 'OpenAI',
  llm7: 'LLM7',
  ovh: 'OVHcloud',
  pollinations: 'Pollinations',
  cache: 'Tezkor javob',
  siat: 'SIAT tahlili',
}

const MARKET_MONTHS_UZ = [
  'yanvar',
  'fevral',
  'mart',
  'aprel',
  'may',
  'iyun',
  'iyul',
  'avgust',
  'sentabr',
  'oktabr',
  'noyabr',
  'dekabr',
]

function cleanProductName(name) {
  return String(name || '').replace(/\s*\([^)]*\)\s*/g, ' ').trim()
}

function marketUnitSuffix(unit) {
  const value = String(unit || '').toLowerCase()
  if (value.includes('litr')) return '/litr'
  if (value.includes('dona')) return '/10 dona'
  return '/kg'
}

function marketPeriodLabel(period) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(period || ''))
  if (!match) return String(period || '')
  return `${match[1]}-yil ${MARKET_MONTHS_UZ[Number(match[2]) - 1] || ''}`
}

function MessageText({ text, contactAdmin }) {
  if (!contactAdmin) return <p className="whitespace-pre-line">{text}</p>
  const parts = String(text).split('adminga')
  return (
    <p className="whitespace-pre-line">
      {parts.map((part, index) => (
        <span key={index}>
          {part}
          {index < parts.length - 1 && (
            <a
              href="https://t.me/utkrvc09"
              target="_blank"
              rel="noreferrer"
              className="font-bold text-emerald-700 underline decoration-emerald-400 underline-offset-2"
            >
              adminga
            </a>
          )}
        </span>
      ))}
    </p>
  )
}

async function prepareImage(file) {
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error('read'))
    reader.readAsDataURL(file)
  })

  const img = await new Promise((resolve, reject) => {
    const element = new Image()
    element.onload = () => resolve(element)
    element.onerror = () => reject(new Error('decode'))
    element.src = dataUrl
  })

  const maxSide = 1400
  const scale = Math.min(1, maxSide / Math.max(img.width, img.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(img.width * scale))
  canvas.height = Math.max(1, Math.round(img.height * scale))
  const context = canvas.getContext('2d')
  context.drawImage(img, 0, 0, canvas.width, canvas.height)
  return canvas.toDataURL('image/jpeg', 0.85)
}

const TOPICS = [
  { icon: '🍅', label: 'Pomidor', text: "Pomidorda barglari sariq bo'lib qoldi, nima qilay?" },
  { icon: '🌾', label: "Bug'doy", text: "Bug'doyni qanday o'g'itlash kerak?" },
  { icon: '📈', label: 'Olma narxi', text: "Olmani qachon sotish kerak?" },
  { icon: '💧', label: "Sug'orish", text: "Tomchilatib sug'orish tizimini qanday o'rnataman?" },
  { icon: '🥩', label: "Go'sht narxi", text: "Mol go'shti narxi qachon yuqori bo'ladi?" },
  { icon: '📊', label: 'Bozor', text: "Bozorda narxlar qanday o'zgargan?" },
]

export default function AiAdvisor() {
  const { plan, aiRemaining, usedToday, sendAiMessage } = useStore()
  const [messages, setMessages] = useState(INITIAL_MESSAGES)
  const [input, setInput] = useState('')
  const [typing, setTyping] = useState(false)
  const [image, setImage] = useState(null)
  const [limitHit, setLimitHit] = useState(false)
  const [engine, setEngine] = useState('')
  const [market, setMarket] = useState(null)
  const [marketLoading, setMarketLoading] = useState(true)
  const bottomRef = useRef(null)
  const fileRef = useRef(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, typing])

  useEffect(() => {
    let cancelled = false
    api
      .get('/market-prices')
      .then((data) => {
        if (!cancelled) setMarket(data)
      })
      .catch(() => {
        if (!cancelled) setMarket(null)
      })
      .finally(() => {
        if (!cancelled) setMarketLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [])

  function handleImage(event) {
    const file = event.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) {
      toast.error('Faqat rasm faylini yuklang')
      return
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error("Rasm hajmi 8 MB dan kichik bo'lsin")
      return
    }
    setImage({ file, url: URL.createObjectURL(file), name: file.name })
  }

  function clearImage() {
    setImage(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  async function send(text) {
    const content = String(text || '').trim()
    if (!content && !image) return
    if (typing) return

    setTyping(true)

    let imageDataUrl = ''
    if (image?.file) {
      try {
        imageDataUrl = await prepareImage(image.file)
      } catch {
        setTyping(false)
        toast.error("Rasmni o'qib bo'lmadi. JPG yoki PNG formatda yuboring.")
        return
      }
    }

    const history = messages
      .filter((message) => message.id !== 'welcome')
      .slice(-8)
      .map((message) => ({ role: message.role, content: message.text }))

    const imageUrl = image?.url || null
    const userMessage = {
      id: `u${Date.now()}`,
      role: 'user',
      text: content || 'Yuklangan rasmni tahlil qiling',
      image: imageUrl,
      at: new Date().toISOString(),
    }
    setMessages((prev) => [...prev, userMessage])
    setInput('')
    clearImage()

    const result = await sendAiMessage({
      message: content || 'Yuklangan rasmni tahlil qiling',
      history,
      imageDataUrl,
    })

    if (!result.ok) {
      setTyping(false)
      if (result.code === 'AI_LIMIT') {
        setLimitHit(true)
        toast.error(result.error || "Kunlik bepul AI limiti tugadi. Ertaga qayta urinib ko'ring.")
        return
      }
      const errorText =
        result.error || "AI xizmatiga vaqtincha ulanib bo'lmadi. Birozdan keyin qayta urinib ko'ring."
      toast.error(errorText)
      setMessages((prev) => [
        ...prev,
        {
          id: `a${Date.now()}`,
          role: 'assistant',
          text: `⚠️ ${errorText}`,
          contactAdmin:
            result.code === 'AI_NOT_CONFIGURED' || result.code === 'AI_UNAVAILABLE',
          at: new Date().toISOString(),
        },
      ])
      return
    }

    setLimitHit(false)
    setEngine(ENGINE_NAMES[result.provider] || 'AI')
    setMessages((prev) => [
      ...prev,
      {
        id: `a${Date.now()}`,
        role: 'assistant',
        text: result.reply,
        at: new Date().toISOString(),
      },
    ])
    setTyping(false)
  }

  function handleSubmit(event) {
    event.preventDefault()
    send(input)
  }

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      send(input)
    }
  }

  function clearChat() {
    setMessages(INITIAL_MESSAGES)
    clearImage()
    setInput('')
    toast.success('Suhbat tozalandi')
  }

  return (
    <div>
      <PageHero
        eyebrow="AI maslahatchi"
        title="Agronom maslahati — 24/7"
        description="Ekinlar, ko'chat, kasalliklar, o'g'itlash, sug'orish va bozor narxlari bo'yicha savollaringizga real AI javob beradi. Mahsulotni qachon sotish — SIAT STAT tahlili asosida. Faqat agro soha."
        breadcrumbs={[{ label: 'AI maslahatchi' }]}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <span className="flex items-center gap-1.5 rounded-full border border-lime-300/25 bg-lime-300/10 px-3 py-1 text-[11px] font-bold text-lime-300">
              <Sparkles size={12} /> Bepul platforma
            </span>
            <span className="rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-semibold text-emerald-100/70">
              {aiRemaining === Infinity ? 'Cheksiz savol' : `${aiRemaining} ta savol qoldi`}
            </span>
          </div>
        }
      />

      <section className="container-page py-6 sm:py-8">
        <div className="grid gap-4 lg:grid-cols-[1.35fr_0.65fr]">
          {/* CHAT */}
          <div className="card flex h-[520px] flex-col overflow-hidden sm:h-[640px]">
            <div className="flex items-center justify-between gap-3 border-b border-emerald-950/[0.07] bg-cream/50 px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-10 w-10 items-center justify-center rounded-[10px] bg-emerald-950 text-lime-300">
                  <Bot size={20} />
                  <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-cream bg-emerald-600" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-emerald-950">AgroServ AI</p>
                  <p className="flex items-center gap-1 font-mono text-[9px] uppercase tracking-[0.1em] text-emerald-700">
                    <span className="h-1.5 w-1.5 animate-pulse-soft rounded-full bg-emerald-500" />
                    Onlayn · {engine || 'AI maslahat'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={clearChat}
                className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[10px] font-bold text-stone-400 transition hover:bg-white hover:text-rose-500"
              >
                <Trash2 size={12} /> Tozalash
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto bg-[radial-gradient(circle_at_20%_10%,#f0fdf4,transparent_45%),radial-gradient(circle_at_90%_80%,#fefce8,transparent_40%)] px-4 py-4">
              {messages.map((message) => (
                <div
                  key={message.id}
                  className={`flex gap-2 ${message.role === 'user' ? 'flex-row-reverse' : ''}`}
                >
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-sm ${
                      message.role === 'user'
                        ? 'bg-emerald-950 text-lime-300'
                        : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {message.role === 'user' ? <User size={15} /> : <Bot size={15} />}
                  </span>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-sm ${
                      message.role === 'user'
                        ? 'rounded-tr-sm bg-emerald-700 text-white'
                        : 'rounded-tl-sm border border-emerald-900/5 bg-white text-stone-700'
                    }`}
                  >
                    {message.image && (
                      <div className="mb-2 overflow-hidden rounded-xl border border-white/20">
                        <img src={message.image} alt="Yuklangan rasm" className="max-h-40 w-full object-cover" />
                      </div>
                    )}
                    <MessageText text={message.text} contactAdmin={message.contactAdmin} />
                    <p
                      className={`mt-1.5 text-[9px] font-medium ${
                        message.role === 'user' ? 'text-emerald-100/60' : 'text-stone-400'
                      }`}
                    >
                      {new Date(message.at).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              ))}

              {typing && (
                <div className="flex gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                    <Bot size={15} />
                  </span>
                  <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-sm border border-emerald-900/5 bg-white px-4 py-3 shadow-sm">
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400" style={{ animationDelay: '0ms' }} />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400" style={{ animationDelay: '120ms' }} />
                    <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-emerald-400" style={{ animationDelay: '240ms' }} />
                    <span className="ml-1 text-[10px] font-semibold text-stone-400">AI o'ylayapti...</span>
                  </div>
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            {limitHit && (
              <div className="border-t border-rose-100 bg-rose-50 px-4 py-2.5">
                <p className="text-[11px] font-semibold text-rose-700">
                  Kunlik bepul limit tugadi. Ertaga qayta urinib ko'ring.
                </p>
              </div>
            )}

            <div className="border-t border-emerald-900/5 bg-white px-3 py-3">
              {image && (
                <div className="mb-2 flex items-center gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-2">
                  <img src={image.url} alt="Ko'rinish" className="h-10 w-10 rounded-lg object-cover" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10px] font-bold text-emerald-950">{image.name}</p>
                    <p className="text-[9px] text-emerald-600">Rasm tahlilga qo'shiladi</p>
                  </div>
                  <button type="button" onClick={clearImage} className="text-stone-400 hover:text-rose-500">
                    <X size={15} />
                  </button>
                </div>
              )}

              <form onSubmit={handleSubmit} className="flex items-end gap-2">
                <input ref={fileRef} type="file" accept="image/*" onChange={handleImage} className="hidden" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-stone-400 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-600"
                  aria-label="Rasm yuklash"
                >
                  <Camera size={18} />
                </button>
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={handleKeyDown}
                  rows={1}
                  placeholder="Savolingizni yozing... (Enter — yuborish)"
                  className="input max-h-28 min-h-10 flex-1 resize-none py-2.5 text-xs"
                />
                <button
                  type="submit"
                  disabled={typing || (!input.trim() && !image)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-stone-300"
                  aria-label="Yuborish"
                >
                  {typing ? <Loader2 size={17} className="animate-spin" /> : <Send size={17} />}
                </button>
              </form>
              <p className="mt-1.5 text-center text-[9px] text-stone-400">
                AI javoblari umumiy maslahat xarakteriga ega. Muhim qarorlar uchun agronomga murojaat qiling.
              </p>
            </div>
          </div>

          {/* SIDE */}
          <div className="min-w-0 space-y-3">
            <div className="card p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                  <TrendingUp size={15} className="text-emerald-600" /> SIAT bozor narxlari
                </h3>
                {market?.latestPeriod && (
                  <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
                    {marketPeriodLabel(market.latestPeriod)}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[10px] leading-relaxed text-stone-500">
                Rasmiy statistika narxlari (1 kg, 1 litr yoki 10 dona). Mahsulotni tanlab, qachon
                sotish bo'yicha tahlil oling.
              </p>
              {marketLoading ? (
                <div className="mt-3 flex items-center gap-2 text-[10px] text-stone-400">
                  <Loader2 size={12} className="animate-spin" /> Narxlar yuklanmoqda...
                </div>
              ) : market?.products?.length ? (
                <div className="no-scrollbar mt-2.5 max-h-64 space-y-1 overflow-y-auto pr-0.5">
                  {market.products.map((product) => (
                    <button
                      key={product.code}
                      type="button"
                      onClick={() =>
                        send(`${cleanProductName(product.name)} narxi qachon ko'tariladi va qachon sotish kerak?`)
                      }
                      disabled={typing}
                      title={`${product.name} — ${marketPeriodLabel(product.latest?.period)}`}
                      className="flex w-full items-center justify-between gap-2 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50/60 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-stone-600">
                        {cleanProductName(product.name)}
                      </span>
                      <span className="shrink-0 font-mono text-[9px] font-bold text-emerald-800">
                        {formatSom(product.latest?.price)}
                        {marketUnitSuffix(product.unit)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="mt-2 rounded-lg bg-stone-50 px-2.5 py-2 text-[10px] text-stone-500">
                  Narxlar bazasi hozircha yuklanmagan.
                </p>
              )}
              <p className="mt-2 text-[9px] leading-relaxed text-stone-400">
                Manba:{' '}
                <a
                  href="https://siat.stat.uz/data/1327/"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-emerald-700 underline-offset-2 hover:underline"
                >
                  SIAT STAT
                </a>{' '}
                — O'zbekiston Respublikasi Milliy statistika qo'mitasi. Tarixiy ma'lumotlar kelajak
                narxi kafolati emas.
              </p>
            </div>

            <div className="card p-4">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                <Leaf size={15} className="text-emerald-600" /> Tez savollar
              </h3>
              <div className="mt-2.5 grid gap-1.5">
                {TOPICS.map((topic) => (
                  <button
                    key={topic.label}
                    type="button"
                    onClick={() => send(topic.text)}
                    className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-2.5 py-2 text-left transition hover:border-emerald-300 hover:bg-emerald-50/60"
                  >
                    <span className="text-base">{topic.icon}</span>
                    <span className="min-w-0 flex-1 truncate text-[10px] font-semibold text-stone-600">{topic.text}</span>
                    <ArrowRight size={12} className="shrink-0 text-stone-300" />
                  </button>
                ))}
              </div>
            </div>

            <div className="card p-4">
              <h3 className="flex items-center gap-1.5 text-sm font-black text-emerald-950">
                <Sparkles size={15} className="text-emerald-600" /> Tavsiya etilgan savollar
              </h3>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {AI_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => send(suggestion)}
                    className="rounded-full border border-emerald-100 bg-emerald-50/70 px-2.5 py-1 text-[10px] font-semibold text-emerald-700 transition hover:border-emerald-300 hover:bg-emerald-100"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            <div className="card p-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-emerald-950">Kunlik bepul limit</h3>
                <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold text-emerald-700">
                  Fair use
                </span>
              </div>
              <div className="mt-2 flex items-end justify-between">
                <p className="text-2xl font-black text-emerald-950">
                  {usedToday}
                  <span className="text-xs font-bold text-stone-400">
                    /{plan.ai === Infinity ? '∞' : plan.ai}
                  </span>
                </p>
                <p className="text-[10px] font-semibold text-stone-400">savol ishlatildi</p>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
                <div
                  className="h-full rounded-full bg-emerald-700"
                  style={{
                    width:
                      plan.ai === Infinity
                        ? '12%'
                        : `${Math.min(100, (usedToday / plan.ai) * 100)}%`,
                  }}
                />
              </div>
              <p className="mt-3 rounded-xl bg-emerald-50 px-3 py-2 text-[10px] leading-relaxed text-emerald-800">
                Limit har kuni yangilanadi. Bu barcha foydalanuvchilar uchun bepul fair-use cheklovi —
                obuna yoki qo'shimcha to'lov talab qilinmaydi.
              </p>
            </div>

            <div className="rounded-2xl border border-amber-100 bg-amber-50 p-4">
              <p className="flex items-center gap-1.5 text-[11px] font-black text-amber-900">
                <ImageIcon size={14} /> Rasm yuborish
              </p>
              <p className="mt-1 text-[10px] leading-relaxed text-amber-800/80">
                Kasallik belgilari bo'lgan barg yoki meva rasmini yuklang. AI rasm nomi va siz yozgan
                belgilar asosida umumiy tahlil beradi. Aniq tashxis uchun agronomga murojaat qiling.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
