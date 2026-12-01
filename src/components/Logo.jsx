import { Link } from 'react-router-dom'

export default function Logo({ light = false, small = false }) {
  return (
    <Link to="/" className="group inline-flex items-center gap-2.5" aria-label="AgroServ bosh sahifa">
      <img
        src="/logo.svg"
        alt=""
        className={`${small ? 'h-8 w-8' : 'h-9 w-9'} rounded-[11px] transition-transform duration-300 group-hover:scale-[1.04]`}
      />
      <span
        className={`${small ? 'text-[17px]' : 'text-[19px]'} font-semibold tracking-[-0.035em] ${
          light ? 'text-white' : 'text-emerald-950'
        }`}
      >
        Agro<span className={light ? 'text-lime-300' : 'text-emerald-600'}>Serv</span>
      </span>
    </Link>
  )
}
