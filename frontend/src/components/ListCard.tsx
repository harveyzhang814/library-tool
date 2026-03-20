import { Link } from 'react-router-dom'
import type { BookList } from '../api/client'

export default function ListCard({ list }: { list: BookList }) {
  return (
    <Link to={`/lists/${list.id}`} className="ui-card block p-5 md:p-6 cursor-pointer">
      <h3 className="text-lg font-bold" style={{ fontFamily: 'Syne, sans-serif' }}>{list.name}</h3>
      {list.description && <p className="text-sm text-[var(--muted)] mt-2 line-clamp-2">{list.description}</p>}
      <p className="text-xs text-[var(--muted)] mt-4 uppercase tracking-[0.1em]">{list.book_count ?? 0} 本书</p>
    </Link>
  )
}
