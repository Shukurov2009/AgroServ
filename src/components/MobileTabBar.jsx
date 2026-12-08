import { Link, useLocation } from 'react-router-dom'
import { House, LogIn, ShieldCheck, ShoppingCart, Store, UserRound, Wrench } from 'lucide-react'
import { useStore } from '../context/StoreContext'

export default function MobileTabBar() {
  const { currentUser, cartCount } = useStore()
  const { pathname } = useLocation()

  const isAdmin = currentUser?.role === 'admin'
  const tabs = [
    { to: '/', icon: House, label: 'Bosh' },
    { to: '/bozor', icon: Store, label: 'Bozor' },
    ...(isAdmin ? [] : [{ to: '/savat', icon: ShoppingCart, label: 'Savat', badge: cartCount }]),
    { to: '/xizmatlar', icon: Wrench, label: 'Xizmatlar' },
    currentUser
      ? isAdmin
        ? { to: '/admin', icon: ShieldCheck, label: 'Admin' }
        : { to: '/kabinet', icon: UserRound, label: 'Kabinet' }
      : { to: '/login', icon: LogIn, label: 'Kirish' },
  ]

  return (
    <nav
      aria-label="Tezkor navigatsiya"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-emerald-950/10 bg-cream/92 pb-[max(0.4rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur-xl backdrop-saturate-150 lg:hidden"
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
              className="flex min-w-0 flex-1 flex-col items-center gap-1 px-0.5 py-1"
            >
              <span className="relative flex h-7 items-center justify-center">
                <Icon
                  size={20}
                  strokeWidth={active ? 2.1 : 1.75}
                  className={active ? 'text-emerald-950' : 'text-stone-400'}
                />
                {tab.badge > 0 && (
                  <span className="absolute -right-2.5 -top-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full bg-emerald-800 px-1 text-[8px] font-semibold text-white ring-2 ring-cream">
                    {tab.badge}
                  </span>
                )}
              </span>
              <span
                className={`max-w-full truncate text-[9.5px] leading-none tracking-[0.01em] ${
                  active ? 'font-semibold text-emerald-950' : 'font-medium text-stone-400'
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
