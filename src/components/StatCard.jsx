const TONES = {
  emerald: {
    icon: 'bg-emerald-950 text-lime-300',
    value: 'text-emerald-950',
  },
  sky: {
    icon: 'bg-emerald-50 text-emerald-700',
    value: 'text-emerald-950',
  },
  amber: {
    icon: 'bg-lime-100 text-lime-800',
    value: 'text-emerald-950',
  },
  violet: {
    icon: 'bg-stone-100 text-stone-600',
    value: 'text-emerald-950',
  },
  rose: {
    icon: 'bg-emerald-50 text-emerald-700',
    value: 'text-emerald-950',
  },
}

export default function StatCard({ icon, label, value, hint, tone = 'emerald' }) {
  const style = TONES[tone] || TONES.emerald
  return (
    <div className="card p-4 sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-stone-400">{label}</p>
          <p className={`mt-2 text-[25px] font-semibold leading-none tracking-[-0.035em] ${style.value}`}>
            {value}
          </p>
          {hint && <p className="mt-1.5 text-[10.5px] leading-snug text-stone-500">{hint}</p>}
        </div>
        <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] ${style.icon}`}>
          {icon}
        </span>
      </div>
    </div>
  )
}
