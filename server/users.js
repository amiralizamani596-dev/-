import bcrypt from 'bcryptjs'
import { db, DB_FILE } from './db.js'
import { validateText, validatePhone, validateBoolean } from './validation.js'

const SALT_ROUNDS = 10
export const VALID_ROLES = ['student', 'teacher', 'admin', 'parent']

function parseSettings(raw) {
  try {
    const parsed = JSON.parse(raw || '{}')
    return {
      notifications: parsed.notifications !== false,
      summary: parsed.summary !== false,
    }
  } catch {
    return { notifications: true, summary: true }
  }
}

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
    phone: row.phone || '',
    settings: parseSettings(row.settings),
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

// Keep the students roster, grades and attendance linked to a student account.
// This is what makes a newly-created student account immediately visible to
// teachers and makes previously-entered grades show up in the student panel.
function linkStudentRecords(user) {
  const key = user.usernameKey
  if (!key) return
  let roster = db.prepare('SELECT * FROM students WHERE username = ?').get(key)
  if (!roster) {
    roster = db
      .prepare(
        `SELECT * FROM students
         WHERE username = '' AND name = ? AND (? = '' OR class_name = ?)
         ORDER BY CASE WHEN class_name = ? THEN 0 ELSE 1 END, seq ASC
         LIMIT 1`,
      )
      .get(user.displayName, user.className, user.className, user.className)
    if (roster) {
      db.prepare('UPDATE students SET username = ? WHERE id = ?').run(key, roster.id)
    } else {
      const id = `st-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
      db.prepare(
        `INSERT INTO students (id, name, class_name, average, status, contact, username)
         VALUES (?, ?, ?, '—', 'active', ?, ?)`,
      ).run(id, user.displayName, user.className || '', user.phone || '—', key)
      roster = db.prepare('SELECT * FROM students WHERE id = ?').get(id)
    }
  }

  // If the account had no class but the roster row does, adopt it.
  if (!user.className && roster.class_name) {
    db.prepare('UPDATE users SET class_name = ? WHERE username_key = ?').run(roster.class_name, key)
    user.className = roster.class_name
  }

  const className = user.className || roster.class_name || ''
  db.prepare('UPDATE students SET name = ?, class_name = ? WHERE id = ?').run(
    user.displayName,
    className,
    roster.id,
  )

  // Attach previously-unlinked grades/attendance rows that belong to this student.
  db.prepare(
    `UPDATE grades SET student_username = ?
     WHERE student_username = '' AND student_name = ? AND (? = '' OR class_name = ?)`,
  ).run(key, roster.name, className, className)
  db.prepare(
    `UPDATE attendance SET student_username = ?
     WHERE student_username = '' AND student_name = ? AND (? = '' OR class_name = ?)`,
  ).run(key, roster.name, className, className)
  // Any straight username matches should follow the current display name.
  db.prepare('UPDATE attendance SET student_name = ? WHERE student_username = ?').run(user.displayName, key)
  db.prepare('UPDATE grades SET student_name = ? WHERE student_username = ?').run(user.displayName, key)
}

function setParentLink(parentKey, childKey) {
  db.prepare('DELETE FROM parent_links WHERE parent_username = ?').run(parentKey)
  if (!childKey) return
  db.prepare(
    'INSERT OR IGNORE INTO parent_links (parent_username, student_username, created_at) VALUES (?, ?, ?)',
  ).run(parentKey, childKey, new Date().toISOString())
}

function validateParentChild(childUsername) {
  const childKey = normalizeUsername(childUsername)
  if (!childKey) return { ok: true, childKey: '' }
  const child = findUser(childKey)
  if (!child || child.role !== 'student') {
    return { ok: false, reason: 'invalid_child', message: 'دانش‌آموز انتخاب‌شده برای حساب ولی پیدا نشد.' }
  }
  return { ok: true, childKey }
}

export async function registerUser({ username, password, role, displayName, className, childUsername }) {
  const trimmed = String(username || '').trim()
  const key = normalizeUsername(trimmed)

  if (findUser(key)) {
    return { ok: false, reason: 'username_taken' }
  }
  if (!VALID_ROLES.includes(role)) {
    return { ok: false, reason: 'invalid_role' }
  }

  let childKey = ''
  if (role === 'parent') {
    const childCheck = validateParentChild(childUsername)
    if (!childCheck.ok) return childCheck
    childKey = childCheck.childKey
    if (childKey === key) {
      return { ok: false, reason: 'invalid_child', message: 'حساب ولی نمی‌تواند به خودش به‌عنوان فرزند متصل شود.' }
    }
  }

  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS)
  const user = {
    id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    username: trimmed,
    usernameKey: key,
    passwordHash,
    role,
    displayName: String(displayName || '').trim() || trimmed,
    className: role === 'parent' ? '' : String(className || '').trim().slice(0, 80),
    phone: '',
    settings: { notifications: true, summary: true },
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

  if (role === 'student') linkStudentRecords(user)
  if (role === 'parent') setParentLink(key, childKey)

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
  if (next.role === 'parent') {
    // Parents are linked to a child, not to a class.
    next.className = ''
  }

  let nextChildKey = ''
  if (next.role === 'parent' && patch.childUsername !== undefined) {
    const childCheck = validateParentChild(patch.childUsername)
    if (!childCheck.ok) return childCheck
    nextChildKey = childCheck.childKey
    if (nextChildKey && nextChildKey === target.usernameKey) {
      return { ok: false, reason: 'invalid_child', message: 'حساب ولی نمی‌تواند به خودش به‌عنوان فرزند متصل شود.' }
    }
  }

  db.prepare(`
    UPDATE users SET display_name = ?, class_name = ?, role = ?, active = ? WHERE id = ?
  `).run(next.displayName, next.className, next.role, next.active ? 1 : 0, target.id)

  const updated = { ...target, ...next }

  if (next.role === 'student') {
    linkStudentRecords(updated)
  } else {
    db.prepare("UPDATE students SET username = '' WHERE username = ?").run(target.usernameKey)
    // The person is no longer a student account; keep historical rows but unlink them.
    db.prepare("UPDATE attendance SET student_username = '' WHERE student_username = ?").run(target.usernameKey)
    db.prepare("UPDATE grades SET student_username = '' WHERE student_username = ?").run(target.usernameKey)
    // No longer a student: remove any parent links pointing at this account.
    db.prepare('DELETE FROM parent_links WHERE student_username = ?').run(target.usernameKey)
  }

  if (next.role === 'parent') {
    if (patch.childUsername !== undefined) setParentLink(target.usernameKey, next.role === 'parent' ? nextChildKey : '')
  } else {
    db.prepare('DELETE FROM parent_links WHERE parent_username = ?').run(target.usernameKey)
  }

  return { ok: true, user: updated }
}

export async function setUserPassword(id, password) {
  const target = findUserById(id)
  if (!target) return { ok: false, reason: 'not_found' }
  const passwordHash = await bcrypt.hash(String(password), SALT_ROUNDS)
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, target.id)
  return { ok: true, user: { ...target, passwordHash } }
}

export function deleteUser(id) {
  const target = findUserById(id)
  if (!target) return { ok: false, reason: 'not_found' }
  const key = target.usernameKey
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM users WHERE id = ?').run(target.id)
    db.prepare("UPDATE students SET username = '' WHERE username = ?").run(key)
    db.prepare("UPDATE attendance SET student_username = '' WHERE student_username = ?").run(key)
    db.prepare("UPDATE grades SET student_username = '' WHERE student_username = ?").run(key)
    db.prepare('DELETE FROM parent_links WHERE parent_username = ? OR student_username = ?').run(key, key)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  return { ok: true, user: target }
}

export function updateProfile(username, { displayName, phone } = {}) {
  const target = findUser(username)
  if (!target) return { ok: false, reason: 'not_found', message: 'کاربر پیدا نشد.' }

  let nextName = target.displayName
  if (displayName !== undefined) {
    const check = validateText(displayName, { label: 'نام نمایشی', min: 2, max: 80 })
    if (!check.ok) return check
    nextName = check.value
  }

  let nextPhone = target.phone
  if (phone !== undefined) {
    const check = validatePhone(phone, { label: 'شماره تماس' })
    if (!check.ok) return check
    nextPhone = check.value
  }

  db.prepare('UPDATE users SET display_name = ?, phone = ? WHERE id = ?').run(nextName, nextPhone, target.id)
  db.prepare('UPDATE sessions SET display_name = ? WHERE username = ?').run(nextName, target.username)

  if (target.role === 'student') {
    db.prepare('UPDATE students SET name = ? WHERE username = ?').run(nextName, target.usernameKey)
    db.prepare('UPDATE attendance SET student_name = ? WHERE student_username = ?').run(nextName, target.usernameKey)
    db.prepare('UPDATE grades SET student_name = ? WHERE student_username = ?').run(nextName, target.usernameKey)
  }
  db.prepare('UPDATE group_messages SET sender_name = ? WHERE sender = ?').run(nextName, target.usernameKey)

  return { ok: true, user: { ...target, displayName: nextName, phone: nextPhone } }
}

export function updateSettings(username, patch = {}) {
  const target = findUser(username)
  if (!target) return { ok: false, reason: 'not_found', message: 'کاربر پیدا نشد.' }

  if (patch.notifications !== undefined) {
    const check = validateBoolean(patch.notifications, { label: 'تنظیم اعلان‌ها' })
    if (!check.ok) return check
  }
  if (patch.summary !== undefined) {
    const check = validateBoolean(patch.summary, { label: 'تنظیم خلاصه' })
    if (!check.ok) return check
  }

  const next = {
    notifications: patch.notifications === undefined ? target.settings.notifications : patch.notifications,
    summary: patch.summary === undefined ? target.settings.summary : patch.summary,
  }
  db.prepare('UPDATE users SET settings = ? WHERE id = ?').run(JSON.stringify(next), target.id)
  return { ok: true, user: { ...target, settings: next }, settings: next }
}

export function publicUser(user) {
  return { username: user.username, role: user.role, displayName: user.displayName }
}

export function publicProfile(user) {
  const roleTitle =
    user.role === 'admin'
      ? 'مدیر'
      : user.role === 'teacher'
        ? 'دبیر'
        : user.role === 'parent'
          ? 'ولی'
          : 'دانش‌آموز'
  return {
    name: user.displayName,
    username: user.username,
    roleTitle,
    phone: user.phone || '—',
    className: user.className || '',
    org: user.role === 'student' ? user.className || '—' : roleTitle,
  }
}

function parentChildInfo(usernameKey) {
  if (!usernameKey) return { childUsername: '', childName: '' }
  const row = db
    .prepare(
      `SELECT u.username AS username, u.display_name AS display_name
       FROM parent_links pl
       JOIN users u ON u.username_key = pl.student_username
       WHERE pl.parent_username = ?
       ORDER BY pl.created_at ASC
       LIMIT 1`,
    )
    .get(usernameKey)
  return {
    childUsername: row?.username || '',
    childName: row?.display_name || '',
  }
}

export function publicAdminUser(user) {
  const child = user.role === 'parent' ? parentChildInfo(user.usernameKey || normalizeUsername(user.username)) : null
  return {
    id: user.id,
    username: user.username,
    role: user.role,
    displayName: user.displayName,
    className: user.className || '',
    childUsername: child?.childUsername || '',
    childName: child?.childName || '',
    active: user.active !== false,
    createdAt: user.createdAt,
  }
}

export function usersFilePath() {
  return DB_FILE
}
