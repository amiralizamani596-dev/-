import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

// Load server/.env when present. Variables already set in the process environment
// (for example by pm2, systemd, Docker or a test script) take precedence.
const envFile = path.join(path.dirname(fileURLToPath(import.meta.url)), '.env')

if (fs.existsSync(envFile) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envFile)
  } catch (err) {
    console.warn(`[env] could not load ${envFile}: ${err.message}`)
  }
}
