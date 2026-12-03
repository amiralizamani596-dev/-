import fs from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'data')
const USERS_FILE = path.join(DATA_DIR, 'users.json')
const SALT_ROUNDS = 10

// Seeded on first run so the demo accounts keep working (password: 1234).
const DEMO_SEED = [
  { username: 'student', password: '1234', role: 'student', displayName: 'دانش‌آموز' },
  { username: 'teacher', password: '1234', role: 'teacher', displayName: 'دبیر' },
  { username: 'admin', password: '1234', role: 'admin', displayName: 'مدیر' },
]

/** @type {Array<{ id: string, username: string, usernameKey: string, passwordHash: string, role: string, displayName: string, createdAt: string }> | null} */
let users = null

function persist() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8')
  } catch (err) {
    console.error('[users] failed to persist users:', err.message)
  }
}

function seed() {
  users = DEMO_SEED.map((u, index) => ({
    id: `usr-demo-${index + 1}`,
    username: u.username,
    usernameKey: u.username.toLowerCase(),
    passwordHash: bcrypt.hashSync(u.password, SALT_ROUNDS),
    role: u.role,
    displayName: u.displayName,
    createdAt: new Date().toISOString(),
  }))
  persist()
  return users
}

function ensureLoaded() {
  if (users) return users
  try {
    const raw = fs.readFileSync(USERS_FILE, 'utf8')
    const parsed = JSON.parse(raw)
    if (Array.isArray(parsed) && parsed.length) {
      // Backfill usernameKey for older/edited files.
      users = parsed.map((u) => ({
        ...u,
        usernameKey: u.usernameKey || String(u.username || '').toLowerCase(),
      }))
      return users
    }
  } catch {
    // Missing/invalid file -> seed below.
  }
  return seed()
}

export function normalizeUsername(username) {
  return String(username || '').trim().toLowerCase()
}

export function findUser(username) {
  const key = normalizeUsername(username)
  if (!key) return null
  return ensureLoaded().find((u) => u.usernameKey === key) || null
}

// Used when the username is unknown so bcrypt still runs (no timing leak).
const DUMMY_HASH = '$2b$10$IrEXyjP3ACVrkkhS.kX3ROXjatGPrk8vPmgWkbS5EDaLRMyqn3PAy'

export async function verifyPassword(user, password) {
  return bcrypt.compare(String(password || ''), user?.passwordHash || DUMMY_HASH)
}

export async function registerUser({ username, password, role, displayName }) {
  const list = ensureLoaded()
  const trimmed = String(username || '').trim()
  const key = normalizeUsername(trimmed)

  if (list.some((u) => u.usernameKey === key)) {
    return { ok: false, reason: 'username_taken' }
  }

  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS)
  const user = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    username: trimmed,
    usernameKey: key,
    passwordHash,
    role,
    displayName: String(displayName || '').trim() || trimmed,
    createdAt: new Date().toISOString(),
  }

  list.push(user)
  persist()
  return { ok: true, user }
}

export function publicUser(user) {
  return { username: user.username, role: user.role, displayName: user.displayName }
}

export function usersFilePath() {
  return USERS_FILE
}
