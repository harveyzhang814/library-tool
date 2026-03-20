import { useEffect, useState } from 'react'
import { lists as listsApi } from '../api/client'
import type { BookList } from '../api/client'
import ListCard from '../components/ListCard'

export default function Lists() {
  const [data, setData] = useState<BookList[]>([])
  const [name, setName] = useState('')
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => { listsApi.list().then(setData).finally(() => setLoading(false)) }, [])

  const filtered = q.trim()
    ? data.filter(l => l.name.toLowerCase().includes(q.trim().toLowerCase()))
    : data

  const create = async () => {
    if (!name.trim()) return
    try {
      const list = await listsApi.create({ name: name.trim() })
      setData(prev => [list, ...prev])
      setName('')
    } catch {
      alert('创建书单失败，请检查后端连接')
    }
  }

  return (
    <div className="space-y-7">
      <div className="border-b border-[var(--line)] pb-6">
        <p className="swiss-label mb-2">Reading Collections</p>
        <h1 className="swiss-section-title">书单</h1>
      </div>

      <div className="ui-card p-4 flex flex-wrap gap-4 items-end">
        <div className="flex-1 min-w-48">
          <p className="swiss-label mb-2">搜索</p>
          <input
            type="search"
            value={q}
            onChange={e => setQ(e.target.value)}
            placeholder="搜索书单名称…"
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
              placeholder="新建书单名称…"
              className="ui-input px-3 py-2 text-sm flex-1"
            />
            <button onClick={create} disabled={!name.trim()} className="ui-btn-primary px-4 py-2 text-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">创建</button>
          </div>
        </div>
      </div>

      {loading ? <p className="text-[var(--muted)] text-sm">加载中…</p> : filtered.length === 0 ? (
        <p className="text-[var(--muted)] text-sm">{q.trim() ? '没有匹配的书单' : '暂无书单'}</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filtered.map(list => <ListCard key={list.id} list={list} />)}
        </div>
      )}
    </div>
  )
}
