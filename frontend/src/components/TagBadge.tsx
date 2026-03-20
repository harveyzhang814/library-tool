import { useNavigate } from 'react-router-dom'
import type { Tag } from '../api/client'

export default function TagBadge({ tag, onClick }: { tag: Tag; onClick?: () => void }) {
  const navigate = useNavigate()

  const handleClick = (e: React.MouseEvent) => {
    e.preventDefault()
    if (onClick) { onClick(); return }
    navigate(`/?tag_id=${tag.id}`)
  }

  return (
    <button
      onClick={handleClick}
      className="px-2.5 py-1 text-[11px] uppercase tracking-[0.1em] border border-[var(--line)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)] transition-colors cursor-pointer"
    >
      {tag.name}
    </button>
  )
}
