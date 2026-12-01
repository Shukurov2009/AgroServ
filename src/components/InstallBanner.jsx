import { useEffect, useState } from 'react'
import { Download, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { useInstallPrompt } from '../lib/installPrompt'

const DISMISS_KEY = 'agroserv-install-dismissed-at'
const DISMISS_DAYS = 7
const REVEAL_AFTER = 1400

function wasDismissed() {
  try {
    const at = Number(window.localStorage.getItem(DISMISS_KEY) || 0)
    return at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000
  } catch {
    return false
  }
}

export default function InstallBanner() {
  const { canInstall, installed, promptInstall } = useInstallPrompt()
  const [hidden, setHidden] = useState(wasDismissed)
  const [revealed, setRevealed] = useState(false)

  // Hero va birinchi ekranni bosmasligi uchun faqat foydalanuvchi pastga
  // aylantirgandan keyin ko'rsatiladi.
  useEffect(() => {
    function onScroll() {
      if (window.scrollY > REVEAL_AFTER) setRevealed(true)
    }
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  if (!canInstall || installed || hidden || !revealed) return null

  function dismiss() {
    try {
      window.localStorage.setItem(DISMISS_KEY, String(Date.now()))
    } catch {
      /* localStorage mavjud emas */
    }
    setHidden(true)
  }

  async function handleInstall() {
    const outcome = await promptInstall()
    if (outcome === 'accepted') {
      toast.success("AgroServ ilovasi o'rnatilmoqda!")
      setHidden(true)
    } else if (outcome === 'dismissed') {
      dismiss()
    }
  }

  return (
    <div className="fixed inset-x-3 bottom-[calc(5.4rem+env(safe-area-inset-bottom))] z-40 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[360px]">
      <div className="animate-fade-in flex items-center gap-3 rounded-[14px] border border-emerald-950/12 bg-[#fffdf8] p-2.5 shadow-[0_18px_44px_-24px_rgba(11,31,21,0.45)]">
        <img src="/logo.svg" alt="" className="h-10 w-10 shrink-0 rounded-[10px]" />
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-semibold text-emerald-950">AgroServ ilovasi</p>
          <p className="mt-0.5 text-[10px] leading-snug text-stone-500">
            Telefoningizga o'rnating — bir bosishda oching
          </p>
        </div>
        <button type="button" onClick={handleInstall} className="btn btn-primary btn-sm shrink-0">
          <Download size={13} /> O'rnatish
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label="Banner'ni yopish"
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
        >
          <X size={13} />
        </button>
      </div>
    </div>
  )
}
