import '../loadEnv.js'
import { createBackup, listBackups, resolveBackupDir } from '../backup.js'

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

if (process.argv.includes('--list')) {
  const backupDir = resolveBackupDir()
  const backups = listBackups(backupDir)
  if (backups.length === 0) {
    console.log(`No backups found in ${backupDir}`)
  } else {
    console.log(`Backups in ${backupDir} (${backups.length}):`)
    for (const backup of backups) {
      console.log(`  ${backup.name}  ${formatSize(backup.size)}  ${new Date(backup.mtimeMs).toLocaleString()}`)
    }
  }
  process.exit(0)
}

try {
  const result = createBackup()
  const removedNote = result.removed.length ? ` | removed old: ${result.removed.length}` : ''
  console.log(`Backup created: ${result.file}`)
  console.log(`Size: ${formatSize(result.size)} | keep: ${result.keep}${removedNote}`)
} catch (err) {
  console.error(err.message)
  process.exitCode = 1
}
