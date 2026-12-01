import { BadgeCheck, Bot, CheckCircle2, ShieldCheck } from 'lucide-react'
import Logo from './Logo'

const FEATURES = [
  { icon: BadgeCheck, text: 'Tekshirilgan sotuvchilar va mutaxassislar' },
  { icon: ShieldCheck, text: "Karta, hamyon va naqd to'lovlar" },
  { icon: Bot, text: 'AI agronom maslahati va tahlil' },
  { icon: CheckCircle2, text: "Buyurtma, yetkazish va baholash bitta joyda" },
]

export default function AuthVisual({
  title = 'Agro biznesingizni bir platformada boshqaring',
  subtitle = "Fermer, sotuvchi, texnika ustasi yoki agronom — AgroServ'da har bir rol uchun alohida imkoniyat bor.",
}) {
  return (
    <div className="relative hidden overflow-hidden rounded-[18px] bg-emerald-950 p-8 text-white shadow-soft lg:block">
      <div className="relative flex h-full min-h-[560px] flex-col">
        <Logo light />

        <div className="mt-auto pt-14">
          <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-lime-300">
            Nega AgroServ
          </span>
          <h2 className="mt-3 max-w-md text-balance text-[28px] font-semibold leading-[1.1] tracking-[-0.035em] text-white">
            {title}
          </h2>
          <p className="mt-3 max-w-md text-[13px] leading-relaxed text-emerald-100/55">{subtitle}</p>

          <ul className="mt-7 space-y-3 border-t border-white/10 pt-6">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <li key={feature.text} className="flex items-center gap-3 text-[12.5px] text-emerald-100/75">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white/[0.07] text-lime-300">
                    <Icon size={14} />
                  </span>
                  {feature.text}
                </li>
              )
            })}
          </ul>

          <div className="mt-8 border-t border-white/10 pt-6">
            <p className="text-[12.5px] leading-relaxed text-emerald-100/65">
              “AgroServ orqali agronom topdim va hosilni 20% oshirdim. Endi barcha xaridlarim
              shu yerda.”
            </p>
            <p className="mt-2 font-mono text-[9px] uppercase tracking-[0.12em] text-lime-300">
              Aziz Fermer · Samarqand
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
