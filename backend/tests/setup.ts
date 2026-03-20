import { createDb } from '../src/db.js'
import type Database from 'better-sqlite3'

export function createTestDb(): Database.Database {
  return createDb(':memory:')
}
