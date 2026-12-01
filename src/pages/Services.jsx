import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BadgeCheck, Leaf, Search, SlidersHorizontal, Sparkles, Wrench, X } from 'lucide-react'
import { useStore } from '../context/StoreContext'
import { REGIONS } from '../lib/constants'
import { formatNumber } from '../lib/format'
import PageHero from '../components/PageHero'
import ServiceCard from '../components/ServiceCard'
import EmptyState from '../components/EmptyState'

const TABS = [
  { id: 'worker', label: 'Texnika ustalari', icon: Wrench, description: 'Yer tekislash, shudgor, ekish, kultivatsiya va yig\'im xizmatlari' },
  { id: 'agronomist', label: 'Agronomlar', icon: Leaf, description: 'Kasalliklar, o\'g\'itlash, sug\'orish va hosildorlik bo\'yicha maslahat' },
]

const SORTS = {
  rating: 'Reyting bo\'yicha',
  priceAsc: 'Narx: arzon → qimmat',
  priceDesc: 'Narx: qimmat → arzon',
  experience: 'Tajriba bo\'yicha',
}

export default function Services() {
  const { services } = useStore()
  const [params, setParams] = useSearchParams()
  const type = params.get('tur') === 'agronomist' ? 'agronomist' : 'worker'
  const [query, setQuery] = useState('')
  const [region, setRegion] = useState('all')
  const [sort, setSort] = useState('rating')
  const [verifiedOnly, setVerifiedOnly] = useState(false)

  const filtered = useMemo(() => {
    let list = services.filter((service) => service.type === type && service.status === 'active')
    if (region !== 'all') list = list.filter((service) => service.region === region)
    if (verifiedOnly) list = list.filter((service) => service.verified)
    if (query.trim()) {
      const search = query.toLowerCase()
      list = list.filter((service) =>
        `${service.name} ${service.specialization} ${service.serviceType} ${service.equipment} ${service.region}`
          .toLowerCase()
          .includes(search),
      )
    }
    switch (sort) {
      case 'priceAsc':
        return [...list].sort((a, b) => a.price - b.price)
      case 'priceDesc':
        return [...list].sort((a, b) => b.price - a.price)
      case 'experience':
        return [...list].sort((a, b) => b.experience - a.experience)
      default:
        return [...list].sort((a, b) => b.rating - a.rating)
    }
  }, [services, type, region, verifiedOnly, query, sort])

  function setType(nextType) {
    const next = new URLSearchParams(params)
    if (nextType === 'worker') next.delete('tur')
    else next.set('tur', nextType)
    setParams(next)
  }

  function resetFilters() {
    setQuery('')
    setRegion('all')
    setSort('rating')
    setVerifiedOnly(false)
  }

  const workers = services.filter((service) => service.type === 'worker' && service.status === 'active')
  const agronomists = services.filter((service) => service.type === 'agronomist' && service.status === 'active')
  const avgRating =
    services.length > 0
      ? (services.reduce((sum, service) => sum + service.rating, 0) / services.length).toFixed(1)
      : '0.0'

  return (
    <div>
      <PageHero
        eyebrow="Xizmatlar"
        title="Tajribali ustalar va agronomlar"
        description="Yer tekislashdan kasalliklarni aniqlashgacha — kerakli mutaxassisni toping, narxni hisoblang va onlayn band qiling."
        breadcrumbs={[{ label: 'Xizmatlar' }]}
        actions={
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[10px] uppercase tracking-[0.12em] text-emerald-100/45">
            <span>{workers.length} ta texnika ustasi</span>
            <span className="h-1 w-1 rounded-full bg-emerald-100/25" />
            <span>{agronomists.length} ta agronom</span>
            <span className="h-1 w-1 rounded-full bg-emerald-100/25" />
            <span>O'rtacha {avgRating}</span>
          </div>
        }
      />

      <section className="container-page py-8">
        <div className="grid gap-3 sm:grid-cols-2">
          {TABS.map((item) => {
            const active = type === item.id
            const count = item.id === 'worker' ? workers.length : agronomists.length
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setType(item.id)}
                className={`flex items-start gap-3.5 rounded-[14px] border p-4 text-left transition ${
                  active
                    ? 'border-emerald-950 bg-emerald-950 text-white'
                    : 'border-emerald-950/10 bg-[#fffdf8] hover:border-emerald-950/25'
                }`}
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[9px] ${
                    active ? 'bg-white/[0.08] text-lime-300' : 'bg-cream text-emerald-800'
                  }`}
                >
                  <Icon size={18} strokeWidth={1.8} />
                </span>
                <div className="min-w-0">
                  <p
                    className={`flex items-center gap-2 text-[13.5px] font-semibold ${
                      active ? 'text-white' : 'text-emerald-950'
                    }`}
                  >
                    {item.label}
                    <span
                      className={`font-mono text-[9px] ${
                        active ? 'text-emerald-100/50' : 'text-stone-400'
                      }`}
                    >
                      {count}
                    </span>
                  </p>
                  <p
                    className={`mt-1 text-[11px] leading-relaxed ${
                      active ? 'text-emerald-100/55' : 'text-stone-500'
                    }`}
                  >
                    {item.description}
                  </p>
                </div>
              </button>
            )
          })}
        </div>

        <div className="mt-4 border-y border-emerald-950/10 py-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={type === 'worker' ? "Usta, xizmat turi yoki texnika qidiring..." : "Agronom, mutaxassislik yoki hudud qidiring..."}
                className="input pl-10 pr-9"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600"
                  aria-label="Tozalash"
                >
                  <X size={14} />
                </button>
              )}
            </div>
            <select value={region} onChange={(event) => setRegion(event.target.value)} className="input w-full sm:w-44">
              <option value="all">Barcha viloyatlar</option>
              {REGIONS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <select value={sort} onChange={(event) => setSort(event.target.value)} className="input w-full sm:w-48">
              {Object.entries(SORTS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-emerald-950/10 pt-3.5">
            <span className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.12em] text-stone-400">
              <SlidersHorizontal size={12} /> Filtr
            </span>
            <label className="flex items-center gap-1.5 text-[11px] font-medium text-stone-600">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(event) => setVerifiedOnly(event.target.checked)}
                className="h-3.5 w-3.5 rounded border-stone-300 text-emerald-800 focus:ring-emerald-600"
              />
              <BadgeCheck size={13} className="text-emerald-700" /> Faqat tekshirilganlar
            </label>
            {(query || region !== 'all' || sort !== 'rating' || verifiedOnly) && (
              <button type="button" onClick={resetFilters} className="text-[11px] font-medium text-stone-500 underline-offset-4 hover:text-emerald-950 hover:underline">
                Filtrni tozalash
              </button>
            )}
            <span className="ml-auto font-mono text-[10px] text-stone-400">
              {formatNumber(filtered.length)} ta natija
            </span>
          </div>
        </div>

        {filtered.length > 0 ? (
          <div className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filtered.map((service) => (
              <ServiceCard key={service.id} service={service} />
            ))}
          </div>
        ) : (
          <div className="mt-5">
            <EmptyState
              icon="🔍"
              title="Mutaxassis topilmadi"
              description="Qidiruv yoki filtrlarni o'zgartirib qayta urinib ko'ring."
              action="Filtrlarni tozalash"
              actionTo="/xizmatlar"
            />
          </div>
        )}

        <div className="mt-8 grid gap-px overflow-hidden rounded-[14px] border border-emerald-950/10 bg-emerald-950/10 sm:grid-cols-3">
          {[
            { icon: Sparkles, title: 'Onlayn band qilish', text: "Xizmatni tanlang, gektar yoki tashrif sonini kiriting va to'lang." },
            { icon: BadgeCheck, title: 'Tekshirilgan mutaxassislar', text: "Tajriba, reyting va mijoz sharhlari asosida tanlang." },
            { icon: Wrench, title: 'Har xil xizmatlar', text: "Shudgor, tekislash, ekish, sug'orish va agronom maslahati." },
          ].map((item) => {
            const Icon = item.icon
            return (
              <div key={item.title} className="bg-[#fffdf8] p-5">
                <Icon size={18} strokeWidth={1.8} className="text-emerald-700" />
                <p className="mt-3 text-[13px] font-semibold text-emerald-950">{item.title}</p>
                <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">{item.text}</p>
              </div>
            )
          })}
        </div>

        <div className="mt-6 flex flex-col items-center justify-between gap-3 rounded-[14px] bg-emerald-950 p-5 text-white sm:flex-row">
          <div>
            <p className="text-[13.5px] font-semibold">Siz ham mutaxassismissiz?</p>
            <p className="mt-1 text-[11.5px] text-emerald-100/55">
              Usta yoki agronom sifatida ro'yxatdan o'ting va mijozlarga xizmatingizni taklif qiling.
            </p>
          </div>
          <Link to="/register" className="btn btn-lime btn-sm shrink-0">
            Xizmat ko'rsatuvchi bo'lish
          </Link>
        </div>
      </section>
    </div>
  )
}
