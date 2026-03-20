import { useEffect, useState } from 'react'
import { useParams, useNavigate, Link } from 'react-router-dom'
import { books as booksApi, tags as tagsApi } from '../api/client'
import type { Book, Tag, BookStatus } from '../api/client'
import ProgressBar from '../components/ProgressBar'
import FileUpload from '../components/FileUpload'

const STATUS_LABEL: Record<string, string> = { unread: '未读', reading: '阅读中', finished: '已完成' }

export default function BookDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const isNew = id === 'new'

  const [book, setBook] = useState<Book | null>(null)
  const [allTags, setAllTags] = useState<Tag[]>([])
  const [form, setForm] = useState<Partial<Book>>({ status: 'unread' })
  const [error, setError] = useState<string | null>(null)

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

  const toggleTag = async (tagId: number) => {
    const currentIds = (book!.tags ?? []).map(t => t.id)
    const newIds = currentIds.includes(tagId)
      ? currentIds.filter(i => i !== tagId)
      : [...currentIds, tagId]
    const updatedTags = await booksApi.setTags(id!, newIds)
    setBook(prev => prev ? { ...prev, tags: updatedTags } : prev)
  }

  const currentStatus = isNew ? form.status : book!.status

  return (
    <div className="max-w-3xl space-y-6">
      <button onClick={handleBack} className="text-sm text-[var(--muted)] hover:text-[var(--ink)] mb-2 block cursor-pointer">← 返回</button>

      <div className="flex flex-col md:flex-row md:justify-between md:items-start gap-4 border-b border-[var(--line)] pb-6">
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
        <div className="flex gap-2 shrink-0">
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

      <input
        value={form.author ?? ''}
        onChange={e => setForm(p => ({ ...p, author: e.target.value }))}
        onBlur={() => saveField({ author: form.author || null })}
        placeholder="作者"
        className="text-sm text-[var(--muted)] border-b border-[var(--line)] outline-none bg-transparent w-full mb-4"
      />

      {/* 状态与进度 */}
      <div className="ui-card p-4 mb-6">
        <div className="flex gap-2 mb-3">
          {(['unread', 'reading', 'finished'] as const).map(s => (
            <button
              key={s}
              onClick={() => {
                if (isNew) {
                  setForm(p => ({ ...p, status: s }))
                } else {
                  booksApi.update(id!, { status: s }).then(updated =>
                    setBook(prev => prev ? { ...updated, tags: prev.tags, lists: prev.lists } : updated)
                  )
                }
              }}
              className={`px-3 py-1 text-xs border transition-colors cursor-pointer ${currentStatus === s ? 'border-[var(--line-strong)] text-[var(--ink)] bg-white' : 'border-[var(--line)] text-[var(--muted)] hover:border-[var(--line-strong)]'}`}
            >
              {STATUS_LABEL[s]}
            </button>
          ))}
        </div>
        {currentStatus === 'reading' && !isNew && (
          <div className="flex items-center gap-3">
            <ProgressBar value={book!.progress} />
            <input
              type="range" min={0} max={100} defaultValue={book!.progress}
              onPointerUp={e => booksApi.update(id!, { progress: Number((e.target as HTMLInputElement).value) }).then(updated =>
                setBook(prev => prev ? { ...updated, tags: prev.tags, lists: prev.lists } : updated)
              )}
              className="accent-black"
            />
          </div>
        )}
      </div>

      {/* 简介 */}
      <div className="mb-6">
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
        <div className="mb-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--muted)] mb-2">标签</h2>
          <div className="flex flex-wrap gap-2">
            {allTags.map(tag => (
              <button
                key={tag.id}
                onClick={() => toggleTag(tag.id)}
                className={`px-2 py-1 text-xs border transition-colors cursor-pointer ${(book!.tags ?? []).some(t => t.id === tag.id) ? 'border-[var(--line-strong)] text-[var(--ink)] bg-white' : 'border-[var(--line)] text-[var(--muted)] hover:border-[var(--line-strong)]'}`}
              >
                {tag.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 文件（仅已存在的书籍） */}
      {!isNew && (
        <div className="mb-6">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[var(--muted)] mb-2">文件</h2>
          <FileUpload onUpload={handleUpload} currentFileName={book!.file_name} />
          {book!.file_name && (
            <div className="flex gap-3 mt-2">
              <a href={booksApi.downloadFileUrl(id!)} download className="text-sm text-[var(--ink)] hover:underline">
                下载 {book!.file_name}
              </a>
              <button onClick={handleDeleteFile} className="text-sm text-red-500 hover:underline cursor-pointer">删除文件</button>
            </div>
          )}
        </div>
      )}

      {/* 所属书单（仅已存在的书籍） */}
      {!isNew && book!.lists && book!.lists.length > 0 && (
        <div className="mb-6">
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
