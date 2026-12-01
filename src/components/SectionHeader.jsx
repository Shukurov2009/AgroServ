import { Link } from 'react-router-dom'
import { ArrowUpRight } from 'lucide-react'

export default function SectionHeader({
  eyebrow,
  title,
  description,
  action,
  actionTo,
  center = false,
  light = false,
}) {
  return (
    <div
      className={`mb-8 flex flex-col gap-4 sm:mb-10 ${
        center ? 'items-center text-center' : 'sm:flex-row sm:items-end sm:justify-between'
      }`}
    >
      <div className="max-w-2xl">
        {eyebrow && (
          <span className={`eyebrow-chip mb-3 ${light ? 'eyebrow-chip-dark' : ''}`}>
            <span className={`h-1.5 w-1.5 rounded-full ${light ? 'bg-lime-300' : 'bg-emerald-600'}`} />
            {eyebrow}
          </span>
        )}
        <h2
          className={`text-balance text-[clamp(1.7rem,3vw,2.6rem)] font-semibold leading-[1.06] tracking-[-0.04em] ${
            light ? 'text-white' : 'text-emerald-950'
          }`}
        >
          {title}
        </h2>
        {description && (
          <p
            className={`mt-3 max-w-xl text-[13.5px] leading-relaxed sm:text-sm ${
              light ? 'text-emerald-100/60' : 'text-stone-600'
            }`}
          >
            {description}
          </p>
        )}
      </div>
      {action && actionTo && (
        <Link
          to={actionTo}
          className={`group inline-flex shrink-0 items-center gap-1.5 text-[13px] font-medium transition ${
            light ? 'text-lime-300 hover:text-lime-200' : 'text-emerald-800 hover:text-emerald-950'
          }`}
        >
          {action}
          <ArrowUpRight
            size={14}
            className="transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
          />
        </Link>
      )}
    </div>
  )
}
