import toast from 'react-hot-toast'
import { Play, Trash2 } from 'lucide-react'
import { useStore } from '../context/StoreContext'
import { getVideoEmbed } from '../lib/format'

export default function VideoCard({ video, onPlay, showDelete = false }) {
  const { currentUser, isAdmin, deleteVideo } = useStore()
  const canDelete = showDelete && (isAdmin || video.userId === currentUser?.id)
  const source = getVideoEmbed(video.url)
  const thumbnail = source?.thumbnail || (video.youtubeId ? `https://i.ytimg.com/vi/${video.youtubeId}/hqdefault.jpg` : '')

  async function handleDelete() {
    const result = await deleteVideo(video.id)
    if (result.ok) toast.success("Video o'chirildi")
    else toast.error(result.error)
  }

  return (
    <article className="card hover-lift group overflow-hidden">
      <button
        type="button"
        onClick={() => onPlay?.(video)}
        className="relative block aspect-[16/10] w-full overflow-hidden bg-emerald-950 text-left"
      >
        <div className={`absolute inset-0 bg-gradient-to-br ${video.gradient}`} />
        <span className="absolute inset-0 flex items-center justify-center text-5xl leading-none transition-transform duration-500 group-hover:scale-[1.06]">
          {video.emoji}
        </span>
        {thumbnail && (
          <img
            src={thumbnail}
            alt={video.title}
            loading="lazy"
            className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]"
            onError={(event) => {
              event.currentTarget.style.display = 'none'
            }}
          />
        )}
        <span className="absolute inset-0 bg-emerald-950/15" />

        <span className="absolute left-2.5 top-2.5 rounded-md bg-emerald-950/70 px-2 py-0.5 text-[9px] font-medium text-white">
          {video.category}
        </span>
        <span className="absolute bottom-2.5 right-2.5 rounded-md bg-emerald-950/70 px-1.5 py-0.5 font-mono text-[9px] text-white">
          {video.duration}
        </span>
        <span className="absolute inset-0 flex items-center justify-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-emerald-950 shadow-[0_6px_18px_rgba(11,31,21,0.28)] transition-transform duration-300 group-hover:scale-105">
            <Play size={17} className="ml-0.5 fill-emerald-950" />
          </span>
        </span>
      </button>

      <div className="p-3.5">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-2 min-h-[2.4rem] text-[13px] font-medium leading-snug tracking-[-0.01em] text-emerald-950">
            {video.title}
          </h3>
          {canDelete && (
            <button
              type="button"
              onClick={handleDelete}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-stone-400 transition hover:bg-rose-50 hover:text-rose-500"
              aria-label="O'chirish"
            >
              <Trash2 size={13} />
            </button>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-stone-400">
          <span>{video.channel}</span>
          <span>{video.views} ko'rish</span>
        </div>
      </div>
    </article>
  )
}
