import {
  Apple,
  Briefcase,
  FlaskConical,
  Leaf,
  Sprout,
  Tractor,
  Wheat,
  Wrench,
} from 'lucide-react'

const ICONS = {
  texnika: Tractor,
  meva: Apple,
  ogit: FlaskConical,
  xizmat: Wrench,
  agronom: Leaf,
  ish: Briefcase,
  urug: Sprout,
  don: Wheat,
}

export default function CategoryIcon({ id, size = 18, className = '', strokeWidth = 1.7 }) {
  const Icon = ICONS[id] || Sprout
  return <Icon size={size} strokeWidth={strokeWidth} className={className} aria-hidden="true" />
}
