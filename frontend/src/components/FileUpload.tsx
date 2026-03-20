import { useRef, useState } from 'react'

interface Props {
  onUpload: (file: File) => Promise<void>
  currentFileName?: string | null
}

export default function FileUpload({ onUpload, currentFileName }: Props) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragging, setDragging] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dragCounter = useRef(0)

  const handle = async (file: File) => {
    setLoading(true)
    setError(null)
    try {
      await onUpload(file)
    } catch (err) {
      setError(err instanceof Error ? err.message : '上传失败，请重试')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div
      onDragEnter={e => { e.preventDefault(); dragCounter.current++; setDragging(true) }}
      onDragLeave={e => { e.preventDefault(); dragCounter.current--; if (dragCounter.current === 0) setDragging(false) }}
      onDragOver={e => e.preventDefault()}
      onDrop={e => {
        e.preventDefault()
        dragCounter.current = 0
        setDragging(false)
        const f = e.dataTransfer.files[0]
        if (f) handle(f)
      }}
      onClick={() => inputRef.current?.click()}
      className={`border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${dragging ? 'border-[var(--line-strong)] bg-white' : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'}`}
    >
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        onChange={e => { const f = e.target.files?.[0]; if (f) { handle(f); e.target.value = '' } }}
      />
      {loading ? (
        <p className="text-sm text-[var(--muted)]">上传中…</p>
      ) : error ? (
        <p className="text-sm text-red-500">{error}</p>
      ) : currentFileName ? (
        <p className="text-sm"><span className="text-[var(--ink)]">✓</span> {currentFileName} · 点击或拖拽替换</p>
      ) : (
        <p className="text-sm text-[var(--muted)]">点击或拖拽文件上传</p>
      )}
    </div>
  )
}
