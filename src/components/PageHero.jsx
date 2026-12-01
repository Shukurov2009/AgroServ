import { Link } from 'react-router-dom'
import { ChevronRight, Home } from 'lucide-react'

export default function PageHero({
  eyebrow,
  title,
  description,
  breadcrumbs = [],
  children,
  dark = true,
  actions,
}) {
  return (
    <section
      className={`relative overflow-hidden ${
        dark ? 'hero-mesh text-white' : 'border-b border-emerald-950/10 bg-cream'
      }`}
    >
      <div className="container-page relative py-11 sm:py-14 lg:py-[4.25rem]">
        <nav
          className={`mb-6 flex flex-wrap items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.1em] ${
            dark ? 'text-emerald-100/45' : 'text-stone-500'
          }`}
        >
          <Link
            to="/"
            className={`flex items-center gap-1.5 transition ${
              dark ? 'hover:text-lime-300' : 'hover:text-emerald-900'
            }`}
          >
            <Home size={11} /> Bosh sahifa
          </Link>
          {breadcrumbs.map((item) => (
            <span key={item.label} className="flex items-center gap-1.5">
              <ChevronRight size={11} className="opacity-40" />
              {item.to ? (
                <Link
                  to={item.to}
                  className={`transition ${dark ? 'hover:text-lime-300' : 'hover:text-emerald-900'}`}
                >
                  {item.label}
                </Link>
              ) : (
                <span className={dark ? 'text-white/70' : 'text-emerald-900'}>{item.label}</span>
              )}
            </span>
          ))}
        </nav>

        <div className="flex flex-col justify-between gap-10 lg:flex-row lg:items-end">
          <div className="max-w-3xl">
            {eyebrow && (
              <span className={`eyebrow-chip mb-4 ${dark ? 'eyebrow-chip-dark' : ''}`}>
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {eyebrow}
              </span>
            )}
            <h1
              className={`text-balance text-[clamp(2.1rem,4.6vw,3.75rem)] font-semibold leading-[1.02] tracking-[-0.045em] ${
                dark ? 'text-white' : 'text-emerald-950'
              }`}
            >
              {title}
            </h1>
            {description && (
              <p
                className={`mt-4 max-w-2xl text-[14px] leading-relaxed sm:text-[15px] ${
                  dark ? 'text-emerald-100/60' : 'text-stone-600'
                }`}
              >
                {description}
              </p>
            )}
            {actions && <div className="mt-7 flex flex-wrap items-center gap-2.5">{actions}</div>}
          </div>
          {children && <div className="shrink-0">{children}</div>}
        </div>
      </div>
    </section>
  )
}
