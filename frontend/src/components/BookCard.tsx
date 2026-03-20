import { Link } from 'react-router-dom'
import type { Book } from '../api/client'
import ProgressBar from './ProgressBar'
import TagBadge from './TagBadge'

const STATUS_LABEL: Record<string, string> = { unread: '未读', reading: '阅读中', finished: '已完成' }
const STATUS_COLOR: Record<string, string> = {
  unread: 'text-[var(--muted)]', reading: 'text-[var(--ink)]', finished: 'text-[var(--ink)]'
}

export default function BookCard({ book }: { book: Book }) {
  return (
    <Link to={`/books/${book.id}`} className="ui-card block p-5 md:p-6 cursor-pointer">
      <div className="flex justify-between items-start mb-4">
        <div>
          <h3 className="text-lg font-bold leading-tight line-clamp-2" style={{ fontFamily: 'Syne, sans-serif' }}>
            {book.title}
          </h3>
          {book.author && <p className="text-sm text-[var(--muted)] mt-1">{book.author}</p>}
        </div>
        <span className={`text-[11px] font-medium ml-3 shrink-0 uppercase tracking-[0.12em] ${STATUS_COLOR[book.status]}`}>
          {STATUS_LABEL[book.status]}
        </span>
      </div>

      {book.status === 'reading' && (
        <div className="mb-3">
          <ProgressBar value={book.progress} />
        </div>
      )}

      {book.tags && book.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {book.tags.map(tag => <TagBadge key={tag.id} tag={tag} />)}
        </div>
      )}
    </Link>
  )
}
