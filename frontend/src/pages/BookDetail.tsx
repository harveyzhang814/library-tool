import { useEffect, useState, useRef } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { books as booksApi, tags as tagsApi } from '../api/client'
import type { Book, Tag, BookStatus } from '../api/client'
import ProgressBar from '../components/ProgressBar'
import FileUpload from '../components/FileUpload'

const STATUS_LABEL: Record<string, string> = { unread: '未读', reading: '阅读中', finished: '已完成' }

function truncateFilename(name: string, maxChars = 28): string {
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return name.length > maxChars ? name.slice(0, maxChars - 1) + '…' : name
  const base = name.slice(0, dot)
  const ext = name.slice(dot)
  if (name.length <= maxChars) return name
  const keep = maxChars - ext.length - 1
  return base.slice(0, Math.max(keep, 6)) + '…' + ext
}

export default function BookDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isNew = id === 'new'

  const [book, setBook] = useState<Book | null>(null)
  const [allTags, setAllTags] = useState<Tag[]>([])
  const [form, setForm] = useState<Partial<Book>>({ status: 'unread' })
  const [error, setError] = useState<string | null>(null)

  // Tag input state
  const [tagInput, setTagInput] = useState('')
  const [tagDropdownOpen, setTagDropdownOpen] = useState(false)
  const [tagHighlight, setTagHighlight] = useState(0)
  const tagInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    tagsApi.list().then(setAllTags)
    if (isNew) return
    if (!id) return
    booksApi.get(id)
      .then(b => { setBook(b); setForm(b) })
      .catch(() => setError('书籍加载失败'))
  }, [id, isNew])

  if (error) return <p className="text-red-500 text-sm">{error}</p>
  if (!isNew && !book) return <p className="text-[var(--muted)]">加载中…</p>

  // Save a subset of fields immediately (for blur handlers)
  const saveField = async (fields: Partial<Book>) => {
    if (isNew || !id) return
    try {
      const updated = await booksApi.update(id, fields)
      // Preserve tags/lists which PATCH response doesn't include
      setBook(prev => prev ? { ...updated, tags: prev.tags, lists: prev.lists } : updated)
    } catch (e: any) {
      setError('保存失败：' + (e.message ?? '未知错误'))
    }
  }

  // Final save on navigate — ensures any uncommitted text field changes are persisted
  const handleBack = async () => {
    if (!isNew && id) {
      try {
        await booksApi.update(id, {
          title: form.title,
          author: form.author ?? null,
          description: form.description ?? null,
        })
      } catch {
        // best-effort, still navigate
      }
    }
    navigate(-1)
  }

  const handleCreate = async () => {
    const created = await booksApi.create({
      title: form.title?.trim() || '未命名',
      author: form.author?.trim() || undefined,
      description: form.description?.trim() || undefined,
      status: (form.status as BookStatus) || 'unread',
    })
    navigate(`/books/${created.id}`, { replace: true })
  }

  const handleDelete = async () => {
    if (!confirm('确认删除这本书？')) return
    await booksApi.delete(id!)
    navigate('/')
  }

  const handleUpload = async (file: File) => {
    await booksApi.uploadFile(id!, file)
    const updated = await booksApi.get(id!)
    setBook(updated)
  }

  const handleDeleteFile = async () => {
    await booksApi.deleteFile(id!)
    const updated = await booksApi.get(id!)
    setBook(updated)
  }

  const addTag = async (tag: Tag) => {
    const currentIds = (book!.tags ?? []).map(t => t.id)
    if (currentIds.includes(tag.id)) return
    const updatedTags = await booksApi.setTags(id!, [...currentIds, tag.id])
    setBook(prev => prev ? { ...prev, tags: updatedTags } : prev)
    setAllTags(prev => prev.some(t => t.id === tag.id) ? prev : [...prev, tag])
  }

  const removeTag = async (tagId: number) => {
    const newIds = (book!.tags ?? []).map(t => t.id).filter(i => i !== tagId)
    const updatedTags = await booksApi.setTags(id!, newIds)
    setBook(prev => prev ? { ...prev, tags: updatedTags } : prev)
  }

  const tagMatches = tagInput.trim()
    ? allTags.filter(t => t.name.toLowerCase().includes(tagInput.trim().toLowerCase()))
    : []
  const exactMatch = allTags.find(t => t.name.toLowerCase() === tagInput.trim().toLowerCase())
  const showCreate = tagInput.trim() && !exactMatch
  const tagOptions = showCreate ? [...tagMatches, null] : tagMatches // null = "create new" sentinel

  const commitTag = async (idx: number) => {
    const option = tagOptions[idx]
    if (option === null) {
      // create new tag
      const created = await tagsApi.create(tagInput.trim())
      await addTag(created)
    } else if (option) {
      await addTag(option)
    }
    setTagInput('')
    setTagDropdownOpen(false)
    setTagHighlight(0)
    tagInputRef.current?.focus()
  }

  const handleTagKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setTagDropdownOpen(false)
      return
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      if (!tagDropdownOpen || tagOptions.length === 0) return
      e.preventDefault()
      if (e.key === 'ArrowDown') setTagHighlight(h => Math.min(h + 1, tagOptions.length - 1))
      else setTagHighlight(h => Math.max(h - 1, 0))
      return
    }
    if (e.key === 'Enter' || e.key === 'Tab') {
      if (tagOptions.length === 0) return
      e.preventDefault()
      commitTag(tagHighlight)
    }
  }

  const currentStatus = isNew ? form.status : book!.status

  return (
    <div className="max-w-3xl">
      <button onClick={handleBack} className="text-sm text-[var(--muted)] hover:text-[var(--ink)] block cursor-pointer">← 返回</button>

      {/* 标题 + 操作按钮 */}
      <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4 mt-6 mb-8">
        <div className="flex-1 mr-4">
          {!isNew && <p className="swiss-label mb-2">Book Detail</p>}
          <input
            value={form.title ?? ''}
            onChange={e => setForm(p => ({ ...p, title: e.target.value }))}
            onBlur={() => saveField({ title: form.title })}
            placeholder="书名"
            autoFocus={isNew}
            className="text-3xl font-bold border-b border-[var(--line-strong)] outline-none bg-transparent w-full"
            style={{ fontFamily: 'Syne, sans-serif' }}
          />
        </div>
        <div className="flex gap-2 shrink-0 mt-1">
          {isNew ? (
            <>
              <button onClick={handleCreate} className="ui-btn-primary px-3 py-1 text-sm cursor-pointer">创建</button>
              <button onClick={() => navigate(-1)} className="ui-btn-secondary px-3 py-1 text-sm cursor-pointer">取消</button>
            </>
          ) : (
            <button onClick={handleDelete} className="ui-btn-danger px-3 py-1 text-sm cursor-pointer">删除</button>
          )}
        </div>
      </div>

      {/* 作者 */}
      <div className="mb-8">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--muted)] mb-2">作者</h2>
        <input
          value={form.author ?? ''}
          onChange={e => setForm(p => ({ ...p, author: e.target.value }))}
          onBlur={() => saveField({ author: form.author || null })}
          placeholder="—"
          className="text-sm border-b border-[var(--line)] outline-none bg-transparent w-full py-1"
        />
      </div>

      {/* 状态 + 进度 */}
      <div className="mb-8">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--muted)] mb-2">状态</h2>
        <div className="flex items-center gap-4">
          <div className="relative inline-block shrink-0">
            <select
              value={currentStatus ?? 'unread'}
              onChange={e => {
                const s = e.target.value as BookStatus
                if (isNew) {
                  setForm(p => ({ ...p, status: s }))
                } else {
                  booksApi.update(id!, { status: s }).then(updated =>
                    setBook(prev => prev ? { ...updated, tags: prev.tags, lists: prev.lists } : updated)
                  )
                }
              }}
              className="appearance-none border border-[var(--line-strong)] bg-transparent text-[var(--ink)] text-xs px-3 py-1.5 pr-7 cursor-pointer outline-none hover:border-[var(--ink)] transition-colors"
            >
              {(['unread', 'reading', 'finished'] as const).map(s => (
                <option key={s} value={s}>{STATUS_LABEL[s]}</option>
              ))}
            </select>
            <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[var(--muted)] text-xs">▾</span>
          </div>
          {currentStatus === 'reading' && !isNew && (
            <div className="flex items-center gap-3 flex-1">
              <ProgressBar value={book!.progress} />
              <input
                type="range" min={0} max={100} defaultValue={book!.progress}
                onPointerUp={e => booksApi.update(id!, { progress: Number((e.target as HTMLInputElement).value) }).then(updated =>
                  setBook(prev => prev ? { ...updated, tags: prev.tags, lists: prev.lists } : updated)
                )}
                className="accent-black flex-1"
              />
            </div>
          )}
        </div>
      </div>

      {/* 简介 */}
      <div className="mb-8">
        <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--muted)] mb-2">简介</h2>
        <textarea
          value={form.description ?? ''}
          onChange={e => setForm(p => ({ ...p, description: e.target.value }))}
          onBlur={() => saveField({ description: form.description || null })}
          placeholder="暂无简介"
          rows={4}
          className="ui-textarea w-full p-3 text-sm"
        />
      </div>

      {/* 标签（仅已存在的书籍） */}
      {!isNew && (
        <div className="mb-8">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--muted)] mb-2">标签</h2>
          <div className="flex flex-wrap gap-2 mb-2">
            {(book!.tags ?? []).map(tag => (
              <span key={tag.id} className="flex items-center gap-1 px-2 py-1 text-xs border border-[var(--line-strong)] text-[var(--ink)] bg-white">
                {tag.name}
                <button
                  onClick={() => removeTag(tag.id)}
                  className="text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer leading-none"
                >×</button>
              </span>
            ))}
          </div>
          <div className="relative inline-block">
            <input
              ref={tagInputRef}
              type="text"
              value={tagInput}
              placeholder="添加标签…"
              onChange={e => {
                setTagInput(e.target.value)
                setTagHighlight(0)
                setTagDropdownOpen(e.target.value.trim().length > 0)
              }}
              onKeyDown={handleTagKeyDown}
              onBlur={() => setTimeout(() => setTagDropdownOpen(false), 150)}
              className="border-b border-[var(--line)] outline-none bg-transparent text-sm text-[var(--ink)] placeholder:text-[var(--muted)] py-1 min-w-[140px]"
            />
            {tagDropdownOpen && tagOptions.length > 0 && (
              <div className="absolute left-0 top-full mt-1 bg-white border border-[var(--line)] z-10 min-w-[180px] shadow-sm">
                {tagOptions.map((opt, i) => (
                  <div
                    key={opt ? opt.id : '__create__'}
                    onMouseDown={() => commitTag(i)}
                    className={`px-3 py-1.5 text-xs cursor-pointer ${i === tagHighlight ? 'bg-[var(--line)]' : 'hover:bg-[var(--line)]'}`}
                  >
                    {opt ? opt.name : <span>创建 "<strong>{tagInput.trim()}</strong>"</span>}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 文件（仅已存在的书籍） */}
      {!isNew && (
        <div className="mb-8">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--muted)] mb-2">文件</h2>
          <FileUpload onUpload={handleUpload} currentFileName={book!.file_name} />
          {book!.file_name && (
            <div className="flex items-center justify-between mt-2">
              <span className="text-sm text-[var(--ink)] font-mono">{truncateFilename(book!.file_name)}</span>
              <div className="flex gap-4 shrink-0">
                <a href={booksApi.downloadFileUrl(id!)} download className="text-sm text-[var(--muted)] hover:text-[var(--ink)] transition-colors">下载</a>
                <button onClick={handleDeleteFile} className="text-sm text-red-500 hover:underline cursor-pointer">删除</button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 所属书单（仅已存在的书籍） */}
      {!isNew && book!.lists && book!.lists.length > 0 && (
        <div className="mb-8">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--muted)] mb-2">所属书单</h2>
          <div className="flex flex-wrap gap-2">
            {book!.lists.map(list => (
              <Link
                key={list.id}
                to={`/lists/${list.id}`}
                className="text-sm border border-[var(--line)] px-3 py-1 hover:border-[var(--line-strong)] hover:text-[var(--ink)] transition-colors cursor-pointer"
              >
                {list.name}
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
