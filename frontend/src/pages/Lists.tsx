import { useEffect, useState } from 'react'
import { lists as listsApi } from '../api/client'
import type { BookList } from '../api/client'
import ListCard from '../components/ListCard'

export default function Lists() {
  const [data, setData] = useState<BookList[]>([])
  const [name, setName] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => { listsApi.list().then(setData).finally(() => setLoading(false)) }, [])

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
      <div className="flex flex-col lg:flex-row lg:justify-between lg:items-end gap-4 border-b border-[var(--line)] pb-6">
        <div>
          <p className="swiss-label mb-2">Reading Collections</p>
          <h1 className="swiss-section-title">书单</h1>
        </div>
        <div className="flex gap-2">
          <input
            value={name}
            onChange={e => setName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && create()}
            placeholder="新建书单名称…"
            className="ui-input px-3 py-2 text-sm min-w-52"
          />
          <button onClick={create} disabled={!name.trim()} className="ui-btn-primary px-4 py-2 text-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed">创建</button>
        </div>
      </div>

      {loading ? <p className="text-[var(--muted)] text-sm">加载中…</p> : data.length === 0 ? (
        <p className="text-[var(--muted)] text-sm">暂无书单</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {data.map(list => <ListCard key={list.id} list={list} />)}
        </div>
      )}
    </div>
  )
}
