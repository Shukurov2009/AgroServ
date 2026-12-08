import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ChevronDown,
  LayoutDashboard,
  LogOut,
  Menu,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Store,
  User,
  Wrench,
  X,
} from 'lucide-react'
import { useStore } from '../context/StoreContext'
import { ROLES, canSellProducts, canOfferServices } from '../lib/constants'
import { formatNumber } from '../lib/format'
import Logo from './Logo'

const NAV_ITEMS = [
  { to: '/', label: 'Bosh sahifa' },
  { to: '/bozor', label: 'Bozor' },
  { to: '/xizmatlar', label: 'Xizmatlar' },
  { to: '/ishlar', label: "Ish o'rinlari" },
  { to: '/videolar', label: 'Videolar' },
  { to: '/ai-maslahatchi', label: 'AI maslahatchi' },
  { to: '/haqida', label: 'Haqida' },
  { to: '/ilova', label: 'Ilova' },
]

export default function Navbar() {
  const { currentUser, cartCount, signOut } = useStore()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [userMenu, setUserMenu] = useState(false)
  const location = useLocation()
  const navigate = useNavigate()
  const menuRef = useRef(null)

  useEffect(() => {
    setMobileOpen(false)
    setUserMenu(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    function handleClick(event) {
      if (menuRef.current && !menuRef.current.contains(event.target)) setUserMenu(false)
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  async function handleSignOut() {
    await signOut()
    setUserMenu(false)
    navigate('/')
  }

  const roleInfo = currentUser ? ROLES[currentUser.role] : null

  return (
    <header className="app-topbar sticky top-0 z-50">
      <div className="border-b border-emerald-950/10 bg-cream/80 backdrop-blur-xl backdrop-saturate-150">
        <div className="container-page flex h-[60px] items-center justify-between gap-4">
          <Logo small />

          <nav className="hidden items-center gap-0.5 xl:flex">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `relative rounded-md px-2.5 py-2 text-[13px] font-medium tracking-[-0.01em] transition-colors duration-200 after:absolute after:bottom-0.5 after:left-0 after:h-[2px] after:w-full after:origin-left after:rounded-full after:bg-emerald-700 after:transition-transform after:duration-300 after:ease-out ${
                    isActive
                      ? 'text-emerald-950 after:scale-x-100'
                      : 'text-stone-500 after:scale-x-0 hover:text-emerald-950 hover:after:scale-x-100'
                  }`
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-0.5 sm:gap-1.5">
            {currentUser?.role !== 'admin' && (
              <Link
                to="/savat"
                className="relative flex h-9 w-9 items-center justify-center rounded-lg text-emerald-950 transition hover:bg-emerald-950/[0.06]"
                aria-label="Savat"
              >
                <ShoppingCart size={18} strokeWidth={1.9} />
                {cartCount > 0 && (
                  <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-800 px-1 text-[9px] font-semibold text-white ring-2 ring-cream">
                    {cartCount}
                  </span>
                )}
              </Link>
            )}

            {currentUser ? (
              <div className="relative" ref={menuRef}>
                <button
                  type="button"
                  onClick={() => setUserMenu((value) => !value)}
                  className="flex items-center gap-2 rounded-lg py-1 pl-1 pr-1.5 text-left transition hover:bg-emerald-950/[0.05] sm:pr-2.5"
                >
                  <span className="flex h-8 w-8 items-center justify-center rounded-[9px] bg-emerald-100 text-base">
                    {currentUser.avatar || roleInfo?.icon || '🌱'}
                  </span>
                  <span className="hidden sm:block">
                    <span className="block max-w-28 truncate text-[12px] font-semibold text-emerald-950">
                      {currentUser.name}
                    </span>
                    <span className="block text-[10px] text-stone-500">{roleInfo?.label}</span>
                  </span>
                  <ChevronDown
                    size={13}
                    className={`text-stone-400 transition ${userMenu ? 'rotate-180' : ''}`}
                  />
                </button>

                {userMenu && (
                  <div className="absolute right-0 mt-2 w-72 animate-fade-in overflow-hidden rounded-[14px] border border-emerald-950/10 bg-[#fffdf8] shadow-[0_24px_60px_-30px_rgba(11,31,21,0.35)]">
                    <div className="border-b border-emerald-950/[0.07] p-4">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-emerald-50 text-lg">
                          {currentUser.avatar || '🌱'}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-semibold text-emerald-950">{currentUser.name}</p>
                          <p className="truncate text-[11px] text-stone-500">{currentUser.email}</p>
                        </div>
                      </div>
                      <div className="mt-3 flex items-center justify-between rounded-lg bg-cream-deep/60 px-3 py-2 text-[11px]">
                        <span className="text-stone-500">Hamyon</span>
                        <span className="font-semibold text-emerald-800">
                          {formatNumber(currentUser.wallet)} so'm
                        </span>
                      </div>
                    </div>
                    <div className="p-1.5">
                      {currentUser.role !== 'admin' && (
                        <>
                          <MenuLink to="/kabinet" icon={<LayoutDashboard size={15} />} onClick={() => setUserMenu(false)}>
                            Kabinet
                          </MenuLink>
                          <MenuLink to="/buyurtmalar" icon={<ShoppingCart size={15} />} onClick={() => setUserMenu(false)}>
                            {currentUser.role === 'delivery' ? 'Yetkazib berish' : 'Buyurtmalar'}
                          </MenuLink>
                        </>
                      )}
                      <MenuLink to="/profil" icon={<User size={15} />} onClick={() => setUserMenu(false)}>
                        Profil va hamyon
                      </MenuLink>
                      {canSellProducts(currentUser.role) && (
                        <MenuLink to="/dokon" icon={<Store size={15} />} onClick={() => setUserMenu(false)}>
                          Mening do'konim
                        </MenuLink>
                      )}
                      {canOfferServices(currentUser.role) && (
                        <MenuLink to="/xizmatlarim" icon={<Wrench size={15} />} onClick={() => setUserMenu(false)}>
                          Mening xizmatlarim
                        </MenuLink>
                      )}
                      {currentUser.role === 'admin' && (
                        <MenuLink to="/admin" icon={<ShieldCheck size={15} />} onClick={() => setUserMenu(false)}>
                          Admin panel
                        </MenuLink>
                      )}
                      <div className="my-1 h-px bg-emerald-950/[0.07]" />
                      <button
                        type="button"
                        onClick={handleSignOut}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-[12px] font-medium text-rose-600 transition hover:bg-rose-50"
                      >
                        <LogOut size={15} /> Chiqish
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="flex items-center gap-1">
                <Link
                  to="/login"
                  className="hidden rounded-lg px-3 py-2 text-[13px] font-medium text-emerald-950 transition hover:bg-emerald-950/[0.06] sm:block"
                >
                  Kirish
                </Link>
                <Link to="/register" className="btn btn-primary btn-sm">
                  <span className="hidden sm:inline">Ro'yxatdan o'tish</span>
                  <span className="sm:hidden">Ro'yxat</span>
                </Link>
              </div>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((value) => !value)}
              className="ml-0.5 flex h-9 w-9 items-center justify-center rounded-lg text-emerald-950 transition hover:bg-emerald-950/[0.06] xl:hidden"
              aria-label="Menyu"
              aria-expanded={mobileOpen}
            >
              {mobileOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="animate-fade-in max-h-[calc(100vh-3.75rem)] overflow-y-auto border-b border-emerald-950/10 bg-cream xl:hidden">
          <div className="container-page py-3">
            <nav className="grid grid-cols-2 gap-x-5">
              {NAV_ITEMS.map((item, index) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  className={({ isActive }) =>
                    `flex items-baseline gap-2 border-b border-emerald-950/[0.07] py-3 text-[15px] font-medium ${
                      isActive ? 'text-emerald-950' : 'text-stone-600'
                    }`
                  }
                >
                  <span className="font-mono text-[9px] text-stone-400">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <Link
              to="/ilova"
              className="mt-4 flex items-center gap-3 rounded-xl bg-emerald-950 p-3.5 text-white"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10 text-lime-300">
                <Smartphone size={18} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[13px] font-semibold">AgroServ ilovasi</span>
                <span className="block text-[11px] text-emerald-100/60">APK yuklab oling yoki o'rnating</span>
              </span>
              <ArrowRight size={15} className="shrink-0 text-lime-300" />
            </Link>

            {!currentUser && (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link to="/login" className="btn btn-secondary">
                  Kirish
                </Link>
                <Link to="/register" className="btn btn-primary">
                  Ro'yxatdan o'tish
                </Link>
              </div>
            )}
            {currentUser && (
              <div className="mt-3 flex items-center justify-between rounded-lg bg-emerald-950/[0.04] px-3 py-2.5">
                <span className="text-[13px] font-medium text-emerald-950">
                  {currentUser.avatar} {currentUser.name}
                </span>
                <Link
                  to={currentUser.role === 'admin' ? '/admin' : '/kabinet'}
                  className="text-[12px] font-medium text-emerald-700"
                >
                  {currentUser.role === 'admin' ? 'Admin panel →' : 'Kabinet →'}
                </Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  )
}

function MenuLink({ to, icon, children, onClick }) {
  return (
    <Link
      to={to}
      onClick={onClick}
      className="flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-[12px] font-medium text-stone-600 transition hover:bg-emerald-950/[0.05] hover:text-emerald-950"
    >
      {icon}
      {children}
    </Link>
  )
}
