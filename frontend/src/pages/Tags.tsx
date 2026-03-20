import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { tags as tagsApi } from '../api/client'
import type { Tag } from '../api/client'

export default function Tags() {
  const navigate = useNavigate()
  const [data, setData] = useState<Tag[]>([])
  const [name, setName] = useState('')
  const [q, setQ] = useState('')

  useEffect(() => { tagsApi.list().then(setData) }, [])

  const filtered = q.trim()
    ? data.filter(t => t.name.toLowerCase().includes(q.trim().toLowerCase()))
    : data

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
      <div className="border-b border-[var(--line)] pb-6">
        <p className="swiss-label mb-2">Taxonomy</p>
        <h1 className="swiss-section-title">标签管理</h1>
      </div>

      <div className="ui-card p-4 flex flex-wrap gap-4 items-end">
        <div className="flex-1 min-w-48">
          <p className="swiss-label mb-2">搜索</p>
          <input
            type="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="搜索标签名称…"
            className="ui-input px-3 py-2 text-sm w-full"
          />
        </div>
        <div className="flex-1 min-w-48">
          <p className="swiss-label mb-2">快捷创建</p>
          <div className="flex gap-2">
            <input
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && create()}
              placeholder="新建标签…"
              className="ui-input px-3 py-2 text-sm flex-1"
            />
            <button onClick={create} disabled={!name.trim()} className="ui-btn-primary px-4 py-2 text-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">添加</button>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-3">
        {filtered.map(tag => (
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
