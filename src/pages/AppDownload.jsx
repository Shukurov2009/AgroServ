import {
  ArrowRight,
  Bot,
  Check,
  Download,
  House,
  MonitorSmartphone,
  MoreVertical,
  RefreshCw,
  Share2,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Sparkles,
  Store,
  UserRound,
  WifiOff,
  Wrench,
  Zap,
} from 'lucide-react'
import toast from 'react-hot-toast'
import PageHero from '../components/PageHero'
import { APK_DOWNLOAD_URL, APP_VERSION } from '../lib/appInfo'
import { isIosDevice, useInstallPrompt } from '../lib/installPrompt'

const FEATURES = [
  {
    icon: Zap,
    title: 'Tez ishga tushish',
    text: "Bosh ekrandagi belgi orqali bir bosishda ochiladi.",
  },
  {
    icon: MonitorSmartphone,
    title: "To'liq ekran",
    text: "Brauzer panellari yashiriladi — faqat platforma qoladi.",
  },
  {
    icon: RefreshCw,
    title: 'Avtomatik yangilanish',
    text: "Saytdagi yangiliklar ilovada ham darhol ko'rinadi.",
  },
  {
    icon: WifiOff,
    title: "Barqaror ulanish",
    text: "Sekin internetda ham asosiy qismlar tezroq ochiladi.",
  },
]

const APK_STEPS = [
  "APK faylni yuklab oling va bildirishnomalar panelidan oching.",
  "Sozlamalarda «Noma'lum manbalar»dan o'rnatishga ruxsat bering.",
  "«O'rnatish»ni bosing — AgroServ bosh ekranda paydo bo'ladi.",
]

export default function AppDownload() {
  const { canInstall, installed, promptInstall } = useInstallPrompt()
  const ios = isIosDevice()

  async function handlePwaInstall() {
    const outcome = await promptInstall()
    if (outcome === 'accepted') {
      toast.success("O'rnatish oynasi ochildi")
    } else if (outcome === 'unavailable') {
      toast("Brauzer menyusidan «Ilovani o'rnatish»ni tanlang", { icon: '📲' })
    }
  }

  return (
    <div>
      <PageHero
        eyebrow="Mobil ilova"
        title={
          <>
            AgroServ endi <span className="marker-lime">cho'ntagingizda</span>
          </>
        }
        description="Bozor, xizmatlar, buyurtmalar va AI agronom — telefoningizning bosh ekranida. Android uchun APK yuklab oling yoki brauzerdan bir bosishda o'rnating."
        breadcrumbs={[{ label: 'Mobil ilova' }]}
        actions={
          <>
            <a href={APK_DOWNLOAD_URL} download="agroserv.apk" className="btn btn-primary btn-lg">
              <Download size={17} /> APK yuklab olish
            </a>
            <a href="#ornatish" className="btn btn-secondary btn-lg">
              O'rnatish yo'riqnomasi
            </a>
          </>
        }
      >
        <PhonePreview />
      </PageHero>

      <section id="ornatish" className="container-page pb-16 pt-10 sm:pb-20 sm:pt-12">
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="card-dark flex flex-col p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-lime-300/20 bg-lime-300/10 text-lime-300">
                <Smartphone size={22} />
              </span>
              <span className="rounded-full border border-lime-300/20 bg-lime-300/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.14em] text-lime-300">
                Android APK
              </span>
            </div>

            <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-white sm:text-[1.7rem]">
              Yuklab oling va o'rnating
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-emerald-100/65">
              Play Store shart emas. APK faylni telefonga yuklab, to'g'ridan-to'g'ri o'rnating —
              platforma alohida ilova kabi ochiladi.
            </p>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {[`Versiya ${APP_VERSION}`, '≈ 6 MB', 'Android 7.0+', 'Bepul'].map((item) => (
                <span
                  key={item}
                  className="rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[10px] font-bold text-emerald-100/70"
                >
                  {item}
                </span>
              ))}
            </div>

            <a
              href={APK_DOWNLOAD_URL}
              download="agroserv.apk"
              className="btn btn-primary btn-lg mt-5 w-full"
            >
              <Download size={17} /> APK yuklab olish
            </a>
            <p className="mt-2 text-center text-[10px] text-emerald-100/45">
              Xavfsiz manba: GitHub Releases · agroserv.apk
            </p>

            <ol className="mt-5 space-y-2.5 border-t border-white/10 pt-4">
              {APK_STEPS.map((step, index) => (
                <li key={step} className="flex gap-2.5">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-lime-300/15 text-[9px] font-black text-lime-300">
                    {index + 1}
                  </span>
                  <span className="text-[11px] leading-relaxed text-emerald-100/65">{step}</span>
                </li>
              ))}
            </ol>
          </div>

          <div className="card flex flex-col p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lime-100 text-emerald-800">
                <MonitorSmartphone size={22} />
              </span>
              <span className="rounded-full border border-emerald-950/10 bg-emerald-50 px-2.5 py-1 text-[9px] font-black uppercase tracking-[0.14em] text-emerald-700">
                iPhone & Android
              </span>
            </div>

            <h2 className="mt-4 text-2xl font-extrabold tracking-tight text-emerald-950 sm:text-[1.7rem]">
              Brauzerdan o'rnatish
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-500">
              APK shart emas: brauzer ilovani bosh ekranga qo'shadi. iOS va Android'da bir xil
              ishlaydi, yangilanishlar avtomatik keladi.
            </p>

            {installed ? (
              <div className="mt-5 flex items-center gap-2.5 rounded-2xl border border-emerald-200 bg-emerald-50 p-3.5 text-emerald-800">
                <Check size={18} />
                <div>
                  <p className="text-xs font-black">Ilova allaqachon o'rnatilgan</p>
                  <p className="text-[10px] text-emerald-700/70">Uni bosh ekrandan ochishingiz mumkin.</p>
                </div>
              </div>
            ) : canInstall ? (
              <button type="button" onClick={handlePwaInstall} className="btn btn-primary mt-5">
                <Smartphone size={16} /> Ilovani o'rnatish
              </button>
            ) : (
              <div className="mt-5 space-y-2">
                <Instruction
                  icon={MoreVertical}
                  title="Android · Chrome"
                  text="Yuqori o'ng menyu → «Ilovani o'rnatish» yoki «Bosh ekranga qo'shish»."
                />
                <Instruction
                  icon={Share2}
                  title="iPhone · Safari"
                  text="«Ulashish» tugmasi → «Add to Home Screen» (Bosh ekranga qo'shish)."
                />
                {ios && (
                  <p className="rounded-xl bg-lime-50 px-3 py-2 text-[10px] font-semibold text-lime-900">
                    iPhone'da faqat Safari brauzeri orqali o'rnatish mumkin.
                  </p>
                )}
              </div>
            )}

            <div className="mt-auto flex items-start gap-2 border-t border-stone-100 pt-4 text-[10px] leading-relaxed text-stone-400">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-600" />
              Rasmiy manzil: agroserv-lake.vercel.app. Ilovani faqat shu sahifa yoki GitHub
              Releases'dan o'rnating.
            </div>
          </div>
        </div>

        <div className="mt-10">
          <div className="flex items-center gap-2 text-[10px] font-black uppercase tracking-[0.18em] text-emerald-600">
            <Sparkles size={13} /> Ilova nima beradi
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <div key={feature.title} className="card p-4">
                  <span className="icon-tile h-10 w-10">
                    <Icon size={18} />
                  </span>
                  <h3 className="mt-3 text-sm font-black text-emerald-950">{feature.title}</h3>
                  <p className="mt-1 text-[11px] leading-relaxed text-stone-500">{feature.text}</p>
                </div>
              )
            })}
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 rounded-[1.6rem] border border-emerald-950/10 bg-white/60 p-4 sm:flex-row sm:items-center sm:p-5">
          <div className="flex items-center gap-3">
            <img src="/logo.svg" alt="" className="h-11 w-11 rounded-[14px] shadow-sm" />
            <div>
              <p className="text-sm font-black text-emerald-950">Kompyuterdan foydalanyapsizmi?</p>
              <p className="text-[11px] text-stone-500">
                Barcha imkoniyatlar brauzerda ham to'liq ishlaydi — hech narsa yuklash shart emas.
              </p>
            </div>
          </div>
          <a href="/" className="btn btn-secondary btn-sm shrink-0">
            Bosh sahifaga <ArrowRight size={14} />
          </a>
        </div>
      </section>
    </div>
  )
}

function Instruction({ icon: Icon, title, text }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-stone-100 bg-stone-50/60 p-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white text-emerald-700 shadow-sm">
        <Icon size={13} />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-black text-emerald-950">{title}</p>
        <p className="mt-0.5 text-[10px] leading-relaxed text-stone-500">{text}</p>
      </div>
    </div>
  )
}

function PhonePreview() {
  return (
    <div className="relative mx-auto w-[212px] sm:w-[236px]">
      <div className="absolute -inset-8 rounded-full bg-lime-400/15 blur-3xl" />
      <div className="relative rounded-[2.5rem] border border-white/20 bg-emerald-900/80 p-2 shadow-[0_44px_90px_-42px_rgba(0,0,0,0.85)]">
        <div className="overflow-hidden rounded-[2rem] bg-cream">
          <div className="flex items-center gap-2 border-b border-emerald-950/5 px-3 py-2.5">
            <img src="/logo.svg" alt="" className="h-6 w-6 rounded-lg" />
            <p className="text-[11px] font-black tracking-tight text-emerald-950">
              Agro<span className="text-lime-500">Serv</span>
            </p>
            <span className="ml-auto flex h-6 w-6 items-center justify-center rounded-full border border-emerald-950/10 bg-white text-emerald-900">
              <ShoppingCart size={10} />
            </span>
          </div>

          <div className="px-2.5 py-3">
            <div className="rounded-[1.1rem] bg-lime-300 p-3">
              <p className="text-[8px] font-black uppercase tracking-[0.14em] text-emerald-950/60">
                Bozor
              </p>
              <p className="mt-1 text-[13px] font-extrabold leading-[1.1] tracking-tight text-emerald-950">
                Fermer uchun hamma narsa bir joyda
              </p>
              <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-950 px-2.5 py-1 text-[7px] font-black text-lime-300">
                Bozorni ko'rish <ArrowRight size={7} />
              </span>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {[
                ['🚜', 'Texnika'],
                ['🍎', 'Meva'],
                ['🧪', "O'g'it"],
                ['🔧', 'Xizmat'],
              ].map(([icon, label]) => (
                <div
                  key={label}
                  className="flex items-center gap-1.5 rounded-xl border border-emerald-950/5 bg-white p-1.5"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-lg bg-emerald-50 text-[10px]">
                    {icon}
                  </span>
                  <span className="text-[7.5px] font-black text-emerald-950">{label}</span>
                </div>
              ))}
            </div>

            <div className="mt-2 flex items-center gap-1.5 rounded-xl border border-emerald-950/5 bg-white p-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-emerald-100 text-emerald-800">
                <Bot size={11} />
              </span>
              <div>
                <p className="text-[8px] font-black text-emerald-950">AI agronom</p>
                <p className="text-[7px] text-stone-500">Agro savolingizga javob</p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-around border-t border-emerald-950/5 px-1.5 pb-2.5 pt-2">
            {[
              { icon: House, active: true },
              { icon: Store },
              { icon: ShoppingCart },
              { icon: Wrench },
              { icon: UserRound },
            ].map(({ icon: Icon, active }, index) => (
              <span
                key={index}
                className={`flex h-6 w-8 items-center justify-center rounded-full ${
                  active ? 'bg-lime-300 text-emerald-950' : 'text-stone-400'
                }`}
              >
                <Icon size={10} strokeWidth={active ? 2.5 : 2} />
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
