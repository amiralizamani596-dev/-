import './loadEnv.js'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import cookieParser from 'cookie-parser'
import { startBackupScheduler } from './backup.js'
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
  getParentBootstrap,
  getTeacherAttendance,
  setAttendanceStatus,
  markAllAttendancePresent,
  getGroupChatOverview,
  getGroupChatMessages,
  sendGroupMessage,
  resolveGroupChatFile,
  markGroupChatRead,
  submitHomework,
  getHomeworkSubmissions,
  resolveHomeworkFile,
  deleteHomeworkFile,
  getChatOverview,
  getChatMessages,
  sendChatMessage,
  resolveChatFile,
  markChatRead,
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
  toFaDigits,
} from './store.js'
import { DB_FILE } from './db.js'
import {
  homeworkUpload,
  chatUpload,
  decodeOriginalName,
  isUploadError,
  uploadErrorMessage,
  UPLOAD_DIR,
} from './files.js'
import {
  validateUsername,
  validatePassword,
  validateText,
  validateBoolean,
  isPlainObject,
} from './validation.js'
import {
  checkLoginAllowed,
  recordLoginFailure,
  clearLoginFailures,
} from './rateLimit.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = Number(process.env.PORT || 3001)
const SESSION_COOKIE = 'madreseyar_session'
const SESSION_TTL_MS = 1000 * 60 * 60 * 12 // 12 hours
const isProd = process.env.NODE_ENV === 'production'
const ROLES = ['student', 'teacher', 'admin', 'parent']

// Vite build output. The backend serves it when present (single-server / hosted mode);
// `npm run dev` keeps using Vite directly and is unaffected.
const DIST_DIR = process.env.DIST_DIR ? path.resolve(process.env.DIST_DIR) : path.join(__dirname, '..', 'dist')
const DIST_INDEX = path.join(DIST_DIR, 'index.html')

function isApiPath(reqPath) {
  return reqPath === '/api' || reqPath.startsWith('/api/')
}

function normalizeOrigin(origin) {
  try {
    const url = new URL(String(origin).trim())
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null
    return url.origin
  } catch {
    return null
  }
}

const allowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => normalizeOrigin(origin))
    .filter(Boolean),
)

function isPrivateHost(hostname) {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(hostname) ||
    /^169\.254\./.test(hostname)
  )
}

function resolveAllowedOrigin(origin, req) {
  const normalized = normalizeOrigin(origin)
  if (!normalized) return null
  if (allowedOrigins.has(normalized)) return normalized

  const url = new URL(normalized)

  // Same-origin requests (for example when the backend serves the frontend itself).
  const host = req.headers.host
  if (host && url.host.toLowerCase() === String(host).toLowerCase()) return normalized

  // Outside production allow local/LAN origins so Vite dev server on localhost or LAN works.
  if (!isProd && isPrivateHost(url.hostname)) return normalized
  return null
}

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

app.disable('etag')
app.disable('x-powered-by')
// Behind a reverse proxy (nginx, etc.) set TRUST_PROXY=1 so req.ip is the real client IP.
if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1)

// Baseline security headers.
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), payment=(), usb=()')
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin')
  res.setHeader('Content-Security-Policy', CONTENT_SECURITY_POLICY)
  if (isProd) res.setHeader('Strict-Transport-Security', 'max-age=31536000')
  next()
})

app.use(express.json({ limit: '100kb' }))
app.use((req, res, next) => {
  if (req.body !== undefined && !isPlainObject(req.body)) {
    return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'ساختار درخواست نامعتبر است.' })
  }
  next()
})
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

// Restrict cross-origin browser requests to trusted origins only.
app.use((req, res, next) => {
  const origin = req.headers.origin
  res.setHeader('Vary', 'Origin')
  if (!origin) return next()

  const allowedOrigin = resolveAllowedOrigin(origin, req)
  if (!allowedOrigin) {
    return res.status(403).json({
      ok: false,
      reason: 'origin_not_allowed',
      message: 'درخواست از این مبدأ مجاز نیست.',
    })
  }

  res.setHeader('Access-Control-Allow-Origin', allowedOrigin)
  res.setHeader('Access-Control-Allow-Credentials', 'true')
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,PATCH,DELETE,OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Access-Control-Max-Age', '600')
    return res.status(204).end()
  }
  return next()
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

  const u = username.trim()
  if (!u || u.length > 64 || !password || password.length > 256) {
    return res.status(400).json({ ok: false, reason: 'invalid_payload', message: 'نام کاربری یا رمز عبور نامعتبر است.' })
  }

  const ip = req.ip || req.socket?.remoteAddress || 'unknown'
  const limit = checkLoginAllowed({ ip, username: u })
  if (limit.limited) {
    const minutes = Math.max(1, Math.ceil(limit.retryAfterSeconds / 60))
    res.set('Retry-After', String(limit.retryAfterSeconds))
    return res.status(429).json({
      ok: false,
      reason: 'too_many_attempts',
      message: `تعداد تلاش‌های ناموفق ورود بیش از حد مجاز است. لطفاً ${toFaDigits(minutes)} دقیقه دیگر دوباره تلاش کنید.`,
      retryAfter: limit.retryAfterSeconds,
    })
  }

  const user = findUser(u)
  // Always run bcrypt.compare so a wrong username does not leak via timing.
  const passwordMatches = await verifyPassword(user, password)
  const ok = Boolean(user) && user.role === role && passwordMatches

  if (!ok) {
    recordLoginFailure({ ip, username: u })
    return res.status(401).json({ ok: false, reason: 'invalid_credentials', message: 'نام کاربری یا رمز عبور نادرست است.' })
  }
  clearLoginFailures({ ip, username: u })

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

  const usernameCheck = validateUsername(username)
  if (!usernameCheck.ok) {
    return res.status(400).json({ ok: false, reason: usernameCheck.reason, message: usernameCheck.message })
  }
  const u = usernameCheck.value

  const passwordCheck = validatePassword(password, { username: u })
  if (!passwordCheck.ok) {
    return res.status(400).json({ ok: false, reason: passwordCheck.reason, message: passwordCheck.message })
  }

  const displayNameCheck = validateText(displayName, {
    label: 'نام نمایشی',
    min: 2,
    max: 80,
    required: false,
  })
  if (!displayNameCheck.ok) {
    return res.status(400).json({ ok: false, reason: displayNameCheck.reason, message: displayNameCheck.message })
  }

  const result = await registerUser({
    username: u,
    password,
    role,
    displayName: displayNameCheck.value,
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
  } else if (session.role === 'parent') {
    data = getParentBootstrap(user)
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
      message: result.message || (result.reason === 'invalid_payload' ? 'اطلاعات پروفایل نامعتبر است.' : 'کاربر پیدا نشد.'),
    })
  }
  return res.json({ ok: true, profile: publicProfile(result.user) })
})

app.patch('/api/portal/settings', (req, res) => {
  const session = requireAuth(req, res)
  if (!session) return
  const result = updateSettings(session.username, req.body || {})
  if (!result.ok) {
    return res.status(result.reason === 'not_found' ? 404 : 400).json({
      ok: false,
      reason: result.reason || 'invalid_payload',
      message: result.message || 'درخواست نامعتبر است.',
    })
  }
  return res.json({ ok: true, settings: result.settings })
})

// --- Student mutations ---
app.post('/api/portal/student/homework/:id/submit', homeworkUpload, (req, res) => {
  const session = requireRole(req, res, 'student')
  if (!session) return
  const files = Array.isArray(req.files)
    ? req.files.map((file) => ({
        originalName: decodeOriginalName(file.originalname),
        buffer: file.buffer,
      }))
    : []
  sendResult(res, submitHomework(session.username, req.params.id, { note: req.body?.note, files }))
})

// Authenticated download/view endpoint for homework attachments (PDF/images).
app.get('/api/portal/homework-files/:id', (req, res) => {
  const session = requireAuth(req, res)
  if (!session) return
  const user = findUser(session.username)
  if (!user || user.active === false) {
    return res.status(401).json({ ok: false, reason: 'unauthorized', message: 'نشست فعال پیدا نشد.' })
  }
  const result = resolveHomeworkFile(user, session.role, req.params.id)
  if (!result.ok) {
    return res.status(result.status || 404).json({
      ok: false,
      reason: result.reason || 'not_found',
      message: result.message || 'فایل پیدا نشد.',
    })
  }
  const file = result.file
  const filePath = path.join(UPLOAD_DIR, path.basename(String(file.stored_name || '')))
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ ok: false, reason: 'not_found', message: 'فایل روی سرور پیدا نشد.' })
  }
  const download = req.query.download === '1'
  const asciiFallback = String(file.original_name || 'file')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_')
  const encoded = encodeURIComponent(String(file.original_name || 'file'))
  res.setHeader('Content-Type', file.mime)
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`)
  return res.sendFile(filePath)
})

app.delete('/api/portal/homework-files/:id', (req, res) => {
  const session = requireAuth(req, res)
  if (!session) return
  const user = findUser(session.username)
  if (!user || user.active === false) {
    return res.status(401).json({ ok: false, reason: 'unauthorized', message: 'نشست فعال پیدا نشد.' })
  }
  sendResult(res, deleteHomeworkFile(user, session.role, req.params.id))
})

// Teacher view of who submitted a homework and their uploaded files.
app.get('/api/portal/teacher/homework/:id/submissions', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  sendResult(res, getHomeworkSubmissions(req.params.id))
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

// --- Parent read/reply on school messages ---
app.patch('/api/portal/parent/messages/:id/read', (req, res) => {
  const session = requireRole(req, res, 'parent')
  if (!session) return
  sendResult(res, markMessageRead('parent', session.username, req.params.id))
})

app.post('/api/portal/parent/messages/:id/reply', (req, res) => {
  const session = requireRole(req, res, 'parent')
  if (!session) return
  sendResult(res, replyToMessage('parent', session.username, req.params.id, req.body?.body))
})

// --- Teacher mutations ---
app.get('/api/portal/teacher/attendance', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  const className = req.query?.className || req.query?.class || ''
  const date = req.query?.date || ''
  sendResult(res, getTeacherAttendance({ className, date }))
})

app.post('/api/portal/teacher/attendance/all-present', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  const { className, date } = req.body || {}
  sendResult(res, markAllAttendancePresent({ className, date }))
})

app.patch('/api/portal/teacher/attendance/:id', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  const { status, className, date } = req.body || {}
  sendResult(res, setAttendanceStatus({ id: req.params.id, status, className, date }))
})

app.put('/api/portal/teacher/attendance', (req, res) => {
  const session = requireRole(req, res, 'teacher')
  if (!session) return
  const { className, date, students } = req.body || {}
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

// --- Direct 1:1 chat (all active roles) ---
function currentChatUser(req, res) {
  const session = requireAuth(req, res)
  if (!session) return null
  const user = findUser(session.username)
  if (!user || user.active === false) {
    res.status(401).json({ ok: false, reason: 'unauthorized', message: 'نشست فعال پیدا نشد.' })
    return null
  }
  return user
}

app.get('/api/portal/chat', (req, res) => {
  const user = currentChatUser(req, res)
  if (!user) return
  return res.json({ ok: true, contacts: getChatOverview(user) })
})

app.get('/api/portal/chat/:username/messages', (req, res) => {
  const user = currentChatUser(req, res)
  if (!user) return
  sendResult(res, getChatMessages(user, req.params.username))
})

app.post(
  '/api/portal/chat/:username/messages',
  (req, res, next) => {
    // Authenticate before parsing a potentially large upload.
    const user = currentChatUser(req, res)
    if (!user) return
    req.chatUser = user
    next()
  },
  chatUpload,
  (req, res) => {
    const file = req.file
      ? {
          originalName: decodeOriginalName(req.file.originalname),
          buffer: req.file.buffer,
        }
      : null
    sendResult(res, sendChatMessage(req.chatUser, req.params.username, { body: req.body?.body, file }), 201)
  },
)

// Authenticated view/download endpoint for chat images and videos.
// Only the two participants of the conversation can access each file.
app.get('/api/portal/chat-files/:id', (req, res) => {
  const user = currentChatUser(req, res)
  if (!user) return
  const result = resolveChatFile(user, req.params.id)
  if (!result.ok) {
    return res.status(result.status || 404).json({
      ok: false,
      reason: result.reason || 'not_found',
      message: result.message || 'فایل پیدا نشد.',
    })
  }
  const file = result.file
  const filePath = path.join(UPLOAD_DIR, path.basename(String(file.stored_name || '')))
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ ok: false, reason: 'not_found', message: 'فایل روی سرور پیدا نشد.' })
  }
  const download = req.query.download === '1'
  const asciiFallback = String(file.original_name || 'file')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_')
  const encoded = encodeURIComponent(String(file.original_name || 'file'))
  res.setHeader('Content-Type', file.mime)
  res.setHeader('Content-Disposition', `${download ? 'attachment' : 'inline'}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`)
  res.setHeader('Cache-Control', 'private, max-age=3600')
  return res.sendFile(filePath)
})

app.post('/api/portal/chat/:username/read', (req, res) => {
  const user = currentChatUser(req, res)
  if (!user) return
  sendResult(res, markChatRead(user, req.params.username, req.body?.lastSeq))
})

// --- Class group chat (teacher/admin: all classes, students: own class) ---
app.get('/api/portal/group-chat', (req, res) => {
  const user = currentChatUser(req, res)
  if (!user) return
  return res.json({ ok: true, groups: getGroupChatOverview(user) })
})

app.get('/api/portal/group-chat/:className/messages', (req, res) => {
  const user = currentChatUser(req, res)
  if (!user) return
  sendResult(res, getGroupChatMessages(user, req.params.className))
})

app.post(
  '/api/portal/group-chat/:className/messages',
  (req, res, next) => {
    const user = currentChatUser(req, res)
    if (!user) return
    req.chatUser = user
    next()
  },
  chatUpload,
  (req, res) => {
    const file = req.file
      ? {
          originalName: decodeOriginalName(req.file.originalname),
          buffer: req.file.buffer,
        }
      : null
    sendResult(
      res,
      sendGroupMessage(req.chatUser, req.params.className, {
        body: req.body?.body,
        category: req.body?.category,
        file,
      }),
      201,
    )
  },
)

app.post('/api/portal/group-chat/:className/read', (req, res) => {
  const user = currentChatUser(req, res)
  if (!user) return
  sendResult(res, markGroupChatRead(user, req.params.className, req.body?.lastSeq))
})

app.get('/api/portal/group-chat-files/:id', (req, res) => {
  const user = currentChatUser(req, res)
  if (!user) return
  const result = resolveGroupChatFile(user, req.params.id)
  if (!result.ok) {
    return res.status(result.status || 404).json({
      ok: false,
      reason: result.reason || 'not_found',
      message: result.message || 'فایل پیدا نشد.',
    })
  }
  const file = result.file
  const filePath = path.join(UPLOAD_DIR, path.basename(String(file.stored_name || '')))
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ ok: false, reason: 'not_found', message: 'فایل روی سرور پیدا نشد.' })
  }
  const download = req.query.download === '1'
  const asciiFallback = String(file.original_name || 'file')
    .replace(/[^\x20-\x7e]/g, '_')
    .replace(/["\\]/g, '_')
  const encoded = encodeURIComponent(String(file.original_name || 'file'))
  res.setHeader('Content-Type', file.mime)
  res.setHeader(
    'Content-Disposition',
    `${download ? 'attachment' : 'inline'}; filename="${asciiFallback}"; filename*=UTF-8''${encoded}`,
  )
  res.setHeader('Cache-Control', 'private, max-age=3600')
  return res.sendFile(filePath)
})

// --- Admin mutations ---
app.post('/api/portal/admin/students', (req, res) => {
  const session = requireRole(req, res, 'admin')
  if (!session) return
  const { name, className, contact } = req.body || {}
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
  const { username, password, role, displayName, className, childUsername } = req.body || {}

  if (!role || !ROLES.includes(role)) {
    return res.status(400).json({ ok: false, reason: 'invalid_role', message: 'نقش نامعتبر است.' })
  }

  const usernameCheck = validateUsername(username)
  if (!usernameCheck.ok) {
    return res.status(400).json({ ok: false, reason: usernameCheck.reason, message: usernameCheck.message })
  }
  const u = usernameCheck.value

  const passwordCheck = validatePassword(password, { username: u })
  if (!passwordCheck.ok) {
    return res.status(400).json({ ok: false, reason: passwordCheck.reason, message: passwordCheck.message })
  }

  const displayNameCheck = validateText(displayName, {
    label: 'نام نمایشی',
    min: 2,
    max: 80,
    required: false,
  })
  if (!displayNameCheck.ok) {
    return res.status(400).json({ ok: false, reason: displayNameCheck.reason, message: displayNameCheck.message })
  }

  const classNameCheck = validateText(className, {
    label: 'کلاس',
    max: 80,
    required: false,
  })
  if (!classNameCheck.ok) {
    return res.status(400).json({ ok: false, reason: classNameCheck.reason, message: classNameCheck.message })
  }

  const childCheck = validateText(childUsername, {
    label: 'نام کاربری دانش‌آموز',
    max: 64,
    required: false,
  })
  if (!childCheck.ok) {
    return res.status(400).json({ ok: false, reason: childCheck.reason, message: childCheck.message })
  }

  const result = await createUser({
    username: u,
    password,
    role,
    displayName: displayNameCheck.value,
    className: classNameCheck.value,
    childUsername: childCheck.value,
  })

  if (!result.ok) {
    if (result.reason === 'invalid_child') {
      return res.status(400).json({ ok: false, reason: result.reason, message: result.message })
    }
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
    const displayNameCheck = validateText(req.body.displayName, {
      label: 'نام نمایشی',
      min: 2,
      max: 80,
    })
    if (!displayNameCheck.ok) {
      return res.status(400).json({ ok: false, reason: displayNameCheck.reason, message: displayNameCheck.message })
    }
    patch.displayName = displayNameCheck.value
  }
  if (req.body?.className !== undefined) {
    const classNameCheck = validateText(req.body.className, {
      label: 'کلاس',
      max: 80,
      required: false,
    })
    if (!classNameCheck.ok) {
      return res.status(400).json({ ok: false, reason: classNameCheck.reason, message: classNameCheck.message })
    }
    patch.className = classNameCheck.value
  }
  if (req.body?.childUsername !== undefined) {
    const childCheck = validateText(req.body.childUsername, {
      label: 'نام کاربری دانش‌آموز',
      max: 64,
      required: false,
    })
    if (!childCheck.ok) {
      return res.status(400).json({ ok: false, reason: childCheck.reason, message: childCheck.message })
    }
    patch.childUsername = childCheck.value
  }
  if (req.body?.role !== undefined) {
    if (!ROLES.includes(req.body.role)) {
      return res.status(400).json({ ok: false, reason: 'invalid_role', message: 'نقش نامعتبر است.' })
    }
    patch.role = req.body.role
  }
  if (req.body?.active !== undefined) {
    const activeCheck = validateBoolean(req.body.active, { label: 'وضعیت فعال بودن' })
    if (!activeCheck.ok) {
      return res.status(400).json({ ok: false, reason: activeCheck.reason, message: activeCheck.message })
    }
    patch.active = activeCheck.value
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
    return res.status(400).json({
      ok: false,
      reason: result.reason || 'invalid_payload',
      message: result.message || 'به‌روزرسانی کاربر انجام نشد.',
    })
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
  const passwordCheck = validatePassword(password, { username: target.username })
  if (!passwordCheck.ok) {
    return res.status(400).json({ ok: false, reason: passwordCheck.reason, message: passwordCheck.message })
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

// --- Built frontend (single-server / hosted mode) ---
// Serves dist/ for non-API GET/HEAD requests with SPA fallback to index.html.
// API routes are registered above and /api is never handled here.
const distStatic = express.static(DIST_DIR, {
  index: false,
  fallthrough: true,
  setHeaders(res, filePath) {
    const normalized = filePath.replace(/\\/g, '/')
    res.setHeader(
      'Cache-Control',
      normalized.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
    )
  },
})

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next()
  if (isApiPath(req.path)) return next()
  distStatic(req, res, next)
})

app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next()
  if (isApiPath(req.path)) return next()
  // Missing files with an extension (e.g. /assets/old.js, /favicon.ico) fall through to 404.
  if (path.extname(req.path)) return next()
  if (!fs.existsSync(DIST_INDEX)) return next()
  res.setHeader('Cache-Control', 'no-cache')
  return res.sendFile(DIST_INDEX)
})

app.use((req, res) => {
  res.status(404).json({ ok: false, reason: 'not_found', path: req.path })
})

// Central JSON error handler (malformed JSON, oversized payload, unexpected errors).
app.use((err, _req, res, next) => {
  if (res.headersSent) return next(err)
  if (err?.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, reason: 'invalid_json', message: 'ساختار JSON درخواست نامعتبر است.' })
  }
  if (err?.type === 'entity.too.large') {
    return res.status(413).json({ ok: false, reason: 'payload_too_large', message: 'حجم درخواست بیش از حد مجاز است.' })
  }
  if (isUploadError(err)) {
    return res.status(err.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({
      ok: false,
      reason: err.code === 'LIMIT_FILE_SIZE' ? 'file_too_large' : 'invalid_upload',
      message: uploadErrorMessage(err),
    })
  }
  console.error('[server-error]', err)
  return res.status(500).json({ ok: false, reason: 'internal_error', message: 'خطای داخلی سرور.' })
})

app.listen(PORT, () => {
  console.log(`[madreseyar-server] listening on http://localhost:${PORT} (sqlite: ${DB_FILE})`)
  if (fs.existsSync(DIST_INDEX)) {
    console.log(`[madreseyar-server] serving frontend build from ${DIST_DIR}`)
  } else {
    console.log(`[madreseyar-server] frontend build not found at ${DIST_DIR} (run "npm run build" for single-server mode)`)
  }
  startBackupScheduler()
})
