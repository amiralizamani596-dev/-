import bcrypt from 'bcryptjs'
import { db, DB_FILE } from './db.js'

const SALT_ROUNDS = 10
export const VALID_ROLES = ['student', 'teacher', 'admin']

function rowToUser(row) {
  if (!row) return null
  return {
    id: row.id,
    username: row.username,
    usernameKey: row.username_key,
    passwordHash: row.password_hash,
    role: row.role,
    displayName: row.display_name,
    className: row.class_name || '',
    active: row.active !== 0,
    createdAt: row.created_at,
  }
}

export function normalizeUsername(username) {
  return String(username || '').trim().toLowerCase()
}

export function findUser(username) {
  const key = normalizeUsername(username)
  if (!key) return null
  return rowToUser(db.prepare('SELECT * FROM users WHERE username_key = ?').get(key))
}

export function findUserById(id) {
  if (!id) return null
  return rowToUser(db.prepare('SELECT * FROM users WHERE id = ?').get(id))
}

// Used when the username is unknown so bcrypt still runs (no timing leak).
const DUMMY_HASH = '$2b$10$IrEXyjP3ACVrkkhS.kX3ROXjatGPrk8vPmgWkbS5EDaLRMyqn3PAy'

export async function verifyPassword(user, password) {
  return bcrypt.compare(String(password || ''), user?.passwordHash || DUMMY_HASH)
}

export async function registerUser({ username, password, role, displayName, className }) {
  const trimmed = String(username || '').trim()
  const key = normalizeUsername(trimmed)

  if (findUser(key)) {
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
    className: String(className || '').trim().slice(0, 80),
    active: true,
    createdAt: new Date().toISOString(),
  }

  db.prepare(`
    INSERT INTO users (id, username, username_key, password_hash, role, display_name, class_name, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `).run(
    user.id,
    user.username,
    user.usernameKey,
    user.passwordHash,
    user.role,
    user.displayName,
    user.className,
    user.createdAt,
  )

  return { ok: true, user }
}

// Admin-side account creation shares the same rules/hash pipeline.
export const createUser = registerUser

export function listUsers() {
  return db.prepare('SELECT * FROM users ORDER BY created_at ASC, rowid ASC').all().map(rowToUser).map(publicAdminUser)
}

export function countActiveAdmins() {
  const row = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin' AND active = 1").get()
  return Number(row?.count || 0)
}

export function updateUser(id, patch = {}) {
  const target = findUserById(id)
  if (!target) return { ok: false, reason: 'not_found' }

  if (patch.role !== undefined && !VALID_ROLES.includes(patch.role)) {
    return { ok: false, reason: 'invalid_role' }
  }

  const next = {
    displayName: target.displayName,
    className: target.className,
    role: target.role,
    active: target.active,
  }

  if (typeof patch.displayName === 'string' && patch.displayName.trim()) {
    next.displayName = patch.displayName.trim()
  }
  if (typeof patch.className === 'string') {
    next.className = patch.className.trim().slice(0, 80)
  }
  if (patch.role !== undefined) {
    next.role = patch.role
  }
  if (patch.active !== undefined) {
    next.active = Boolean(patch.active)
  }

  db.prepare(`
    UPDATE users SET display_name = ?, class_name = ?, role = ?, active = ? WHERE id = ?
  `).run(next.displayName, next.className, next.role, next.active ? 1 : 0, target.id)

  return { ok: true, user: { ...target, ...next } }
}

export async function setUserPassword(id, password) {
  const target = findUserById(id)
  if (!target) return { ok: false, reason: 'not_found' }
  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS)
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, target.id)
  return { ok: true, user: { ...target, passwordHash } }
}

export function deleteUser(id) {
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(id)
  if (result.changes === 0) return { ok: false, reason: 'not_found' }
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
  return DB_FILE
}
