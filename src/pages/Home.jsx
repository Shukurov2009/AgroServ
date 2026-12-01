import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bot,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Lock,
  Package,
  Search,
  ShieldCheck,
  Smartphone,
  Store,
  Truck,
} from 'lucide-react'
import { useStore } from '../context/StoreContext'
import { CATEGORIES } from '../lib/constants'
import { formatNumber } from '../lib/format'
import ProductCard from '../components/ProductCard'
import ServiceCard from '../components/ServiceCard'
import VideoCard from '../components/VideoCard'
import SectionHeader from '../components/SectionHeader'
import CategoryIcon from '../components/CategoryIcon'

const QUICK_TAGS = ['Traktor', 'Olma', 'Karbamid', 'Agronom', 'Kombayn']

const STEPS = [
  {
    icon: Store,
    title: "Ro'yxatdan o'ting",
    text: "Fermer, sotuvchi, usta yoki agronom sifatida bir daqiqada hisob oching.",
  },
  {
    icon: Search,
    title: 'Keraklini toping',
    text: "Bozordan mahsulot tanlang yoki xizmat ko'rsatuvchi mutaxassisni toping.",
  },
  {
    icon: CheckCircle2,
    title: 'Xavfsiz yakunlang',
    text: "Hamyon, bank o'tkazmasi yoki naqd orqali to'lang, buyurtmani kuzatib boring.",
  },
]

const TRUST = [
  { icon: ShieldCheck, title: 'Tekshirilgan sotuvchilar', text: "Har bir sotuvchi profili va mahsuloti moderatsiyadan o'tadi." },
  { icon: CircleDollarSign, title: "Xavfsiz to'lov", text: "Karta, hamyon yoki naqd — barcha to'lovlar tarixi saqlanadi." },
  { icon: Bot, title: 'AI agronom maslahati', text: 'Kuniga 50 ta bepul savol — obuna talab qilinmaydi.' },
  { icon: Truck, title: 'Yetkazib berish', text: "1 000 000 so'mdan yuqori buyurtmalarga yetkazish bepul." },
]

const PLATFORM_FEATURES = [
  { icon: Store, title: "Cheksiz e'lonlar", text: 'Mahsulot va xizmatlarni cheklovsiz joylang.' },
  { icon: CircleDollarSign, title: '5% komissiya', text: 'Savdo summasining 95% sotuvchiga qoladi.' },
  { icon: Bot, title: 'Bepul AI', text: 'Kuniga 50 ta agronomik savol.' },
  { icon: Package, title: 'Bepul hamyon', text: "To'lovlar va buyurtmalar bitta joyda." },
]

export default function Home() {
  const navigate = useNavigate()
  const { products, services, videos, users, orders, reviews, settings, currentUser } = useStore()
  const [query, setQuery] = useState('')

  const featured = [
    ...products.filter((product) => product.featured && product.status === 'active'),
    ...products.filter((product) => !product.featured && product.status === 'active'),
  ].slice(0, 4)

  const topServices = [...services].sort((a, b) => b.rating - a.rating).slice(0, 3)
  const latestVideos = videos.slice(0, 3)
  const totalRevenue = orders
    .filter((order) => order.status !== 'cancelled')
    .reduce((sum, order) => sum + order.total, 0)
  const completedOrders = orders.filter((order) => order.status === 'completed').length
  const averageRating = reviews.length
    ? reviews.reduce((sum, review) => sum + review.stars, 0) / reviews.length
    : 0
  const regionsCount = new Set(users.map((user) => user.region).filter(Boolean)).size
  const weeklyBars = Array.from({ length: 7 }, (_, index) => {
    const day = new Date()
    day.setDate(day.getDate() - (6 - index))
    const key = day.toISOString().slice(0, 10)
    return orders
      .filter((order) => order.status !== 'cancelled' && order.createdAt?.slice(0, 10) === key)
      .reduce((sum, order) => sum + order.total, 0)
  })
  const maxBar = Math.max(...weeklyBars, 1)

  const heroStats = [
    [formatNumber(users.length), 'Foydalanuvchi'],
    [formatNumber(products.length + services.length), "E'lon"],
    [String(regionsCount), 'Viloyat'],
    [averageRating ? `${averageRating.toFixed(1)}/5` : '—', 'Reyting'],
  ]

  const trustStats = [
    [averageRating ? `${averageRating.toFixed(1)}/5` : '—', "O'rtacha reyting"],
    [settings.workingHours || '09:00–19:00', "Qo'llab-quvvatlash"],
    [formatNumber(completedOrders), 'Yakunlangan buyurtma'],
    ['5%', 'Savdo komissiyasi'],
  ]

  function handleSearch(event) {
    event.preventDefault()
    navigate(`/bozor${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''}`)
  }

  return (
    <div>
      {/* HERO */}
      <section className="hero-cream relative overflow-hidden">
        <div className="container-page pt-12 sm:pt-16 lg:pt-20">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-emerald-800">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" />
              O'zbekistonning raqamli agro ekotizimi
            </span>

            <h1 className="mt-5 text-balance text-[clamp(2.5rem,6vw,4.6rem)] font-semibold leading-[0.98] tracking-[-0.05em] text-emerald-950">
              Fermer uchun hamma narsa. <span className="marker-lime">Bir joyda.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-[37rem] text-[14px] leading-relaxed text-stone-600 sm:text-[15.5px]">
              Agro texnika, yangi meva-sabzavot, o'g'itlar, tajribali ustalar va agronomlar.
              Sotib oling, soting, xizmat yollang va AI maslahat oling.
            </p>

            <form
              onSubmit={handleSearch}
              className="mx-auto mt-8 flex max-w-[620px] items-center gap-1.5 rounded-[14px] border border-emerald-950/15 bg-[#fffdf8] p-1.5 shadow-[0_12px_30px_-26px_rgba(11,31,21,0.5)]"
            >
              <Search size={18} className="ml-2.5 shrink-0 text-stone-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Traktor, olma, karbamid yoki agronom..."
                className="min-w-0 flex-1 bg-transparent px-1 py-2.5 text-[13px] text-emerald-950 outline-none placeholder:text-stone-400"
              />
              <button
                type="submit"
                className="btn btn-primary h-10 w-10 shrink-0 rounded-[10px] px-0 sm:h-auto sm:w-auto sm:px-5 sm:py-2.5"
                aria-label="Qidirish"
              >
                <span className="hidden sm:inline">Qidirish</span>
                <ArrowRight size={16} className="sm:hidden" />
                <ArrowRight size={14} className="hidden sm:inline" />
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[11px] text-stone-500">
              <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-stone-400">Mashhur</span>
              {QUICK_TAGS.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => navigate(`/bozor?q=${encodeURIComponent(tag)}`)}
                  className="underline-offset-4 transition hover:text-emerald-950 hover:underline"
                >
                  {tag}
                </button>
              ))}
            </div>

            <div className="mt-7 flex flex-wrap justify-center gap-2.5">
              <Link to="/bozor" className="btn btn-dark btn-lg">
                Bozorni ko'rish <ArrowRight size={16} />
              </Link>
              <Link to="/ilova" className="btn btn-secondary btn-lg">
                <Smartphone size={16} /> Ilovani olish
              </Link>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[11px] text-stone-500">
              <span className="flex items-center gap-1.5">
                <ShieldCheck size={13} className="text-emerald-700" /> Xavfsiz to'lov
              </span>
              <span className="flex items-center gap-1.5">
                <BadgeCheck size={13} className="text-emerald-700" /> Tekshirilgan sotuvchilar
              </span>
              <span className="flex items-center gap-1.5">
                <Bot size={13} className="text-emerald-700" /> AI agronom
              </span>
            </div>
          </div>

          {/* PLATFORM PREVIEW */}
          <div className="relative mx-auto mt-11 max-w-[1060px] sm:mt-14">
            <div className="overflow-hidden rounded-[16px] border border-emerald-950/[0.14] bg-[#fffdf8] shadow-[0_40px_90px_-52px_rgba(11,31,21,0.5)]">
              <div className="flex h-9 items-center gap-2 border-b border-emerald-950/[0.07] bg-cream-deep/45 px-3.5">
                <span className="flex gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-emerald-950/15" />
                  <span className="h-2 w-2 rounded-full bg-emerald-950/15" />
                  <span className="h-2 w-2 rounded-full bg-emerald-950/15" />
                </span>
                <span className="mx-auto flex items-center gap-1.5 rounded-md border border-emerald-950/10 bg-white px-3 py-[3px] font-mono text-[9px] text-stone-500">
                  <Lock size={8} /> agroserv.uz
                </span>
                <span className="w-10" />
              </div>

              <div className="grid lg:grid-cols-[178px_1fr] xl:grid-cols-[178px_1fr_228px]">
                <aside className="hidden border-r border-emerald-950/[0.07] p-3.5 lg:block">
                  <div className="flex items-center gap-2 px-1.5">
                    <img src="/logo.svg" alt="" className="h-6 w-6 rounded-[7px]" />
                    <span className="text-[12px] font-semibold tracking-[-0.02em] text-emerald-950">AgroServ</span>
                  </div>
                  <nav className="mt-4 space-y-0.5">
                    {[
                      { label: 'Bozor', icon: Store, active: true },
                      { label: 'Xizmatlar', icon: CircleDollarSign },
                      { label: 'Ish o\'rinlari', icon: BadgeCheck },
                      { label: 'Videolar', icon: CheckCircle2 },
                      { label: 'AI agronom', icon: Bot },
                    ].map(({ label, icon: Icon, active }) => (
                      <div
                        key={label}
                        className={`flex items-center gap-2 rounded-md px-2 py-1.5 text-[10.5px] ${
                          active ? 'bg-emerald-950 text-white' : 'text-stone-500'
                        }`}
                      >
                        <Icon size={12} className={active ? 'text-lime-300' : 'text-stone-400'} />
                        {label}
                      </div>
                    ))}
                  </nav>
                  <div className="mt-5 rounded-lg border border-emerald-950/[0.08] p-2.5">
                    <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-stone-400">Bugun</p>
                    <p className="mt-1 text-[10px] leading-snug text-stone-600">
                      {settings.workingHours || '09:00–19:00'} gacha qo'llab-quvvatlash
                    </p>
                  </div>
                </aside>

                <div className="min-w-0 p-4 sm:p-5">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <p className="font-mono text-[8.5px] uppercase tracking-[0.12em] text-stone-400">
                        Bugungi bozor
                      </p>
                      <p className="mt-1 text-[15px] font-semibold tracking-[-0.02em] text-emerald-950">
                        Yangi takliflar
                      </p>
                    </div>
                    <span className="hidden items-center gap-1 text-[10px] font-medium text-emerald-800 sm:flex">
                      Barchasi <ArrowRight size={11} />
                    </span>
                  </div>

                  <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {(featured.length ? featured : Array.from({ length: 4 }, () => null)).map((product, index) => (
                      <div
                        key={product?.id || index}
                        className="rounded-lg border border-emerald-950/[0.08] bg-white p-1.5"
                      >
                        <div className="flex h-14 items-center justify-center rounded-md bg-cream-deep/55 text-[26px] sm:h-16">
                          {product?.emoji || '🌱'}
                        </div>
                        <p className="mt-1.5 line-clamp-1 text-[9.5px] font-medium text-emerald-950">
                          {product?.title || 'Yangi e\'lon'}
                        </p>
                        <p className="mt-0.5 truncate text-[9px] text-stone-400">
                          {product ? `${formatNumber(product.price)} so'm` : 'Tez orada'}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <div className="rounded-lg border border-emerald-950/[0.08] p-2.5">
                      <div className="flex items-center justify-between">
                        <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-stone-400">
                          Haftalik savdo
                        </p>
                        <span className="text-[8.5px] text-emerald-700">+{formatNumber(orders.length)}</span>
                      </div>
                      <div className="mt-2.5 flex h-12 items-end gap-1">
                        {weeklyBars.map((value, index) => (
                          <div key={index} className="flex h-full flex-1 items-end">
                            <div
                              className={`w-full rounded-[2px] ${index === 6 ? 'bg-emerald-800' : 'bg-emerald-950/20'}`}
                              style={{ height: `${Math.max(8, Math.round((value / maxBar) * 100))}%` }}
                            />
                          </div>
                        ))}
                      </div>
                      <div className="mt-1 flex justify-between font-mono text-[7px] text-stone-400">
                        {['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'].map((day) => (
                          <span key={day}>{day}</span>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg border border-emerald-950/[0.08] p-2.5">
                      <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-stone-400">AI agronom</p>
                      <div className="mt-2 flex items-center gap-2">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-emerald-950 text-lime-300">
                          <Bot size={13} />
                        </span>
                        <p className="text-[9.5px] leading-snug text-stone-600">
                          Pomidor bargidagi dog'lar sababini aniqlang
                        </p>
                      </div>
                      <div className="mt-2 rounded-md bg-cream px-2 py-1.5 text-[8.5px] leading-snug text-stone-500">
                        Bargning pastki qismida namlik ko'p...
                      </div>
                    </div>
                  </div>
                </div>

                <aside className="hidden border-l border-emerald-950/[0.07] p-3.5 xl:block">
                  <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-stone-400">Platforma</p>
                  <div className="mt-3 space-y-3">
                    {heroStats.slice(0, 3).map(([value, label]) => (
                      <div key={label} className="flex items-baseline justify-between gap-2">
                        <span className="text-[10px] text-stone-500">{label}</span>
                        <span className="text-[14px] font-semibold tracking-[-0.02em] text-emerald-950">{value}</span>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 border-t border-emerald-950/[0.07] pt-3">
                    <p className="font-mono text-[8px] uppercase tracking-[0.12em] text-stone-400">Savdo hajmi</p>
                    <p className="mt-1.5 text-[17px] font-semibold leading-none tracking-[-0.03em] text-emerald-950">
                      {formatNumber(totalRevenue)}
                    </p>
                    <p className="mt-1 text-[9px] text-stone-400">
                      so'm · {formatNumber(orders.length)} buyurtma
                    </p>
                  </div>
                  <div className="mt-4 rounded-lg bg-lime-300 p-2.5 text-emerald-950">
                    <p className="text-[10px] font-semibold leading-tight">5% komissiya</p>
                    <p className="mt-1 text-[8.5px] leading-snug text-emerald-950/70">
                      Obuna yo'q. Faqat savdodan.
                    </p>
                  </div>
                </aside>
              </div>
            </div>
            <p className="mt-3 text-center font-mono text-[8.5px] uppercase tracking-[0.14em] text-stone-400">
              Platformaning haqiqiy ko'rinishi · jonli ma'lumotlar
            </p>
          </div>

          {/* STAT STRIP */}
          <div className="mt-9 grid grid-cols-2 gap-px border-y border-emerald-950/10 bg-emerald-950/10 sm:grid-cols-4">
            {heroStats.map(([value, label]) => (
              <div key={label} className="bg-cream px-3 py-4 sm:px-5 sm:py-5">
                <p className="font-mono text-[8.5px] uppercase tracking-[0.14em] text-stone-400">{label}</p>
                <p className="mt-1.5 text-[23px] font-semibold leading-none tracking-[-0.035em] text-emerald-950">
                  {value}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CATEGORIES */}
      <section className="section-pad">
        <div className="container-page">
          <SectionHeader
            eyebrow="Bo'limlar"
            title="Kerakli yo'nalishni tanlang"
            description="Bozor, xizmatlar, ish o'rinlari va bilimlar — fermer uchun zarur bo'lgan barcha yo'nalishlar."
            action="Barcha bo'limlar"
            actionTo="/bozor"
          />
          <div className="grid border-t border-emerald-950/10 md:grid-cols-2">
            {CATEGORIES.map((category, index) => {
              const to =
                category.id === 'xizmat' || category.id === 'agronom'
                  ? '/xizmatlar'
                  : category.id === 'ish'
                    ? '/ishlar'
                    : `/bozor?tur=${category.id}`
              const count =
                category.id === 'xizmat' || category.id === 'agronom'
                  ? services.filter((service) =>
                      category.id === 'xizmat' ? service.type === 'worker' : service.type === 'agronomist',
                    ).length
                  : category.id === 'ish'
                    ? null
                    : products.filter((product) => product.category === category.id).length

              return (
                <Link
                  key={category.id}
                  to={to}
                  className={`group flex items-center gap-3.5 border-b border-emerald-950/10 py-4 transition hover:bg-[#fffdf8] sm:gap-4 sm:py-5 ${
                    index % 2 === 0 ? 'md:border-r md:pr-5' : 'md:pl-5'
                  }`}
                >
                  <span className="w-5 shrink-0 font-mono text-[9px] text-stone-400">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-cream-deep/70 text-emerald-900">
                    <CategoryIcon id={category.id} size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-2">
                      <span className="truncate text-[14px] font-medium tracking-[-0.01em] text-emerald-950">
                        {category.label}
                      </span>
                      {count !== null && (
                        <span className="font-mono text-[8.5px] text-stone-400">{count} ta</span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-stone-500">
                      {category.description}
                    </span>
                  </span>
                  <ChevronRight
                    size={15}
                    className="shrink-0 text-stone-300 transition group-hover:translate-x-0.5 group-hover:text-emerald-800"
                  />
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* FEATURED PRODUCTS */}
      <section className="section-alt">
        <div className="container-page section-pad">
          <SectionHeader
            eyebrow="Top mahsulotlar"
            title="Fermerlar eng ko'p tanlayotgan takliflar"
            description="Tekshirilgan sotuvchilardan agro texnika, yangi hosil va sifatli o'g'itlar."
            action="Bozorga o'tish"
            actionTo="/bozor"
          />
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {featured.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </div>
      </section>

      {/* WHY US */}
      <section className="section-pad">
        <div className="container-page">
          <div className="grid gap-8 lg:grid-cols-[0.82fr_1.18fr] lg:gap-12">
            <div>
              <span className="eyebrow-chip mb-3">
                <ShieldCheck size={12} /> Nega AgroServ?
              </span>
              <h2 className="text-balance text-[clamp(1.7rem,3vw,2.5rem)] font-semibold leading-[1.06] tracking-[-0.04em] text-emerald-950">
                Har bir bitim orqasida ishonch turadi
              </h2>
              <p className="mt-3 max-w-sm text-[13px] leading-relaxed text-stone-600">
                Tekshirilgan profillar, shaffof narxlar va xavfsiz to'lov — fermer uchun
                kerakli minimal kafolatlar.
              </p>
              <Link
                to="/haqida"
                className="mt-5 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-emerald-800 transition hover:text-emerald-950"
              >
                Platforma haqida <ArrowUpRight size={13} />
              </Link>
            </div>

            <div className="grid gap-px overflow-hidden rounded-[16px] border border-emerald-950/10 bg-emerald-950/10 sm:grid-cols-2">
              {TRUST.map((item) => {
                const Icon = item.icon
                return (
                  <div key={item.title} className="bg-[#fffdf8] p-5">
                    <Icon size={18} strokeWidth={1.8} className="text-emerald-700" />
                    <h3 className="mt-3 text-[13px] font-semibold tracking-[-0.01em] text-emerald-950">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">{item.text}</p>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* HOW IT WORKS */}
      <section id="qanday-ishlaydi" className="bg-emerald-950 text-white">
        <div className="container-page section-pad">
          <div className="max-w-2xl">
            <span className="eyebrow-chip eyebrow-chip-dark mb-3">Qanday ishlaydi</span>
            <h2 className="text-balance text-[clamp(1.7rem,3vw,2.6rem)] font-semibold leading-[1.06] tracking-[-0.04em] text-white">
              Uch qadamda foydalanishni boshlang
            </h2>
            <p className="mt-3 max-w-xl text-[13px] leading-relaxed text-emerald-100/55">
              Ro'yxatdan o'tishdan to buyurtmani yakunlashgacha — hammasi sodda va tushunarli.
            </p>
          </div>

          <div className="mt-10 grid divide-y divide-white/10 border-y border-white/10 md:grid-cols-3 md:divide-x md:divide-y-0">
            {STEPS.map((step, index) => {
              const Icon = step.icon
              return (
                <div key={step.title} className="py-6 md:px-7 md:py-8 md:first:pl-0 md:last:pr-0">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-[10px] tracking-[0.14em] text-lime-300">
                      0{index + 1}
                    </span>
                    <Icon size={17} strokeWidth={1.7} className="text-emerald-100/35" />
                  </div>
                  <h3 className="mt-5 text-[16px] font-semibold tracking-[-0.02em] text-white">
                    {step.title}
                  </h3>
                  <p className="mt-1.5 max-w-xs text-[12px] leading-relaxed text-emerald-100/55">
                    {step.text}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      </section>

      {/* SERVICES */}
      <section className="section-pad">
        <div className="container-page">
          <SectionHeader
            eyebrow="Mutaxassislar"
            title="Tajribali ustalar va agronomlar"
            description="Yer tekislashdan kasalliklarni aniqlashgacha — kerakli mutaxassisni toping va onlayn band qiling."
            action="Barcha xizmatlar"
            actionTo="/xizmatlar"
          />
          <div className="grid gap-4 md:grid-cols-3">
            {topServices.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        </div>
      </section>

      {/* FREE PLATFORM */}
      <section className="section-alt">
        <div className="container-page section-pad">
          <div className="rounded-[18px] border border-emerald-950/10 bg-[#fffdf8] p-6 sm:p-9">
            <div className="grid gap-8 lg:grid-cols-[0.95fr_1.05fr] lg:items-center">
              <div>
                <span className="eyebrow-chip mb-3">Bepul platforma</span>
                <h2 className="text-balance text-[clamp(1.6rem,2.8vw,2.3rem)] font-semibold leading-[1.06] tracking-[-0.04em] text-emerald-950">
                  Obunasiz platforma. Faqat 5% komissiya.
                </h2>
                <p className="mt-3 max-w-md text-[13px] leading-relaxed text-stone-600">
                  Oylik va yillik obunalar yo'q. E'lon joylash bepul, har bir savdodan 5% komissiya.
                </p>
                <div className="mt-6 flex flex-wrap gap-2.5">
                  <Link to="/register" className="btn btn-primary">
                    Bepul boshlash <ArrowRight size={15} />
                  </Link>
                  <Link to="/narxlar" className="btn btn-secondary">
                    Tariflarni ko'rish
                  </Link>
                </div>
              </div>

              <div className="grid gap-px overflow-hidden rounded-[14px] border border-emerald-950/10 bg-emerald-950/10 sm:grid-cols-2">
                {PLATFORM_FEATURES.map((item) => {
                  const Icon = item.icon
                  return (
                    <div key={item.title} className="bg-[#fffdf8] p-4">
                      <Icon size={16} strokeWidth={1.8} className="text-emerald-700" />
                      <h3 className="mt-2.5 text-[12.5px] font-semibold text-emerald-950">{item.title}</h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{item.text}</p>
                    </div>
                  )
                })}
              </div>
            </div>

            <div className="mt-6 flex items-start gap-2 border-t border-emerald-950/10 pt-4 text-[11px] leading-relaxed text-stone-500">
              <Package size={14} className="mt-0.5 shrink-0 text-emerald-700" />
              Faqat ixtiyoriy xizmat — top mahsulot: 30 kun bozor boshida ko'rsatish.
            </div>
          </div>
        </div>
      </section>

      {/* VIDEOS */}
      <section className="section-pad">
        <div className="container-page">
          <SectionHeader
            eyebrow="Bilim markazi"
            title="Agro bilim videolari"
            description="Yangi texnologiyalar, kasalliklar, o'g'itlash va sug'orish bo'yicha amaliy darslar."
            action="Barcha videolar"
            actionTo="/videolar"
          />
          <div className="grid gap-4 md:grid-cols-3">
            {latestVideos.map((video) => (
              <VideoCard key={video.id} video={video} onPlay={() => navigate('/videolar')} />
            ))}
          </div>
        </div>
      </section>

      {/* STATS + TESTIMONIALS */}
      <section className="section-alt">
        <div className="container-page section-pad">
          <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-8">
            <div className="card-dark p-6 sm:p-8">
              <span className="eyebrow-chip eyebrow-chip-dark">Ishonch</span>
              <h2 className="mt-3 text-balance text-[clamp(1.5rem,2.5vw,2.1rem)] font-semibold leading-[1.08] tracking-[-0.04em] text-white">
                Har bir raqam — real foydalanuvchi va real bitim
              </h2>
              <p className="mt-3 max-w-md text-[12.5px] leading-relaxed text-emerald-100/55">
                Platformadagi barcha statistika serverdagi haqiqiy ma'lumotlardan olinadi.
                Yangi foydalanuvchi qo'shilmaguncha raqamlar o'zgarmaydi.
              </p>
              <dl className="mt-7 grid grid-cols-2 gap-px bg-white/10">
                {trustStats.map(([value, label]) => (
                  <div key={label} className="bg-[#0c2a1a] p-4">
                    <dd className="text-[22px] font-semibold leading-none tracking-[-0.03em] text-lime-300">
                      {value}
                    </dd>
                    <dt className="mt-1.5 font-mono text-[8.5px] uppercase tracking-[0.12em] text-emerald-100/45">
                      {label}
                    </dt>
                  </div>
                ))}
              </dl>
            </div>

            <div>
              <div className="flex items-center justify-between border-b border-emerald-950/10 pb-3">
                <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-stone-500">
                  Foydalanuvchi fikrlari
                </p>
                <span className="text-[11px] text-stone-400">{reviews.length} ta</span>
              </div>

              {reviews.length === 0 ? (
                <div className="mt-4 rounded-[14px] border border-emerald-950/10 bg-[#fffdf8] p-6 text-center">
                  <p className="text-[13px] font-medium text-emerald-950">Hozircha fikrlar yo'q</p>
                  <p className="mx-auto mt-1 max-w-xs text-[11.5px] leading-relaxed text-stone-500">
                    Birinchi xaridni amalga oshirib, sotuvchi yoki xizmat haqida fikr qoldiring.
                  </p>
                  <Link to="/bozor" className="btn btn-primary btn-sm mt-4">
                    Bozorga o'tish
                  </Link>
                </div>
              ) : (
                <div className="divide-y divide-emerald-950/10">
                  {reviews.slice(0, 3).map((review) => (
                    <div key={review.id} className="flex gap-3.5 py-4">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[9px] bg-emerald-50 text-base">
                        {review.targetType === 'service' ? '🌿' : '🌾'}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-[12.5px] font-semibold text-emerald-950">
                            {review.userName || 'Foydalanuvchi'}
                          </p>
                          <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-stone-400">
                            {review.targetType === 'service' ? 'Xizmat' : 'Mahsulot'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">
                          “{review.comment}”
                        </p>
                        <div className="mt-1.5 flex gap-0.5 text-[11px]">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <span
                              key={star}
                              className={star <= review.stars ? 'text-amber-400' : 'text-stone-200'}
                            >
                              ★
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* MOBILE APP */}
      <section className="container-page pt-10 sm:pt-12">
        <Link
          to="/ilova"
          className="group flex flex-col gap-4 rounded-[18px] border border-emerald-950/10 bg-[#fffdf8] p-5 transition hover:border-emerald-950/20 sm:flex-row sm:items-center sm:p-6"
        >
          <img
            src="/logo.svg"
            alt=""
            className="h-12 w-12 shrink-0 rounded-[13px] transition-transform duration-300 group-hover:scale-[1.04]"
          />
          <div className="min-w-0 flex-1">
            <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-stone-400">Mobil ilova</p>
            <p className="mt-1 text-[16px] font-semibold tracking-[-0.02em] text-emerald-950">
              AgroServ — telefoningizda
            </p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-stone-500">
              APK yuklab oling yoki brauzerdan o'rnating. Bozor, xizmatlar va AI agronom har doim
              yoningizda.
            </p>
          </div>
          <span className="btn btn-primary btn-sm shrink-0">
            Ilovani olish <ArrowRight size={14} />
          </span>
        </Link>
      </section>

      {/* CTA */}
      <section className="container-page py-10 sm:py-14">
        <div className="overflow-hidden rounded-[20px] bg-emerald-950 p-7 text-white sm:p-10 lg:p-12">
          <div className="grid gap-8 lg:grid-cols-[1.25fr_0.75fr] lg:items-center">
            <div className="max-w-2xl">
              <span className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-lime-300">
                Bepul boshlang
              </span>
              <h2 className="mt-3 text-balance text-[clamp(1.8rem,3.4vw,2.7rem)] font-semibold leading-[1.04] tracking-[-0.045em] text-white">
                Bugun ro'yxatdan o'ting — birinchi savdongizni boshlang
              </h2>
              <p className="mt-2.5 text-[13px] leading-relaxed text-emerald-100/60">
                Fermer, sotuvchi, usta yoki agronom. Har bir rol uchun alohida imkoniyatlar.
              </p>
              <div className="mt-6 flex flex-wrap gap-2.5">
                <Link to={currentUser ? '/kabinet' : '/register'} className="btn btn-lime btn-lg">
                  {currentUser ? "Kabinetga o'tish" : "Ro'yxatdan o'tish"} <ArrowRight size={16} />
                </Link>
                <Link
                  to="/narxlar"
                  className="btn btn-lg border-white/20 bg-transparent text-white hover:bg-white/10"
                >
                  Tariflarni ko'rish
                </Link>
              </div>
            </div>

            <div className="border-t border-white/10 pt-6 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
              <p className="font-mono text-[9px] uppercase tracking-[0.14em] text-emerald-100/45">
                Savdo komissiyasi
              </p>
              <p className="mt-2 text-[64px] font-semibold leading-none tracking-[-0.055em] text-lime-300">
                5%
              </p>
              <p className="mt-2 text-[12px] leading-relaxed text-emerald-100/60">
                Obuna yo'q. Yashirin to'lovlar yo'q.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
