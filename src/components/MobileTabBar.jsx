import { Link, useLocation } from 'react-router-dom'
import { House, LogIn, ShoppingCart, Store, UserRound, Wrench } from 'lucide-react'
import { useStore } from '../context/StoreContext'

export default function MobileTabBar() {
  const { currentUser, cartCount } = useStore()
  const { pathname } = useLocation()

  const tabs = [
    { to: '/', icon: House, label: 'Bosh' },
    { to: '/bozor', icon: Store, label: 'Bozor' },
    { to: '/savat', icon: ShoppingCart, label: 'Savat', badge: cartCount },
    { to: '/xizmatlar', icon: Wrench, label: 'Xizmatlar' },
    currentUser
      ? { to: '/kabinet', icon: UserRound, label: 'Kabinet' }
      : { to: '/login', icon: LogIn, label: 'Kirish' },
  ]

  return (
    <nav
      aria-label="Tezkor navigatsiya"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-emerald-950/10 bg-cream/95 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-24px_60px_-34px_rgba(8,31,19,0.55)] backdrop-blur-2xl lg:hidden"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-1.5">
        {tabs.map((tab) => {
          const Icon = tab.icon
          const active =
            tab.to === '/'
              ? pathname === '/'
              : tab.to === '/login'
                ? ['/login', '/register', '/parolni-tiklash'].includes(pathname)
                : pathname.startsWith(tab.to)

          return (
            <Link
              key={tab.to}
              to={tab.to}
              aria-current={active ? 'page' : undefined}
              className="flex min-w-0 flex-1 flex-col items-center gap-1 rounded-2xl px-0.5 py-1"
            >
              <span
                className={`relative flex h-8 w-12 items-center justify-center rounded-full transition ${
                  active
                    ? 'bg-lime-300 text-emerald-950 shadow-[0_8px_18px_-10px_rgba(101,163,13,0.9)]'
                    : 'text-stone-500'
                }`}
              >
                <Icon size={19} strokeWidth={active ? 2.4 : 2} />
                {tab.badge > 0 && (
                  <span className="absolute -right-0.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-950 px-1 text-[8px] font-black text-lime-300 ring-2 ring-cream">
                    {tab.badge}
                  </span>
                )}
              </span>
              <span
                className={`max-w-full truncate text-[9.5px] font-bold leading-none ${
                  active ? 'text-emerald-950' : 'text-stone-500'
                }`}
              >
                {tab.label}
              </span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}
