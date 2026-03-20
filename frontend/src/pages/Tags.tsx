import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { tags as tagsApi } from '../api/client'
import type { Tag } from '../api/client'

export default function Tags() {
  const navigate = useNavigate()
  const [data, setData] = useState<Tag[]>([])
  const [name, setName] = useState('')

  useEffect(() => { tagsApi.list().then(setData) }, [])

  const create = async () => {
    if (!name.trim()) return
    try {
      const tag = await tagsApi.create(name.trim())
      setData(prev => [...prev, tag])
      setName('')
    } catch {
      alert('创建标签失败，请检查后端连接')
    }
  }

  const remove = async (id: number) => {
    await tagsApi.delete(id)
    setData(prev => prev.filter(t => t.id !== id))
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-end gap-4 border-b border-[var(--line)] pb-6">
        <div>
          <p className="swiss-label mb-2">Taxonomy</p>
          <h1 className="swiss-section-title">标签管理</h1>
        </div>
        <div className="flex gap-2">
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && create()}
            placeholder="新建标签…"
            className="ui-input px-3 py-2 text-sm min-w-52"
          />
          <button onClick={create} disabled={!name.trim()} className="ui-btn-primary px-4 py-2 text-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">添加</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        {data.map(tag => (
          <div key={tag.id} className="flex items-center gap-2 border border-[var(--line)] bg-white px-3 py-2">
            <button
              onClick={() => navigate(`/?tag_id=${tag.id}`)}
              className="text-sm text-[var(--ink)] hover:opacity-75 transition-colors cursor-pointer"
            >
              {tag.name}
            </button>
            <span className="text-xs text-[var(--muted)]">{tag.book_count}</span>
            <button
              onClick={() => remove(tag.id)}
              className="text-xs text-[var(--muted)] hover:text-red-500 ml-1 cursor-pointer"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
