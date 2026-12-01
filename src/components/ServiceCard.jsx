import { Link } from 'react-router-dom'
import { ArrowUpRight, BadgeCheck, MapPin, Star } from 'lucide-react'
import { formatNumber, initials } from '../lib/format'

export default function ServiceCard({ service }) {
  const isWorker = service.type === 'worker'
  return (
    <article className="card hover-lift group overflow-hidden">
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[10px] bg-emerald-950 text-[12px] font-semibold tracking-wide text-lime-300">
              {initials(service.name)}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-1">
                <h3 className="truncate text-[14px] font-semibold tracking-[-0.015em] text-emerald-950">
                  {service.name}
                </h3>
                {service.verified && <BadgeCheck size={14} className="shrink-0 text-emerald-600" />}
              </div>
              <p className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.1em] text-stone-400">
                {isWorker ? 'Texnika ustasi' : 'Agronom'} · {service.experience} yil
              </p>
            </div>
          </div>
          <span className="shrink-0 text-[10px] text-stone-400">{service.age} yosh</span>
        </div>

        <div className="mt-4 border-t border-emerald-950/[0.07] pt-3">
          <p className="text-[12.5px] font-medium text-emerald-950">
            {isWorker ? service.serviceType : service.specialization}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-stone-400">
            <MapPin size={10} /> {service.region}
            {isWorker && service.equipment && (
              <>
                <span className="mx-1 h-1 w-1 rounded-full bg-stone-300" />
                {service.equipment}
              </>
            )}
          </p>
          <p className="mt-2 line-clamp-2 min-h-[2.4rem] text-[11.5px] leading-relaxed text-stone-500">
            {service.description}
          </p>
        </div>

        <div className="mt-3 flex items-end justify-between gap-2 border-t border-emerald-950/[0.07] pt-3">
          <div>
            <div className="flex items-center gap-1 text-[10.5px] font-medium text-stone-500">
              <Star size={11} className="fill-amber-400 text-amber-400" />
              {(service.rating || 0).toFixed(1)}
              <span className="text-stone-400">({service.reviewsCount || 0})</span>
            </div>
            <p className="mt-1 text-[14px] font-semibold tracking-[-0.02em] text-emerald-950">
              {formatNumber(service.price)}
              <span className="text-[10px] font-normal text-stone-400"> so'm/{service.unit}</span>
            </p>
          </div>
          <Link
            to={`/xizmatlar/${service.id}`}
            className="inline-flex items-center gap-1 pb-0.5 text-[12px] font-medium text-emerald-800 transition hover:text-emerald-950"
          >
            Batafsil <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>
    </article>
  )
}
