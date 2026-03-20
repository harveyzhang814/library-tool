import fs from 'fs'
import path from 'path'
import { v4 as uuidv4, validate as uuidValidate, version as uuidVersion } from 'uuid'
import type Database from 'better-sqlite3'

type BootstrapSummary = {
  scannedDirs: number
  createdBooks: number
  renamedDirs: number
  skipped: number
}

function isUuidV4(value: string): boolean {
  return uuidValidate(value) && uuidVersion(value) === 4
}

function ensureEbookRoot(nasRoot: string): string {
  const ebookRoot = path.join(nasRoot, 'eBook')
  if (!fs.existsSync(ebookRoot)) fs.mkdirSync(ebookRoot, { recursive: true })
  return ebookRoot
}

function guessMimeType(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase()
  if (ext === '.epub') return 'application/epub+zip'
  if (ext === '.pdf') return 'application/pdf'
  if (ext === '.mobi') return 'application/x-mobipocket-ebook'
  if (ext === '.azw3') return 'application/vnd.amazon.ebook'
  if (ext === '.txt') return 'text/plain'
  return 'application/octet-stream'
}

function getBookTitleFromFileName(fileName: string): string {
  const stem = path.parse(fileName).name.trim()
  return stem.length > 0 ? stem : fileName
}

function pickSingleFile(dirPath: string): { fileName: string; size: number } | null {
  const names = fs.readdirSync(dirPath)
    .filter((name) => !name.startsWith('.'))
    .sort((a, b) => a.localeCompare(b))
  const files = names.filter((name) => {
    const fullPath = path.join(dirPath, name)
    return fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()
  })
  if (files.length === 0) return null
  const chosen = files[0]
  if (files.length > 1) {
    console.warn(`[bootstrap:nas] ${dirPath} has multiple files, choosing first: ${chosen}`)
  }
  const fullPath = path.join(dirPath, chosen)
  return { fileName: chosen, size: fs.statSync(fullPath).size }
}

function getUniqueBookId(db: Database.Database, ebookRoot: string): string {
  while (true) {
    const id = uuidv4()
    const existsInDb = db.prepare('SELECT 1 FROM books WHERE id = ?').get(id)
    const existsOnNas = fs.existsSync(path.join(ebookRoot, id))
    if (!existsInDb && !existsOnNas) return id
  }
}

export function assertNasDirectoryStandardized(nasRoot: string) {
  const ebookRoot = ensureEbookRoot(nasRoot)
  const nonStandardDirs = fs.readdirSync(ebookRoot).filter((name) => {
    const dirPath = path.join(ebookRoot, name)
    return fs.statSync(dirPath).isDirectory() && !isUuidV4(name)
  })
  if (nonStandardDirs.length > 0) {
    const sample = nonStandardDirs.slice(0, 5).join(', ')
    throw new Error(
      `Detected ${nonStandardDirs.length} non-UUID directories under ${ebookRoot}. ` +
      `Please run "npm run bootstrap:nas --workspace backend" first. Sample: ${sample}`
    )
  }
}

export function bootstrapNasBooks(nasRoot: string, db: Database.Database): BootstrapSummary {
  const ebookRoot = ensureEbookRoot(nasRoot)
  const summary: BootstrapSummary = { scannedDirs: 0, createdBooks: 0, renamedDirs: 0, skipped: 0 }

  const dirs = fs.readdirSync(ebookRoot).sort((a, b) => a.localeCompare(b))
  for (const dirName of dirs) {
    const oldDirPath = path.join(ebookRoot, dirName)
    if (!fs.statSync(oldDirPath).isDirectory()) continue
    summary.scannedDirs += 1

    const file = pickSingleFile(oldDirPath)
    if (!file) {
      summary.skipped += 1
      console.warn(`[bootstrap:nas] Skip empty directory: ${oldDirPath}`)
      continue
    }

    const now = new Date().toISOString()
    const fileName = path.basename(file.fileName)
    const title = getBookTitleFromFileName(fileName)
    const mimeType = guessMimeType(fileName)

    if (isUuidV4(dirName)) {
      const existing = db.prepare('SELECT id FROM books WHERE id = ?').get(dirName)
      if (existing) continue

      db.prepare(`
        INSERT INTO books (id, title, author, description, status, progress, file_name, file_size, mime_type, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(dirName, title, null, null, 'unread', 0, fileName, file.size, mimeType, now, now)
      summary.createdBooks += 1
      console.log(`[bootstrap:nas] Added record for existing UUID dir: ${dirName}`)
      continue
    }

    const newId = getUniqueBookId(db, ebookRoot)
    const newDirPath = path.join(ebookRoot, newId)
    fs.renameSync(oldDirPath, newDirPath)
    summary.renamedDirs += 1

    db.prepare(`
      INSERT INTO books (id, title, author, description, status, progress, file_name, file_size, mime_type, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(newId, title, null, null, 'unread', 0, fileName, file.size, mimeType, now, now)
    summary.createdBooks += 1

    console.log(`[bootstrap:nas] Migrated dir ${dirName} -> ${newId}`)
  }

  return summary
}
