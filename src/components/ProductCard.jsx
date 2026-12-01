import { Link } from 'react-router-dom'
import { Heart, MapPin, ShoppingCart, Star } from 'lucide-react'
import toast from 'react-hot-toast'
import { useStore } from '../context/StoreContext'
import { CATEGORIES } from '../lib/constants'
import { formatNumber } from '../lib/format'

export default function ProductCard({ product, compact = false }) {
  const { addToCart, toggleFavorite, favoriteIds } = useStore()
  const favorite = favoriteIds.includes(product.id)
  const category = CATEGORIES.find((item) => item.id === product.category)
  const soldOut = product.stock <= 0

  async function handleFavorite(event) {
    event.preventDefault()
    event.stopPropagation()
    const result = await toggleFavorite(product.id)
    if (result.ok) toast.success(result.added ? "Sevimlilarga qo'shildi" : 'Sevimlilardan olib tashlandi')
    else toast.error(result.error)
  }

  async function handleAdd(event) {
    event.preventDefault()
    event.stopPropagation()
    const result = await addToCart(product.id, 1)
    if (result.ok) toast.success("Savatga qo'shildi")
    else toast.error(result.error)
  }

  return (
    <article className="card hover-lift group flex flex-col overflow-hidden">
      <div className={`relative overflow-hidden bg-[#efede4] ${compact ? 'h-36' : 'h-40 sm:h-44'}`}>
        <Link to={`/mahsulot/${product.id}`} className="absolute inset-0 flex items-center justify-center">
          <span
            className={`${compact ? 'text-[46px]' : 'text-[54px]'} leading-none transition-transform duration-500 ease-out group-hover:scale-[1.06]`}
          >
            {product.emoji}
          </span>
          {product.imageUrl && (
            <img
              src={product.imageUrl}
              alt={product.title}
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
            />
          )}
        </Link>

        {product.featured && (
          <span className="absolute left-2.5 top-2.5 rounded-md bg-emerald-950/85 px-2 py-0.5 text-[9px] font-medium uppercase tracking-[0.08em] text-lime-300">
            Tanlangan
          </span>
        )}

        <button
          type="button"
          onClick={handleFavorite}
          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-950/10 bg-white/95 text-stone-400 transition hover:text-rose-500"
          aria-label="Sevimlilarga qo'shish"
        >
          <Heart size={14} className={favorite ? 'fill-rose-500 text-rose-500' : ''} />
        </button>
      </div>

      <div className="flex flex-1 flex-col p-3.5 sm:p-4">
        <div className="flex items-center gap-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-stone-400">
          <span>{category?.short || product.category}</span>
          <span className="h-1 w-1 rounded-full bg-stone-300" />
          <span className="flex items-center gap-0.5 text-stone-500">
            <Star size={9} className="fill-amber-400 text-amber-400" />
            {(product.rating || 0).toFixed(1)}
            <span className="text-stone-400">({product.reviewsCount || 0})</span>
          </span>
        </div>
        <Link to={`/mahsulot/${product.id}`} className="mt-1">
          <h3 className="line-clamp-2 min-h-[2.4rem] text-[13px] font-medium leading-snug tracking-[-0.01em] text-emerald-950 transition group-hover:text-emerald-700 sm:text-[13.5px]">
            {product.title}
          </h3>
        </Link>
        <div className="mt-1.5 flex min-w-0 items-center gap-1 text-[10px] text-stone-400">
          <MapPin size={10} className="shrink-0" />
          <span className="truncate">
            {product.region} · {product.sellerName}
          </span>
        </div>

        <div className="mt-auto pt-3.5">
          <p className="text-[13.5px] font-semibold leading-tight tracking-[-0.02em] text-emerald-950 sm:text-[15px]">
            {formatNumber(product.price)}
            <span className="ml-0.5 text-[10px] font-normal text-stone-400">so'm/{product.unit}</span>
          </p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <p className={`text-[10px] ${soldOut ? 'text-rose-500' : 'text-stone-400'}`}>
              {soldOut ? 'Omborda tugagan' : `Omborda: ${formatNumber(product.stock)} ${product.unit}`}
            </p>
            <button
              type="button"
              onClick={handleAdd}
              disabled={soldOut}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-950 text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:bg-stone-200 disabled:text-stone-400"
              aria-label="Savatga qo'shish"
            >
              <ShoppingCart size={14} />
            </button>
          </div>
        </div>
      </div>
    </article>
  )
}
