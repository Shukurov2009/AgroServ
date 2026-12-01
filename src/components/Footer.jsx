import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Mail, MapPin, Phone, Send, ShieldCheck, Smartphone } from 'lucide-react'
import toast from 'react-hot-toast'
import { useStore } from '../context/StoreContext'
import Logo from './Logo'

const PLATFORM_LINKS = [
  { to: '/bozor', label: 'Bozor' },
  { to: '/xizmatlar', label: 'Xizmatlar' },
  { to: '/ishlar', label: "Ish o'rinlari" },
  { to: '/videolar', label: 'Videolar' },
  { to: '/ai-maslahatchi', label: 'AI maslahatchi' },
  { to: '/ilova', label: 'Mobil ilova' },
]

const COMPANY_LINKS = [
  { to: '/haqida', label: 'Biz haqimizda' },
  { to: '/haqida#aloqa', label: 'Aloqa' },
  { to: '/login', label: 'Kirish' },
  { to: '/register', label: "Ro'yxatdan o'tish" },
]

const YEAR = new Date().getFullYear()

export default function Footer() {
  const { subscribeNewsletter } = useStore()
  const [email, setEmail] = useState('')

  async function handleSubscribe(event) {
    event.preventDefault()
    const result = await subscribeNewsletter(email)
    if (result.ok) {
      toast.success("Yangiliklarga muvaffaqiyatli obuna bo'ldingiz!")
      setEmail('')
    } else {
      toast.error(result.error)
    }
  }

  return (
    <footer className="mt-16 border-t border-emerald-950/10 bg-cream-deep/55">
      <div className="container-page py-12 sm:py-14">
        <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-4">
            <Logo />
            <p className="mt-4 max-w-xs text-[13px] leading-relaxed text-stone-600">
              O'zbekiston fermerlari uchun texnika, mahsulot, xizmat va bilimlarni bitta
              platformada birlashtirgan raqamli agro ekotizim.
            </p>

            <div className="mt-5 space-y-2.5 text-[12px] text-stone-600">
              <a href="tel:+998712000000" className="flex items-center gap-2.5 transition hover:text-emerald-950">
                <Phone size={13} className="text-stone-400" />
                +998 71 200 00 00
              </a>
              <a href="mailto:salom@agroserv.uz" className="flex items-center gap-2.5 transition hover:text-emerald-950">
                <Mail size={13} className="text-stone-400" />
                salom@agroserv.uz
              </a>
              <p className="flex items-center gap-2.5">
                <MapPin size={13} className="text-stone-400" />
                Toshkent, Amir Temur ko'chasi 108
              </p>
              <a
                href="https://t.me/agroserv_uz"
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2.5 transition hover:text-emerald-950"
              >
                <Send size={13} className="text-stone-400" />
                Telegram: @agroserv_uz
              </a>
            </div>

            <Link to="/ilova" className="btn btn-secondary btn-sm mt-5">
              <Smartphone size={14} /> Mobil ilova · APK
            </Link>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500">Platforma</h3>
            <ul className="mt-4 space-y-2.5">
              {PLATFORM_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-[12.5px] text-stone-600 transition hover:text-emerald-950"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-2">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500">Kompaniya</h3>
            <ul className="mt-4 space-y-2.5">
              {COMPANY_LINKS.map((link) => (
                <li key={link.to}>
                  <Link
                    to={link.to}
                    className="text-[12.5px] text-stone-600 transition hover:text-emerald-950"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          <div className="lg:col-span-4">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.14em] text-stone-500">
              Yangiliklar va agro maslahatlar
            </h3>
            <p className="mt-4 text-[12.5px] leading-relaxed text-stone-600">
              Har hafta bozor narxlari, agrotexnika va yangi imkoniyatlar haqida xabar yuboramiz.
            </p>
            <form
              onSubmit={handleSubscribe}
              className="mt-4 flex gap-1.5 rounded-xl border border-emerald-950/15 bg-[#fffdf8] p-1.5"
            >
              <input
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="Email manzilingiz"
                className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-[13px] text-emerald-950 outline-none placeholder:text-stone-400"
                required
              />
              <button
                type="submit"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-950 text-white transition hover:bg-emerald-800"
                aria-label="Obuna bo'lish"
              >
                <ArrowRight size={15} />
              </button>
            </form>
            <p className="mt-3 flex items-start gap-2 text-[11px] leading-relaxed text-stone-500">
              <ShieldCheck size={13} className="mt-0.5 shrink-0 text-emerald-700" />
              Ma'lumotlaringiz xavfsiz saqlanadi. Spam yubormaymiz.
            </p>
            <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[10px] font-medium text-stone-400">
              {['UzCard', 'Humo', 'Visa', 'Mastercard', 'Click', 'Payme'].map((item) => (
                <span key={item}>{item}</span>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-emerald-950/10 pt-5 text-[11px] text-stone-500 sm:flex-row sm:items-center">
          <p>© {YEAR} AgroServ. Barcha huquqlar himoyalangan.</p>
          <div className="flex flex-wrap items-center gap-4">
            <Link to="/maxfiylik" className="transition hover:text-emerald-950">
              Maxfiylik siyosati
            </Link>
            <Link to="/shartlar" className="transition hover:text-emerald-950">
              Foydalanish shartlari
            </Link>
            <span className="flex items-center gap-1.5 text-emerald-700">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> Server onlayn
            </span>
          </div>
        </div>
      </div>
    </footer>
  )
}
