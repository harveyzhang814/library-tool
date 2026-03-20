import fs from 'fs'
import { createDb } from '../db.js'
import { bootstrapNasBooks } from '../nas-bootstrap.js'

const NAS_ROOT = process.env.NAS_ROOT
if (!NAS_ROOT) {
  console.error('❌  NAS_ROOT 环境变量未设置，无法执行 bootstrap。')
  process.exit(1)
}
if (!fs.existsSync(NAS_ROOT)) {
  console.error(`❌  NAS_ROOT 目录不存在：${NAS_ROOT}`)
  process.exit(1)
}

const DB_PATH = process.env.DATABASE_PATH ?? './data/librarian.db'
const db = createDb(DB_PATH)

try {
  const summary = bootstrapNasBooks(NAS_ROOT, db)
  console.log('✅  NAS bootstrap 完成')
  console.log(`- 扫描目录: ${summary.scannedDirs}`)
  console.log(`- 新建记录: ${summary.createdBooks}`)
  console.log(`- 重命名目录: ${summary.renamedDirs}`)
  console.log(`- 跳过目录: ${summary.skipped}`)
} catch (err) {
  console.error('❌  NAS bootstrap 失败：', err)
  process.exit(1)
}
