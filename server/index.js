import cors from 'cors'
import express from 'express'
import cookieParser from 'cookie-parser'
import {
  findUser,
  findUserById,
  verifyPassword,
  registerUser,
  publicUser,
  publicAdminUser,
  listUsers,
  createUser,
  updateUser,
  setUserPassword,
  deleteUser,
  countActiveAdmins,
  normalizeUsername,
  publicProfile,
  updateProfile,
  updateSettings,
} from './users.js'
import {
  createSession,
  getSessionById,
  deleteSession,
  revokeSessionsFor,
  cancelSessionsForUserChange,
  getStudentBootstrap,
  getTeacherBootstrap,
  getAdminBootstrap,
  submitHomework,
  markMessageRead,
  replyToMessage,
  saveAttendance,
  updateGrade,
  addGrade,
  addHomework,
  updateHomeworkStatus,
  deleteHomework,
  addStudent,
  updateStudent,
  deleteStudent,
  addClass,
  updateClass,
  deleteClass,
  addAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
  refreshReport,
} from './store.js'
import { DB_FILE } from './db.js'

const app = express()
const PORT = Number(process.env.PORT || 3001)
const SESSION_COOKIE = 'madreseyar_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 12 // 12 hours
const isProd = process.env.NODE_ENV === 'production'
const ROLES = ['student', 'teacher', 'admin']

app.disable('etag')
app.disable('x-powered-by')
app.use(cors({ origin: true, credentials: true }))
app.use(express.json())
app.use(cookieParser())
app.use('/api', (_req, res, next) => {
  res.set('Cache-Control', 'no-store')
  next()
})

// Lightweight request log (helps diagnose 401/404/500 in API mode).
app.use('/api', (req, res, next) => {
  const startedAt = Date.now()
  res.on('finish', () => {
    const session = getSession(req)
    const role = session ? ` role=${session.role}` : ''
    const ua = req.get('user-agent') || ''
    const client = ua.includes('OpenCode')
      ? 'opencode'
      : ua.includes('Electron')
        ? 'electron'
        : ua.includes('PowerShell')
          ? 'powershell'
          : ua.includes('Chrome')
            ? 'chrome'
            : 'other'
    const cookie = req.get('cookie') ? 'cookie=yes' : 'cookie=no'
    console.log(`[api] ${req.method} ${req.originalUrl} -> ${res.statusCode}${role} client=${client} ${cookie} ${Date.now() - startedAt}ms`)
  })
  next()
})

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: SESSION_TTL_MS,
  }
}

function getSession(req) {
  const id = req.cookies?.[SESSION_COOKIE]
  if (!id) return null
  return getSessionById(id)
}

function requireAuth(req, res) {
  const session = getSession(req)
  if (!session) {
    res.status(401).json({ ok: false, reason: 'unauthorized', message: 'نشست فعال پیدا نشد.' })
    return null
  }
  return session
}

function requireRole(req, res, role) {
  const session = requireAuth(req, res)
  if (!session) return null
  if (session.role !== role) {
    res.status(403).json({ ok: false, reason: 'forbidden', message: 'دسترسی به این بخش مجاز نیست.' })
    return null
  }
  return session
}

function sendResult(res, result, successStatus = 200) {
  if (!result?.ok) {
    return res.status(result?.status || 400).json({
      ok: false,
      reason: result?.reason || 'invalid_payload',
      message: result?.message || 'درخواست نامعتبر است.',
    })
  }
  const { ok: _ok, status: _status, ...payload } = result
  const body = { ok: true, ...payload }
  return res.status(successStatus).json(body)
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'madreseyar-server', time: new Date().toISOString(), storage: 'sqlite' })
})

app.post('/api/auth/login', async (req, res) => {
  const { role, username, password } = req.body || {}

  if (!role || !ROLES.includes(role)) {
    return res.status(400).json({ ok: false, reason: 'invalid_role', message: 'نقش نامعتبر است.' })
  }
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'نام کاربری یا رمز عبور نامعتبر است.' })
  }

  const user = findUser(username)
  // Always run bcrypt.compare so a wrong username does not leak via timing.
  const passwordMatches = await verifyPassword(user, password)
  const ok = Boolean(user) && user.role === role && passwordMatches

  if (!ok) {
    return res.status(401).json({ ok: false, reason: 'invalid_credentials', message: 'نام کاربری یا رمز عبور نادرست است.' })
  }
  if (user.active === false) {
    return res.status(403).json({ ok: false, reason: 'account_disabled', message: 'حساب کاربری شما غیرفعال شده است. با مدیر مدرسه تماس بگیرید.' })
  }

  const sessionId = createSession(user)
  res.cookie(SESSION_COOKIE, sessionId, cookieOptions())

  return res.json({
    ok: true,
    role,
    mode: 'api',
    user: publicUser(user),
  })
})

app.post('/api/auth/register', async (req, res) => {
  const { role, username, password, displayName } = req.body || {}

  if (!role || !ROLES.includes(role)) {
    return res.status(400).json({ ok: false, reason: 'invalid_role', message: 'نقش نامعتبر است.' })
  }
  if (role !== 'student') {
    return res.status(403).json({
      ok: false,
      reason: 'role_not_allowed',
      message: 'ثبت‌نام عمومی فقط برای دانش‌آموزان فعال است؛ حساب دبیر و مدیر را مدیر مدرسه می‌سازد.',
    })
  }
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'نام کاربری یا رمز عبور نامعتبر است.' })
  }

  const u = username.trim()
  if (u.length < 3) {
    return res.status(400).json({ ok: false, reason: 'username_too_short', message: 'نام کاربری باید حداقل ۳ نویسه باشد.' })
  }
  if (password.length < 4) {
    return res.status(400).json({ ok: false, reason: 'password_too_short', message: 'رمز عبور باید حداقل ۴ نویسه باشد.' })
  }

  const result = await registerUser({
    username: u,
    password,
    role,
    displayName: typeof displayName === 'string' ? displayName : '',
  })

  if (!result.ok) {
    return res.status(409).json({ ok: false, reason: 'username_taken', message: 'این نام کاربری قبلاً ثبت شده است.' })
  }

  const sessionId = createSession(result.user)
  res.cookie(SESSION_COOKIE, sessionId, cookieOptions())

  return res.status(201).json({
    ok: true,
    role,
    mode: 'api',
    user: publicUser(result.user),
  })
})

app.get('/api/auth/me', (req, res) => {
  const session = getSession(req)
  if (!session) {
    return res.status(401).json({ ok: false, reason: 'unauthorized', message: 'نشست فعال پیدا نشد.' })
  }
  return res.json({
    ok: true,
    role: session.role,
    mode: 'api',
    user: {
      username: session.username,
      role: session.role,
      displayName: session.displayName,
    },
  })
})

app.post('/api/auth/logout', (req, res) => {
  const session = getSession(req)
  if (session) deleteSession(session.id)
  res.clearCookie(SESSION_COOKIE, { ...cookieOptions(), maxAge: undefined })
  return res.json({ ok: true })
})

app.get('/api/portal/bootstrap', (req, res) => {
  const session = requireAuth(req, res)
  if (!session) return

  const user = findUser(session.username)
  if (!user || user.active === false) {
    deleteSession(session.id)
    return res.status(401).json({ ok: false, reason: 'unauthorized', message: 'نشست فعال پیدا نشد.' })
  }

  let data
  if (session.role === 'student') {
    data = getStudentBootstrap(user)
  } else if (session.role === 'teacher') {
    data = getTeacherBootstrap(user)
  } else if (session.role === 'admin') {
    const base = getAdminBootstrap(user)
    data = {
      ...base,
      users: listUsers(),
    }
  } else {
    return res.status(400).json({ ok: false, reason: 'invalid_role', message: 'نقش نامعتبر است.' })
  }

  return res.json({ ok: true, role: session.role, data })
})

// --- Profile & settings (all roles) ---
app.patch('/api/portal/profile', (req, res) => {
  const session = requireAuth(req, res)
  if (!session) return
  const result = updateProfile(session.username, req.body || {})
  if (!result.ok) {
    return res.status(result.reason === 'invalid_payload' ? 400 : 404).json({
      ok: false,
      reason: result.reason || 'invalid_payload',
      message: result.reason === 'invalid_payload' ? 'اطلاعات پروفایل نامعتبر است.' : 'کاربر پیدا نشد.',
    })
  }
  return res.json({ ok: true, profile: publicProfile(result.user) })
})

app.patch('/api/portal/settings', (req, res) => {
  const session = requireAuth(req, res)
  if (!session) return
  const result = updateSettings(session.username, req.body || {})
  if (!result.ok) return res.status(404).json({ ok: false, reason: 'not_found', message: 'کاربر پیدا نشد.' })
  return res.json({ ok: true, settings: result.settings })
})

// --- Student mutations ---
app.post('/api/portal/student/homework/:id/submit', (req, res) => {
  const session = requireRole(req, res, 'student')
  if (!session) return
  sendResult(res, submitHomework(session.username, req.params.id, req.body || {}))
})

app.patch('/api/portal/student/messages/:id/read', (req, res) => {
  const session = requireRole(req, res, 'student')
  if (!session) return
  sendResult(res, markMessageRead('student', session.username, req.params.id))
})

app.post('/api/portal/student/messages/:id/reply', (req, res) => {
  const session = requireRole(req, res, 'student')
  if (!session) return
  sendResult(res, replyToMessage('student', session.username, req.params.id, req.body?.body))
})

// --- Teacher mutations ---
app.put('/api/portal/teacher/attendance', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  const { className, date, students } = req.body || {}
  if (!Array.isArray(students)) {
    return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'لیست دانش‌آموزان نامعتبر است.' })
  }
  sendResult(res, saveAttendance({ className, date, students }))
})

app.patch('/api/portal/teacher/grades/:id', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  sendResult(res, updateGrade(req.params.id, { score: req.body?.score, outOf: req.body?.outOf }))
})

app.post('/api/portal/teacher/grades', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  const user = findUser(session.username) || { username: session.username, displayName: session.displayName }
  sendResult(res, addGrade(user, req.body || {}), 201)
})

app.post('/api/portal/teacher/homework', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  const { title, className, due, subject, note } = req.body || {}
  if (!title || !className || !due) {
    return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'عنوان، کلاس و موعد تحویل الزامی است.' })
  }
  const user = findUser(session.username) || { username: session.username, displayName: session.displayName }
  sendResult(res, addHomework(user, { title, className, due, subject, note }), 201)
})

app.patch('/api/portal/teacher/homework/:id', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  sendResult(res, updateHomeworkStatus(req.params.id, req.body?.status))
})

app.delete('/api/portal/teacher/homework/:id', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  sendResult(res, deleteHomework(req.params.id))
})

app.patch('/api/portal/teacher/messages/:id/read', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  sendResult(res, markMessageRead('teacher', session.username, req.params.id))
})

app.post('/api/portal/teacher/messages/:id/reply', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  sendResult(res, replyToMessage('teacher', session.username, req.params.id, req.body?.body))
})

// --- Admin mutations ---
app.post('/api/portal/admin/students', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  const { name, className, contact } = req.body || {}
  if (!name || !className) return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'نام و کلاس الزامی است.' })
  sendResult(res, addStudent({ name, className, contact }), 201)
})

app.patch('/api/portal/admin/students/:id', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  sendResult(res, updateStudent(req.params.id, req.body || {}))
})

app.delete('/api/portal/admin/students/:id', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  sendResult(res, deleteStudent(req.params.id))
})

app.post('/api/portal/admin/classes', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  const { name, grade, teacher } = req.body || {}
  if (!name) return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'نام کلاس الزامی است.' })
  sendResult(res, addClass({ name, grade, teacher }), 201)
})

app.patch('/api/portal/admin/classes/:id', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  sendResult(res, updateClass(req.params.id, req.body || {}))
})

app.delete('/api/portal/admin/classes/:id', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  sendResult(res, deleteClass(req.params.id))
})

app.post('/api/portal/admin/announcements', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  const { title, audience, body, status } = req.body || {}
  if (!title) return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'عنوان اعلان الزامی است.' })
  sendResult(res, addAnnouncement({ title, audience, body, status }), 201)
})

app.patch('/api/portal/admin/announcements/:id', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  sendResult(res, updateAnnouncement(req.params.id, req.body || {}))
})

app.delete('/api/portal/admin/announcements/:id', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  sendResult(res, deleteAnnouncement(req.params.id))
})

app.post('/api/portal/admin/reports/:id/refresh', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  sendResult(res, refreshReport(req.params.id))
})

// --- Admin user management ---
app.get('/api/portal/admin/users', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  return res.json({ ok: true, users: listUsers() })
})

app.post('/api/portal/admin/users', async (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  const { username, password, role, displayName, className } = req.body || {}

  if (!role || !ROLES.includes(role)) {
    return res.status(400).json({ ok: false, reason: 'invalid_role', message: 'نقش نامعتبر است.' })
  }
  if (typeof username !== 'string' || typeof password !== 'string') {
    return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'نام کاربری یا رمز عبور نامعتبر است.' })
  }

  const u = username.trim()
  if (u.length < 3) {
    return res.status(400).json({ ok: false, reason: 'username_too_short', message: 'نام کاربری باید حداقل ۳ نویسه باشد.' })
  }
  if (/\s/.test(u)) {
    return res.status(400).json({ ok: false, reason: 'invalid_username', message: 'نام کاربری نباید فاصله داشته باشد.' })
  }
  if (password.length < 4) {
    return res.status(400).json({ ok: false, reason: 'password_too_short', message: 'رمز عبور باید حداقل ۴ نویسه باشد.' })
  }

  const result = await createUser({
    username: u,
    password,
    role,
    displayName: typeof displayName === 'string' ? displayName : '',
    className: typeof className === 'string' ? className : '',
  })

  if (!result.ok) {
    return res.status(409).json({ ok: false, reason: 'username_taken', message: 'این نام کاربری قبلاً ثبت شده است.' })
  }

  return res.status(201).json({ ok: true, item: publicAdminUser(result.user) })
})

app.patch('/api/portal/admin/users/:id', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  const target = findUserById(req.params.id)
  if (!target) return res.status(404).json({ ok: false, reason: 'not_found', message: 'کاربر پیدا نشد.' })

  const isSelf = normalizeUsername(target.username) === normalizeUsername(session.username)
  const patch = {}

  if (req.body?.displayName !== undefined) {
    if (typeof req.body.displayName !== 'string' || !req.body.displayName.trim()) {
      return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'نام نمایشی الزامی است.' })
    }
    patch.displayName = req.body.displayName.trim()
  }
  if (req.body?.className !== undefined) {
    patch.className = typeof req.body.className === 'string' ? req.body.className : ''
  }
  if (req.body?.role !== undefined) {
    if (!ROLES.includes(req.body.role)) {
      return res.status(400).json({ ok: false, reason: 'invalid_role', message: 'نقش نامعتبر است.' })
    }
    patch.role = req.body.role
  }
  if (req.body?.active !== undefined) {
    patch.active = Boolean(req.body.active)
  }

  const wasActiveAdmin = target.role === 'admin' && target.active !== false
  const nextRole = patch.role ?? target.role
  const nextActive = patch.active ?? (target.active !== false)
  const staysActiveAdmin = nextRole === 'admin' && nextActive

  if (wasActiveAdmin && !staysActiveAdmin) {
    if (isSelf) {
      return res.status(400).json({ ok: false, reason: 'self_lockout', message: 'نمی‌توانید نقش مدیر یا وضعیت فعال حساب خودتان را تغییر دهید.' })
    }
    if (countActiveAdmins() <= 1) {
      return res.status(400).json({ ok: false, reason: 'last_admin', message: 'حداقل یک مدیر فعال باید در سامانه باقی بماند.' })
    }
  }

  const result = updateUser(target.id, patch)
  if (!result.ok) {
    return res.status(400).json({ ok: false, reason: result.reason || 'invalid_payload', message: 'به‌روزرسانی کاربر انجام نشد.' })
  }

  cancelSessionsForUserChange(target.username, result.user)

  return res.json({ ok: true, item: publicAdminUser(result.user) })
})

app.post('/api/portal/admin/users/:id/password', async (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  const target = findUserById(req.params.id)
  if (!target) return res.status(404).json({ ok: false, reason: 'not_found', message: 'کاربر پیدا نشد.' })

  const { password } = req.body || {}
  if (typeof password !== 'string' || password.length < 4) {
    return res.status(400).json({ ok: false, reason: 'password_too_short', message: 'رمز عبور باید حداقل ۴ نویسه باشد.' })
  }

  const result = await setUserPassword(target.id, password)
  if (!result.ok) return res.status(404).json({ ok: false, reason: 'not_found', message: 'کاربر پیدا نشد.' })

  revokeSessionsFor(target.username, { exceptSessionId: session.id })
  return res.json({ ok: true })
})

app.delete('/api/portal/admin/users/:id', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  const target = findUserById(req.params.id)
  if (!target) return res.status(404).json({ ok: false, reason: 'not_found', message: 'کاربر پیدا نشد.' })

  const isSelf = normalizeUsername(target.username) === normalizeUsername(session.username)
  if (isSelf) {
    return res.status(400).json({ ok: false, reason: 'self_delete', message: 'نمی‌توانید حساب کاربری خودتان را حذف کنید.' })
  }
  if (target.role === 'admin' && target.active !== false && countActiveAdmins() <= 1) {
    return res.status(400).json({ ok: false, reason: 'last_admin', message: 'حداقل یک مدیر فعال باید در سامانه باقی بماند.' })
  }

  deleteUser(target.id)
  revokeSessionsFor(target.username)
  return res.json({ ok: true, id: target.id })
})

app.use((req, res) => {
  res.status(404).json({ ok: false, reason: 'not_found', path: req.path })
})

app.listen(PORT, () => {
  console.log(`[madreseyar-server] listening on http://localhost:${PORT} (sqlite: ${DB_FILE})`)
})
