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
  Store,
  UserRound,
  WifiOff,
  Wrench,
  Zap,
} from 'lucide-react'
import toast from 'react-hot-toast'
import PageHero from '../components/PageHero'
import CategoryIcon from '../components/CategoryIcon'
import { APK_DOWNLOAD_URL, APP_VERSION } from '../lib/appInfo'
import { isIosDevice, useInstallPrompt } from '../lib/installPrompt'

const FEATURES = [
  {
    icon: Zap,
    title: 'Tez ishga tushish',
    text: 'Bosh ekrandagi belgi orqali bir bosishda ochiladi.',
  },
  {
    icon: MonitorSmartphone,
    title: "To'liq ekran",
    text: 'Brauzer panellari yashiriladi — faqat platforma qoladi.',
  },
  {
    icon: RefreshCw,
    title: 'Avtomatik yangilanish',
    text: "Saytdagi yangiliklar ilovada ham darhol ko'rinadi.",
  },
  {
    icon: WifiOff,
    title: 'Barqaror ulanish',
    text: 'Sekin internetda ham asosiy qismlar tezroq ochiladi.',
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
            <a href={APK_DOWNLOAD_URL} download="agroserv.apk" className="btn btn-lime btn-lg">
              <Download size={17} /> APK yuklab olish
            </a>
            <a
              href="#ornatish"
              className="btn btn-lg border-white/20 bg-transparent text-white hover:bg-white/10"
            >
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
              <span className="flex h-11 w-11 items-center justify-center rounded-[10px] border border-white/10 bg-white/[0.06] text-lime-300">
                <Smartphone size={20} />
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-lime-300">
                Android APK
              </span>
            </div>

            <h2 className="mt-5 text-[24px] font-semibold tracking-[-0.03em] text-white">
              Yuklab oling va o'rnating
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-emerald-100/55">
              Play Store shart emas. APK faylni telefonga yuklab, to'g'ridan-to'g'ri o'rnating —
              platforma alohida ilova kabi ochiladi.
            </p>

            <p className="mt-4 font-mono text-[9.5px] uppercase tracking-[0.12em] text-emerald-100/45">
              v{APP_VERSION} · ≈ 4 MB · Android 7.0+ · Bepul
            </p>

            <a
              href={APK_DOWNLOAD_URL}
              download="agroserv.apk"
              className="btn btn-lime btn-lg mt-5 w-full"
            >
              <Download size={17} /> APK yuklab olish
            </a>
            <p className="mt-2 text-center text-[10px] text-emerald-100/40">
              Xavfsiz manba: GitHub Releases · agroserv.apk
            </p>

            <ol className="mt-5 space-y-3 border-t border-white/10 pt-5">
              {APK_STEPS.map((step, index) => (
                <li key={step} className="flex gap-3">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-white/[0.07] font-mono text-[9px] text-lime-300">
                    {index + 1}
                  </span>
                  <span className="text-[11.5px] leading-relaxed text-emerald-100/60">{step}</span>
                </li>
              ))}
            </ol>
            <p className="mt-3 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-2 text-[10px] leading-relaxed text-emerald-100/50">
              «Ilova o'rnatilmadi» chiqsa: avval eski AgroServ ilovasini o'chirib tashlang, so'ng
              yangi APK'ni qayta yuklab o'rnating. Bu imzo yangilangan versiyada kerak bo'ladi.
            </p>
          </div>

          <div className="card flex flex-col p-6 sm:p-8">
            <div className="flex items-center justify-between gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-[10px] bg-emerald-50 text-emerald-800">
                <MonitorSmartphone size={20} />
              </span>
              <span className="font-mono text-[9px] uppercase tracking-[0.14em] text-stone-400">
                iPhone & Android
              </span>
            </div>

            <h2 className="mt-5 text-[24px] font-semibold tracking-[-0.03em] text-emerald-950">
              Brauzerdan o'rnatish
            </h2>
            <p className="mt-2 text-[13px] leading-relaxed text-stone-500">
              APK shart emas: brauzer ilovani bosh ekranga qo'shadi. iOS va Android'da bir xil
              ishlaydi, yangilanishlar avtomatik keladi.
            </p>

            {installed ? (
              <div className="mt-5 flex items-center gap-2.5 rounded-xl border border-emerald-950/10 bg-emerald-50 p-3.5 text-emerald-800">
                <Check size={17} />
                <div>
                  <p className="text-[12px] font-semibold">Ilova allaqachon o'rnatilgan</p>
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
                  <p className="rounded-lg border border-emerald-950/10 bg-cream px-3 py-2 text-[10px] text-stone-600">
                    iPhone'da faqat Safari brauzeri orqali o'rnatish mumkin.
                  </p>
                )}
              </div>
            )}

            <div className="mt-auto flex items-start gap-2 border-t border-emerald-950/10 pt-4 text-[10px] leading-relaxed text-stone-500">
              <ShieldCheck size={14} className="mt-0.5 shrink-0 text-emerald-700" />
              Rasmiy manzil: agroserv-lake.vercel.app. Ilovani faqat shu sahifa yoki GitHub
              Releases'dan o'rnating.
            </div>
          </div>
        </div>

        <div className="mt-10">
          <span className="eyebrow-chip">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" /> Ilova nima beradi
          </span>
          <div className="mt-4 grid gap-px overflow-hidden rounded-[14px] border border-emerald-950/10 bg-emerald-950/10 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURES.map((feature) => {
              const Icon = feature.icon
              return (
                <div key={feature.title} className="bg-[#fffdf8] p-5">
                  <Icon size={18} strokeWidth={1.8} className="text-emerald-700" />
                  <h3 className="mt-3 text-[13px] font-semibold tracking-[-0.01em] text-emerald-950">
                    {feature.title}
                  </h3>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-stone-500">{feature.text}</p>
                </div>
              )
            })}
          </div>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-emerald-950/10 pt-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <img src="/logo.svg" alt="" className="h-10 w-10 rounded-[10px]" />
            <div>
              <p className="text-[13px] font-semibold text-emerald-950">Kompyuterdan foydalanyapsizmi?</p>
              <p className="mt-0.5 text-[11.5px] text-stone-500">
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
    <div className="flex items-start gap-2.5 rounded-lg border border-emerald-950/10 bg-cream/60 p-3">
      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-white text-emerald-700">
        <Icon size={13} />
      </span>
      <div className="min-w-0">
        <p className="text-[11.5px] font-semibold text-emerald-950">{title}</p>
        <p className="mt-0.5 text-[10.5px] leading-relaxed text-stone-500">{text}</p>
      </div>
    </div>
  )
}

function PhonePreview() {
  return (
    <div className="relative mx-auto hidden w-[212px] sm:w-[232px] lg:block">
      <div className="absolute -inset-5 rounded-[2.8rem] border border-white/[0.06]" />
      <div className="relative rounded-[2.4rem] border border-white/15 bg-emerald-900 p-2 shadow-[0_40px_80px_-40px_rgba(0,0,0,0.8)]">
        <div className="overflow-hidden rounded-[1.9rem] bg-cream">
          <div className="flex items-center gap-2 border-b border-emerald-950/[0.07] px-3 py-2.5">
            <img src="/logo.svg" alt="" className="h-6 w-6 rounded-[7px]" />
            <p className="text-[11px] font-semibold tracking-[-0.02em] text-emerald-950">
              Agro<span className="text-emerald-600">Serv</span>
            </p>
            <span className="ml-auto flex h-6 w-6 items-center justify-center rounded-md border border-emerald-950/10 bg-white text-emerald-900">
              <ShoppingCart size={10} />
            </span>
          </div>

          <div className="px-2.5 py-3">
            <div className="rounded-[10px] bg-emerald-950 p-3">
              <p className="font-mono text-[7px] uppercase tracking-[0.14em] text-lime-300">
                Bozor
              </p>
              <p className="mt-1 text-[12.5px] font-semibold leading-[1.12] tracking-[-0.02em] text-white">
                Fermer uchun hamma narsa bir joyda
              </p>
              <span className="mt-2 inline-flex items-center gap-1 text-[7.5px] font-medium text-lime-300">
                Bozorni ko'rish <ArrowRight size={7} />
              </span>
            </div>

            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {[
                ['texnika', 'Texnika'],
                ['meva', 'Meva'],
                ['agronom', 'Agronom'],
                ['xizmat', 'Xizmat'],
              ].map(([id, label]) => (
                <div
                  key={label}
                  className="flex items-center gap-1.5 rounded-lg border border-emerald-950/[0.08] bg-white p-1.5"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-cream text-emerald-800">
                    <CategoryIcon id={id} size={10} />
                  </span>
                  <span className="text-[7.5px] font-medium text-emerald-950">{label}</span>
                </div>
              ))}
            </div>

            <div className="mt-2 flex items-center gap-1.5 rounded-lg border border-emerald-950/[0.08] bg-white p-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-950 text-lime-300">
                <Bot size={11} />
              </span>
              <div>
                <p className="text-[8px] font-semibold text-emerald-950">AI agronom</p>
                <p className="text-[7px] text-stone-500">Agro savolingizga javob</p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-around border-t border-emerald-950/[0.07] px-1.5 pb-2.5 pt-2">
            {[
              { icon: House, active: true },
              { icon: Store },
              { icon: ShoppingCart },
              { icon: Wrench },
              { icon: UserRound },
            ].map(({ icon: Icon, active }, index) => (
              <span
                key={index}
                className={`flex h-6 w-8 items-center justify-center ${
                  active ? 'text-emerald-950' : 'text-stone-400'
                }`}
              >
                <Icon size={10} strokeWidth={active ? 2.2 : 1.8} />
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
