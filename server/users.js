import fs from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'data')
const USERS_FILE = path.join(DATA_DIR, 'users.json')
const SALT_ROUNDS = 10
export const VALID_ROLES = ['student', 'teacher', 'admin']

// Seeded on first run so the demo accounts keep working (password: 1234).
const DEMO_SEED = [
  { username: 'student', password: '1234', role: 'student', displayName: 'دانش‌آموز' },
  { username: 'teacher', password: '1234', role: 'teacher', displayName: 'دبیر' },
  { username: 'admin', password: '1234', role: 'admin', displayName: 'مدیر' },
]

/** @type {Array<{ id: string, username: string, usernameKey: string, passwordHash: string, role: string, displayName: string, active: boolean, createdAt: string }> | null} */
let users = null

function persist() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true })
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf8')
  } catch (err) {
    console.error('[users] failed to persist users:', err.message)
  }
}

function withDefaults(u) {
  return {
    ...u,
    usernameKey: u.usernameKey || String(u.username || '').toLowerCase(),
    active: u.active !== false,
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
    active: true,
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
      // Backfill usernameKey/active for older/edited files.
      users = parsed.map(withDefaults)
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

export function findUserById(id) {
  if (!id) return null
  return ensureLoaded().find((u) => u.id === id) || null
}

// Used when the username is unknown so bcrypt still runs (no timing leak).
const DUMMY_HASH = '$2b$10$IrEXyjP3ACVrkkhS.kX3ROXjatGPrk8vPmgWkbS5EDaLRMyqn3PAy'

export async function verifyPassword(user, password) {
  return bcrypt.compare(String(password || ''), user?.passwordHash || DUMMY_HASH)
}

export async function registerUser({ username, password, role, displayName, className }) {
  const list = ensureLoaded()
  const trimmed = String(username || '').trim()
  const key = normalizeUsername(trimmed)

  if (list.some((u) => u.usernameKey === key)) {
    return { ok: false, reason: 'username_taken' }
  }
  if (!VALID_ROLES.includes(role)) {
    return { ok: false, reason: 'invalid_role' }
  }

  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS)
  const user = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    username: trimmed,
    usernameKey: key,
    passwordHash,
    role,
    displayName: String(displayName || '').trim() || trimmed,
    className: String(className || '').trim(),
    active: true,
    createdAt: new Date().toISOString(),
  }

  list.push(user)
  persist()
  return { ok: true, user }
}

// Admin-side account creation shares the same rules/hash pipeline.
export const createUser = registerUser

export function listUsers() {
  return ensureLoaded().map(publicAdminUser)
}

export function countActiveAdmins() {
  return ensureLoaded().filter((u) => u.role === 'admin' && u.active !== false).length
}

export function updateUser(id, patch = {}) {
  const target = findUserById(id)
  if (!target) return { ok: false, reason: 'not_found' }

  if (patch.role !== undefined && !VALID_ROLES.includes(patch.role)) {
    return { ok: false, reason: 'invalid_role' }
  }

  if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
    target.displayName = patch.displayName.trim()
  }
  if (typeof patch.className === 'string') {
    target.className = patch.className.trim().slice(0, 80)
  }
  if (patch.role !== undefined) {
    target.role = patch.role
  }
  if (patch.active !== undefined) {
    target.active = Boolean(patch.active)
  }

  persist()
  return { ok: true, user: target }
}

export async function setUserPassword(id, password) {
  const target = findUserById(id)
  if (!target) return { ok: false, reason: 'not_found' }
  target.passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS)
  persist()
  return { ok: true, user: target }
}

export function deleteUser(id) {
  const list = ensureLoaded()
  const idx = list.findIndex((u) => u.id === id)
  if (idx < 0) return { ok: false, reason: 'not_found' }
  list.splice(idx, 1)
  persist()
  return { ok: true }
}

export function publicUser(user) {
  return { username: user.username, role: user.role, displayName: user.displayName }
}

export function publicAdminUser(user) {
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
    className: user.className || '',
    active: user.active !== false,
    createdAt: user.createdAt,
  }
}

export function usersFilePath() {
  return USERS_FILE
}
