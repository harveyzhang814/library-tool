import { useSearchParams } from 'react-router-dom'
import type { Tag } from '../api/client'

const STATUSES = [
  { value: '', label: '全部' },
  { value: 'unread', label: '未读' },
  { value: 'reading', label: '阅读中' },
  { value: 'finished', label: '已完成' },
]

export default function FilterBar({ tags }: { tags: Tag[] }) {
  const [params, setParams] = useSearchParams()
  const currentStatus = params.get('status') ?? ''
  const currentTagId = params.get('tag_id') ?? ''
  const currentQ = params.get('q') ?? ''

  const update = (key: string, value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(key, value); else next.delete(key)
    next.delete('page')
    setParams(next)
  }

  return (
    <div className="ui-card p-4 md:p-5 flex flex-wrap gap-4 items-center">
      <input
        type="search"
        placeholder="搜索书名或作者…"
        value={currentQ}
        onChange={e => update('q', e.target.value)}
        className="ui-input px-3 py-2 text-sm w-full md:w-64"
      />

      <div className="flex gap-1">
        {STATUSES.map(s => (
          <button
            key={s.value}
            onClick={() => update('status', s.value)}
            className={`px-3 py-1.5 text-xs border cursor-pointer transition-colors ${currentStatus === s.value ? 'border-[var(--line-strong)] text-[var(--ink)] bg-white' : 'border-[var(--line)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'}`}
          >
            {s.label}
          </button>
        ))}
      </div>

      {tags.length > 0 && (
        <select
          value={currentTagId}
          onChange={e => update('tag_id', e.target.value)}
          className="ui-select px-3 py-2 text-sm"
        >
          <option value="">所有标签</option>
          {tags.map(t => <option key={t.id} value={t.id}>{t.name} ({t.book_count})</option>)}
        </select>
      )}
    </div>
  )
}
