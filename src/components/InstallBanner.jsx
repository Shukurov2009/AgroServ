import { useState } from 'react'
import { Download, X } from 'lucide-react'
import toast from 'react-hot-toast'
import { useInstallPrompt } from '../lib/installPrompt'

const DISMISS_KEY = 'agroserv-install-dismissed-at'
const DISMISS_DAYS = 7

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

  if (!canInstall || installed || hidden) return null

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
    <div className="fixed inset-x-3 bottom-[calc(5.4rem+env(safe-area-inset-bottom))] z-40 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:w-[370px]">
      <div className="animate-fade-in flex items-center gap-3 rounded-[1.4rem] border border-lime-500/30 bg-[#fffdf6]/95 p-3 shadow-[0_28px_70px_-30px_rgba(8,31,19,0.55)] backdrop-blur-2xl">
        <img src="/logo.svg" alt="" className="h-11 w-11 shrink-0 rounded-[14px] shadow-sm" />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-black text-emerald-950">AgroServ ilovasi</p>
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
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
        >
          <X size={14} />
        </button>
      </div>
    </div>
  )
}
