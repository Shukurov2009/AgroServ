import { Phone } from 'lucide-react'

const UZ_PREFIX = '+998'

export function toUzPhone(value = '') {
  let digits = String(value || '').replace(/\D/g, '')
  if (digits.length > 9 && digits.startsWith('998')) digits = digits.slice(3)
  else if (digits.length === 10 && digits.startsWith('8')) digits = digits.slice(1)
  return digits.length ? `${UZ_PREFIX}${digits.slice(0, 9)}` : ''
}

export function uzPhoneNational(value = '') {
  const digits = String(value || '').replace(/\D/g, '')
  if (digits.length > 9 && digits.startsWith('998')) return digits.slice(3, 12)
  if (digits.length === 10 && digits.startsWith('8')) return digits.slice(1)
  return digits.slice(0, 9)
}

export function formatUzPhone(value = '') {
  const digits = uzPhoneNational(value)
  return [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ]
    .filter(Boolean)
    .join(' ')
}

export default function PhoneInput({ value, onChange, className = '', ...props }) {
  function handleChange(event) {
    const current = uzPhoneNational(value)
    let digits = event.target.value.replace(/\D/g, '')
    // Faqat to'liq +998... Raqam joylashtirilganda mamlakat kodini olib tashlaymiz.
    // Oddiy terishda 9 xonali milliy raqamga tegmaymiz.
    if (current.length < 9 && digits.length > 9 && digits.startsWith('998')) {
      digits = digits.slice(3)
    }
    digits = digits.slice(0, 9)
    onChange(digits ? `${UZ_PREFIX}${digits}` : '')
  }

  return (
    <div className="relative">
      <Phone
        size={15}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400"
      />
      <span className="pointer-events-none absolute left-10 top-1/2 -translate-y-1/2 text-[12px] font-semibold text-stone-500">
        +998
      </span>
      <input
        {...props}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        value={formatUzPhone(value)}
        onChange={handleChange}
        className={`input pl-[4.7rem] ${className}`}
        placeholder="90 123 45 67"
      />
    </div>
  )
}
