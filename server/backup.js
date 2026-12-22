import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DEFAULT_DATA_DIR = path.join(__dirname, 'data')

// Backup file names produced by this module, e.g. madreseyar-20261222-030000.db
const BACKUP_NAME_RE = /^madreseyar-\d{8}-\d{6}(?:-\d+)?\.db$/
const DEFAULT_KEEP = 14
const DEFAULT_BACKUP_HOUR = 3
const DEFAULT_INTERVAL_HOURS = 24
const MAX_KEEP = 365
const CHECK_EVERY_MS = 5 * 60 * 1000
const STARTUP_DELAY_MS = 1500

function pad(value, length = 2) {
  return String(value).padStart(length, '0')
}

export function resolveDbFile() {
  return path.resolve(process.env.DB_PATH || path.join(DEFAULT_DATA_DIR, 'madreseyar.db'))
}

export function resolveBackupDir(dbFile = resolveDbFile()) {
  return path.resolve(process.env.BACKUP_DIR || path.join(path.dirname(dbFile), 'backups'))
}

export function resolveKeepCount() {
  const raw = Number.parseInt(process.env.BACKUP_KEEP ?? '', 10)
  if (!Number.isFinite(raw) || raw < 1) return DEFAULT_KEEP
  return Math.min(raw, MAX_KEEP)
}

function resolveBackupHour() {
  const raw = Number.parseInt(process.env.BACKUP_HOUR ?? '', 10)
  if (!Number.isFinite(raw) || raw < 0 || raw > 23) return DEFAULT_BACKUP_HOUR
  return raw
}

function resolveIntervalHours() {
  const raw = Number.parseFloat(process.env.BACKUP_INTERVAL_HOURS ?? '')
  if (!Number.isFinite(raw) || raw <= 0) return DEFAULT_INTERVAL_HOURS
  return raw
}

function timestampName(date) {
  return `madreseyar-${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-${pad(
    date.getHours(),
  )}${pad(date.getMinutes())}${pad(date.getSeconds())}`
}

function uniqueBackupPath(dir, now) {
  const base = timestampName(now)
  let candidate = path.join(dir, `${base}.db`)
  let counter = 1
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base}-${counter}.db`)
    counter += 1
  }
  return candidate
}

export function listBackups(backupDir = resolveBackupDir()) {
  let entries
  try {
    entries = fs.readdirSync(backupDir, { withFileTypes: true })
  } catch {
    return []
  }
  return entries
    .filter((entry) => entry.isFile() && BACKUP_NAME_RE.test(entry.name))
    .map((entry) => {
      const fullPath = path.join(backupDir, entry.name)
      const stat = fs.statSync(fullPath)
      return { name: entry.name, path: fullPath, size: stat.size, mtimeMs: stat.mtimeMs }
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs || b.name.localeCompare(a.name))
}

function pruneBackups(backupDir, keep) {
  const backups = listBackups(backupDir)
  const removed = []
  for (const old of backups.slice(keep)) {
    try {
      fs.rmSync(old.path, { force: true })
      removed.push(old.name)
    } catch {
      // ignore deletion errors; next run will retry
    }
  }
  return removed
}

function escapeSqliteString(value) {
  return String(value).replaceAll("'", "''")
}

function verifyBackupFile(file) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    const row = db.prepare('PRAGMA integrity_check').get()
    return row?.integrity_check || ''
  } finally {
    db.close()
  }
}

/**
 * Creates a consistent single-file SQLite backup using VACUUM INTO.
 * The source database may stay open (WAL mode included) while the backup runs.
 */
export function createBackup({
  dbFile = resolveDbFile(),
  backupDir = resolveBackupDir(dbFile),
  now = new Date(),
  keep = resolveKeepCount(),
} = {}) {
  if (!fs.existsSync(dbFile)) {
    throw new Error(`Database file not found: ${dbFile}`)
  }

  fs.mkdirSync(backupDir, { recursive: true })
  const target = uniqueBackupPath(backupDir, now)

  try {
    const source = new DatabaseSync(dbFile, { readOnly: true })
    try {
      source.exec(`VACUUM INTO '${escapeSqliteString(target)}'`)
    } finally {
      source.close()
    }

    const integrity = verifyBackupFile(target)
    if (integrity !== 'ok') {
      throw new Error(`integrity check failed: ${integrity || 'unknown'}`)
    }
  } catch (err) {
    try {
      fs.rmSync(target, { force: true })
    } catch {
      // ignore cleanup failure
    }
    throw new Error(`Backup failed: ${err.message}`)
  }

  const removed = pruneBackups(backupDir, keep)
  const stat = fs.statSync(target)
  return {
    ok: true,
    file: target,
    name: path.basename(target),
    size: stat.size,
    dbFile,
    backupDir,
    keep,
    removed,
  }
}

function sameLocalDay(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

/**
 * Decides whether a scheduled backup should run now:
 * - no backup exists yet (first run / catch-up),
 * - the newest backup is older than BACKUP_INTERVAL_HOURS (default 24h),
 * - or it is past BACKUP_HOUR and there is no backup from today.
 */
export function isBackupDue(now, backups, { hour = DEFAULT_BACKUP_HOUR, intervalHours = DEFAULT_INTERVAL_HOURS } = {}) {
  if (!backups || backups.length === 0) return true
  const latest = backups[0]
  if (now.getTime() - latest.mtimeMs >= intervalHours * 60 * 60 * 1000) return true
  if (now.getHours() >= hour && !sameLocalDay(new Date(latest.mtimeMs), now)) return true
  return false
}

export function startBackupScheduler({ logger = console } = {}) {
  if (process.env.BACKUP_ENABLED === '0') {
    logger.log('[backup] automatic backups disabled (BACKUP_ENABLED=0)')
    return null
  }

  const dbFile = resolveDbFile()
  const backupDir = resolveBackupDir(dbFile)
  const hour = resolveBackupHour()
  const intervalHours = resolveIntervalHours()
  const keep = resolveKeepCount()
  let running = false

  const check = () => {
    if (running) return
    running = true
    try {
      const backups = listBackups(backupDir)
      const now = new Date()
      if (!isBackupDue(now, backups, { hour, intervalHours })) return
      const result = createBackup({ dbFile, backupDir, now, keep })
      const removedNote = result.removed.length ? `, removed ${result.removed.length} old` : ''
      logger.log(`[backup] sqlite backup created: ${result.file} (${result.size} bytes${removedNote})`)
    } catch (err) {
      logger.error(`[backup] ${err.message}`)
    } finally {
      running = false
    }
  }

  const startupTimer = setTimeout(check, STARTUP_DELAY_MS)
  startupTimer.unref?.()
  const timer = setInterval(check, CHECK_EVERY_MS)
  timer.unref?.()

  logger.log(
    `[backup] automatic backups enabled -> dir: ${backupDir} | daily at ${pad(hour)}:00 | keep: ${keep} | interval: ${intervalHours}h`,
  )

  return {
    check,
    stop() {
      clearTimeout(startupTimer)
      clearInterval(timer)
    },
  }
}
