import crypto from 'node:crypto'
import { db, deliverAnnouncement, rolesForAudience, getMeta, setMeta, getWeeklySchedule } from './db.js'
import { findUser, normalizeUsername, publicProfile } from './users.js'
import { validateText, validatePhone } from './validation.js'
import {
  MAX_HOMEWORK_FILES,
  MAX_HOMEWORK_FILE_SIZE,
  MAX_CHAT_IMAGE_SIZE,
  MAX_CHAT_MEDIA_SIZE,
  detectAllowedMime,
  detectChatMediaMime,
  saveHomeworkBuffer,
  saveChatBuffer,
  deleteStoredFile,
} from './files.js'

const SESSION_TTL_MS = 1000 * 60 * 60 * 12 // 12 hours
const ALLOWED_ATTENDANCE = new Set(['present', 'absent', 'late'])
const STUDENT_STATUSES = new Set(['active', 'leave', 'transferred'])
const HOMEWORK_STATUSES = ['active', 'review', 'closed']
const FA_DIGITS = '۰۱۲۳۴۵۶۷۸۹'

function uid(prefix) {
  return `${prefix}-${crypto.randomBytes(6).toString('hex')}`
}

export function toFaDigits(value) {
  return String(value).replace(/\d/g, (d) => FA_DIGITS[Number(d)])
}

function nowFaDate() {
  return new Date().toLocaleDateString('fa-IR-u-nu-latn')
}

function faDateFromIso(iso) {
  try {
    return new Date(iso).toLocaleDateString('fa-IR-u-nu-latn')
  } catch {
    return String(iso || '').slice(0, 10)
  }
}

function normalizeDigitsText(value) {
  return String(value ?? '')
    .replace(/[۰-۹]/g, (d) => FA_DIGITS.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/،/g, '.')
    .replace(/,/g, '.')
    .trim()
}

function parseScore(score, outOf) {
  const normalized = normalizeDigitsText(score)
  if (!normalized || normalized === '-' || normalized === '—') return null
  const n = Number(normalized)
  if (Number.isNaN(n)) return null
  if (!outOf || outOf <= 0) return null
  return n
}

function validateScoreInput(score, outOf) {
  const raw = String(score ?? '').trim()
  const outNum = Number(outOf)
  if (!raw) return { ok: false, message: 'نمره الزامی است.' }
  if (![5, 10, 20].includes(outNum)) return { ok: false, message: 'مقیاس نمره نامعتبر است.' }
  const normalized = normalizeDigitsText(raw)
  const n = Number(normalized)
  if (!normalized || Number.isNaN(n) || n < 0 || n > outNum) {
    return { ok: false, message: `نمره باید بین ۰ تا ${outNum} باشد.` }
  }
  return { ok: true, scoreText: normalized, outNum }
}

function gradeStatus(score, outOf) {
  const n = parseScore(score, outOf)
  if (n === null) return 'ثبت نشده'
  const pct = (n / outOf) * 100
  if (pct >= 90) return 'عالی'
  if (pct >= 75) return 'خوب'
  if (pct >= 50) return 'قابل قبول'
  return 'نیاز به تلاش'
}

// --- Sessions (persisted in SQLite) ---

export function createSession(user) {
  const id = crypto.randomBytes(24).toString('hex')
  const now = Date.now()
  db.prepare(`
    INSERT INTO sessions (id, username, role, display_name, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(id, user.username, user.role, user.displayName, now, now + SESSION_TTL_MS)
  return id
}

export function getSessionById(id) {
  if (!id) return null
  const row = db.prepare('SELECT * FROM sessions WHERE id = ?').get(id)
  if (!row) return null
  if (Date.now() > row.expires_at) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(id)
    return null
  }
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    displayName: row.display_name,
    createdAt: row.created_at,
  }
}

export function deleteSession(id) {
  if (!id) return
  db.prepare('DELETE FROM sessions WHERE id = ?').run(id)
}

export function revokeSessionsFor(username, { exceptSessionId } = {}) {
  const key = normalizeUsername(username)
  if (!key) return
  const rows = db.prepare('SELECT id, username FROM sessions').all()
  const remove = db.prepare('DELETE FROM sessions WHERE id = ?')
  for (const row of rows) {
    if (normalizeUsername(row.username) === key && row.id !== exceptSessionId) remove.run(row.id)
  }
}

export function cancelSessionsForUserChange(username, user) {
  const key = normalizeUsername(username)
  const rows = db.prepare('SELECT id, username, role FROM sessions').all()
  for (const row of rows) {
    if (normalizeUsername(row.username) !== key) continue
    if (user.active === false || row.role !== user.role) {
      deleteSession(row.id)
    } else {
      db.prepare('UPDATE sessions SET display_name = ? WHERE id = ?').run(user.displayName, row.id)
    }
  }
}

// --- Shared read helpers ---

function mapHomeworkFile(row) {
  return {
    id: row.id,
    name: row.original_name,
    mime: row.mime,
    size: row.size,
    uploadedAt: row.created_at,
    url: `/api/portal/homework-files/${row.id}`,
  }
}

function homeworkFilesFor(homeworkId, usernameKey) {
  return db
    .prepare('SELECT * FROM homework_files WHERE homework_id = ? AND username = ? ORDER BY created_at ASC, rowid ASC')
    .all(homeworkId, usernameKey)
    .map(mapHomeworkFile)
}

function mapStudentHomework(row, submission, usernameKey = '') {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject || 'تکلیف',
    due: row.due,
    status: submission?.status || 'pending',
    teacher: row.teacher_name || 'دبیر',
    note: submission?.note || row.note || '',
    submissionNote: submission?.note || '',
    attachments: homeworkFilesFor(row.id, usernameKey),
  }
}

function submissionCountsFor(homework) {
  const submittedRow = db
    .prepare("SELECT COUNT(*) AS count FROM homework_submissions WHERE homework_id = ? AND status IN ('submitted', 'late')")
    .get(homework.id)
  const submitted = Number(submittedRow?.count || 0)
  const classRow = db.prepare('SELECT students FROM classes WHERE name = ?').get(homework.class_name)
  let total = Number(classRow?.students || 0)
  if (!total) {
    const roster = db.prepare('SELECT COUNT(*) AS count FROM students WHERE class_name = ?').get(homework.class_name)
    total = Number(roster?.count || 0)
  }
  return `${toFaDigits(submitted)}/${toFaDigits(total)}`
}

function mapTeacherHomework(row) {
  return {
    id: row.id,
    title: row.title,
    className: row.class_name,
    due: row.due,
    status: row.status,
    submissions: submissionCountsFor(row),
  }
}

function mapMessage(row, username) {
  const read = Boolean(
    db.prepare('SELECT 1 AS ok FROM message_reads WHERE message_id = ? AND username = ?').get(row.id, username),
  )
  const replies = db
    .prepare('SELECT id, author_name, body, created_at FROM message_replies WHERE message_id = ? ORDER BY created_at ASC, rowid ASC')
    .all(row.id)
    .map((reply) => ({
      id: reply.id,
      author: reply.author_name,
      body: reply.body,
      date: faDateFromIso(reply.created_at),
    }))
  return {
    id: row.id,
    title: row.title,
    from: row.from_label,
    date: row.date,
    body: row.body,
    read,
    replies,
  }
}

function getMessagesFor(role, username) {
  const rows = db
    .prepare(
      "SELECT * FROM messages WHERE recipient_role = ? AND (recipient_username = '' OR recipient_username = ?) ORDER BY seq DESC",
    )
    .all(role, username)
  return rows.map((row) => mapMessage(row, username))
}

function mapStudentGrade(row) {
  const score = parseScore(row.score, row.out_of)
  return {
    id: row.id,
    subject: row.subject || 'درس',
    assessment: row.assessment,
    date: row.date,
    score: score === null ? row.score : score,
    outOf: row.out_of,
    status: gradeStatus(row.score, row.out_of),
  }
}

function mapTeacherGrade(row) {
  return {
    id: row.id,
    student: row.student_name,
    className: row.class_name,
    subject: row.subject || '',
    assessment: row.assessment,
    date: row.date,
    score: row.score,
    outOf: row.out_of,
  }
}

function ensureAttendanceRows(className, date) {
  const roster = db.prepare('SELECT * FROM students WHERE class_name = ? ORDER BY seq ASC').all(className)
  const maxSortRow = db.prepare('SELECT COALESCE(MAX(sort), -1) AS maxSort FROM attendance').get()
  let sort = Number(maxSortRow?.maxSort ?? -1) + 1
  const findRow = db.prepare(
    `SELECT * FROM attendance
     WHERE class_name = ? AND date = ?
       AND ((? <> '' AND student_username = ?) OR student_name = ?)
     LIMIT 1`,
  )
  const insert = db.prepare(
    `INSERT INTO attendance (id, class_name, date, student_name, student_username, status, sort)
     VALUES (?, ?, ?, ?, ?, 'present', ?)`,
  )
  const fillUsername = db.prepare(
    "UPDATE attendance SET student_username = ? WHERE id = ? AND student_username = ''",
  )
  for (const student of roster) {
    const key = student.username || ''
    const existing = findRow.get(className, date, key, key, student.name)
    if (existing) {
      if (key && !existing.student_username) fillUsername.run(key, existing.id)
      continue
    }
    insert.run(uid('att'), className, date, student.name, key, sort)
    sort += 1
  }
}

function listClassNames() {
  const names = []
  const seen = new Set()
  const add = (value) => {
    const name = String(value || '').trim()
    if (!name || seen.has(name)) return
    seen.add(name)
    names.push(name)
  }
  for (const row of db.prepare('SELECT name FROM classes ORDER BY seq ASC').all()) add(row.name)
  for (const row of db.prepare("SELECT DISTINCT class_name FROM students WHERE class_name <> '' ORDER BY class_name ASC").all()) {
    add(row.class_name)
  }
  for (const row of db
    .prepare("SELECT DISTINCT class_name FROM users WHERE role = 'student' AND class_name <> ''")
    .all()) {
    add(row.class_name)
  }
  return names
}

function attendanceHistoryFor(row) {
  const params = []
  let where = ''
  if (row.student_username) {
    where = `(LOWER(student_username) = ? OR (student_username = '' AND student_name = ? AND class_name = ?))`
    params.push(normalizeUsername(row.student_username), row.student_name, row.class_name)
  } else {
    where = `(student_username = '' AND student_name = ? AND class_name = ?)`
    params.push(row.student_name, row.class_name)
  }
  const rows = db.prepare(`SELECT date, status FROM attendance WHERE ${where} ORDER BY rowid DESC`).all(...params)
  const counts = { present: 0, late: 0, absent: 0, total: rows.length }
  for (const r of rows) {
    if (counts[r.status] !== undefined) counts[r.status] += 1
  }
  return {
    ...counts,
    recent: rows.slice(0, 6).map((r) => ({ date: r.date, status: r.status })),
  }
}

function resolveAttendanceSelection(className, date) {
  const classes = listClassNames()
  const wantedClass = String(className || '').trim()
  const metaClass = String(getMeta('attendance.className', '') || '').trim()
  let selectedClass = wantedClass || metaClass || classes[0] || ''
  if (classes.length && !classes.includes(selectedClass)) {
    selectedClass = classes.includes(metaClass) ? metaClass : classes[0]
  }
  const wantedDate = String(date || '').trim()
  return { classes, className: selectedClass, date: wantedDate || nowFaDate() }
}

function teacherAttendanceDataFor(className, date) {
  ensureAttendanceRows(className, date)
  const rows = db
    .prepare('SELECT * FROM attendance WHERE class_name = ? AND date = ? ORDER BY sort ASC, rowid ASC')
    .all(className, date)
  return {
    className,
    date,
    students: rows.map((row) => ({
      id: row.id,
      name: row.student_name,
      username: row.student_username || '',
      status: row.status,
      history: attendanceHistoryFor(row),
    })),
  }
}

export function getTeacherAttendance({ className, date } = {}) {
  const sel = resolveAttendanceSelection(className, date)
  const data = teacherAttendanceDataFor(sel.className, sel.date)
  return { ok: true, classes: sel.classes, ...data }
}

export function setAttendanceStatus({ id, status, className, date } = {}) {
  if (typeof id !== 'string' || !id || id.length > 100 || !ALLOWED_ATTENDANCE.has(status)) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'اطلاعات حضور و غیاب نامعتبر است.' }
  }
  const sel = resolveAttendanceSelection(className, date)
  if (!sel.className) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'کلاسی برای ثبت حضور و غیاب پیدا نشد.' }
  }
  ensureAttendanceRows(sel.className, sel.date)
  const row = db
    .prepare('SELECT * FROM attendance WHERE id = ? AND class_name = ? AND date = ?')
    .get(id, sel.className, sel.date)
  if (!row) {
    return { ok: false, status: 404, reason: 'not_found', message: 'دانش‌آموز در این جلسه پیدا نشد.' }
  }
  db.prepare('UPDATE attendance SET status = ? WHERE id = ?').run(status, row.id)
  setMeta('attendance.className', sel.className)
  setMeta('attendance.date', sel.date)
  const data = teacherAttendanceDataFor(sel.className, sel.date)
  return {
    ok: true,
    item: { id: row.id, status },
    attendance: { classes: sel.classes, ...data },
  }
}

export function markAllAttendancePresent({ className, date } = {}) {
  const sel = resolveAttendanceSelection(className, date)
  if (!sel.className) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'کلاسی برای ثبت حضور و غیاب پیدا نشد.' }
  }
  ensureAttendanceRows(sel.className, sel.date)
  db.prepare("UPDATE attendance SET status = 'present' WHERE class_name = ? AND date = ?").run(
    sel.className,
    sel.date,
  )
  setMeta('attendance.className', sel.className)
  setMeta('attendance.date', sel.date)
  const data = teacherAttendanceDataFor(sel.className, sel.date)
  return { ok: true, attendance: { classes: sel.classes, ...data } }
}

function studentNamesFor(user) {
  const key = normalizeUsername(user.username)
  const linked = db.prepare('SELECT name FROM students WHERE username = ? LIMIT 1').get(key)
  const names = new Set()
  if (user.displayName) names.add(user.displayName)
  if (linked?.name) names.add(linked.name)
  return [...names]
}

function studentAttendanceFor(user) {
  const key = normalizeUsername(user.username)
  const names = studentNamesFor(user)
  const params = [key]
  let nameClause = ''
  if (names.length) {
    nameClause = ` OR (student_username = '' AND student_name IN (${names.map(() => '?').join(',')}))`
    params.push(...names)
  }
  const rows = db
    .prepare(`SELECT * FROM attendance WHERE LOWER(student_username) = ?${nameClause} ORDER BY date DESC, sort ASC`)
    .all(...params)
  return rows.map((row) => ({
    id: row.id,
    date: row.date,
    className: row.class_name,
    status: row.status,
  }))
}

function studentGradeRowsFor(user) {
  const key = normalizeUsername(user.username)
  const names = studentNamesFor(user)
  const params = [key]
  let nameClause = ''
  if (names.length) {
    nameClause = ` OR (student_username = '' AND student_name IN (${names.map(() => '?').join(',')}))`
    params.push(...names)
  }
  return db
    .prepare(`SELECT * FROM grades WHERE LOWER(student_username) = ?${nameClause} ORDER BY seq DESC`)
    .all(...params)
}

function mapAnnouncement(row) {
  return {
    id: row.id,
    title: row.title,
    audience: row.audience,
    date: row.date,
    status: row.status,
    body: row.body,
  }
}

function mapStudent(row) {
  return {
    id: row.id,
    name: row.name,
    className: row.class_name,
    average: row.average,
    status: row.status,
    contact: row.contact,
    username: row.username || '',
  }
}

function mapClass(row) {
  return {
    id: row.id,
    name: row.name,
    grade: row.grade,
    teacher: row.teacher,
    students: row.students,
    schedule: row.schedule,
    status: row.status,
  }
}

// Reports are derived from live database rows instead of static sample text.
function computeAdminReports() {
  const attendanceRows = db.prepare('SELECT status FROM attendance').all()
  const attendanceTotals = { present: 0, late: 0, absent: 0 }
  for (const row of attendanceRows) {
    if (attendanceTotals[row.status] !== undefined) attendanceTotals[row.status] += 1
  }
  const attendanceCount = attendanceRows.length
  const attendancePct = attendanceCount
    ? Math.round(((attendanceTotals.present + attendanceTotals.late) / attendanceCount) * 100)
    : 0

  const gradeRows = db.prepare('SELECT score, out_of FROM grades').all()
  let gradeSum = 0
  let gradedCount = 0
  for (const row of gradeRows) {
    const score = parseScore(row.score, row.out_of)
    if (score === null) continue
    gradeSum += (score / Number(row.out_of)) * 20
    gradedCount += 1
  }
  const gradeAverage = gradedCount ? (gradeSum / gradedCount).toFixed(1) : '—'

  const homeworkRows = db.prepare('SELECT status FROM homework').all()
  const homeworkCounts = { active: 0, review: 0, closed: 0 }
  for (const row of homeworkRows) {
    if (homeworkCounts[row.status] !== undefined) homeworkCounts[row.status] += 1
  }
  const submissionsCount = Number(db.prepare('SELECT COUNT(*) AS count FROM homework_submissions').get()?.count || 0)
  const generatedDate = nowFaDate()

  return [
    {
      id: 'rp-attendance',
      title: 'گزارش حضور و غیاب',
      type: 'حضور و غیاب',
      period: `تا ${generatedDate}`,
      status: 'ready',
      summary: `کل رکوردها: ${toFaDigits(attendanceCount)} • حاضر: ${toFaDigits(attendanceTotals.present)} • تأخیر: ${toFaDigits(attendanceTotals.late)} • غایب: ${toFaDigits(attendanceTotals.absent)} • درصد حضور: ${toFaDigits(attendancePct)}٪`,
    },
    {
      id: 'rp-grades',
      title: 'گزارش عملکرد تحصیلی',
      type: 'عملکرد تحصیلی',
      period: `تا ${generatedDate}`,
      status: 'ready',
      summary: `تعداد نمرات ثبت‌شده: ${toFaDigits(gradedCount)} • میانگین کل (از ۲۰): ${gradeAverage === '—' ? '—' : toFaDigits(gradeAverage)}`,
    },
    {
      id: 'rp-homework',
      title: 'گزارش تکالیف و ارسال‌ها',
      type: 'فعالیت آموزشی',
      period: `تا ${generatedDate}`,
      status: 'ready',
      summary: `تکالیف فعال: ${toFaDigits(homeworkCounts.active)} • در حال بررسی: ${toFaDigits(homeworkCounts.review)} • بسته: ${toFaDigits(homeworkCounts.closed)} • ارسال‌های ثبت‌شده: ${toFaDigits(submissionsCount)}`,
    },
  ]
}

// --- Bootstrap per role ---

export function getStudentBootstrap(user) {
  const className = String(user.className || '').trim()
  const usernameKey = user.usernameKey || normalizeUsername(user.username)
  const homeworkRows = className
    ? db.prepare('SELECT * FROM homework WHERE class_name = ? ORDER BY seq DESC').all(className)
    : db.prepare('SELECT * FROM homework ORDER BY seq DESC').all()
  const getSubmission = db.prepare('SELECT * FROM homework_submissions WHERE homework_id = ? AND username = ?')
  const homework = homeworkRows.map((row) =>
    mapStudentHomework(row, getSubmission.get(row.id, usernameKey), usernameKey),
  )

  return {
    profile: { ...publicProfile(user), className: className || '—' },
    settings: user.settings,
    schedule: getWeeklySchedule(),
    homework,
    grades: studentGradeRowsFor(user).map(mapStudentGrade),
    attendance: studentAttendanceFor(user),
    messages: getMessagesFor('student', user.username),
    chat: getChatOverview(user),
    groupChat: getGroupChatOverview(user),
  }
}

export function getTeacherBootstrap(user) {
  const attendance = getTeacherAttendance()
  return {
    profile: { ...publicProfile(user), lesson: '' },
    settings: user.settings,
    schedule: getWeeklySchedule(),
    students: db.prepare('SELECT * FROM students ORDER BY seq DESC').all().map(mapStudent),
    attendance: {
      classes: attendance.classes,
      className: attendance.className,
      date: attendance.date,
      students: attendance.students,
    },
    grades: db.prepare('SELECT * FROM grades ORDER BY seq ASC').all().map(mapTeacherGrade),
    homework: db.prepare('SELECT * FROM homework ORDER BY seq DESC').all().map(mapTeacherHomework),
    messages: getMessagesFor('teacher', user.username),
    chat: getChatOverview(user),
    groupChat: getGroupChatOverview(user),
  }
}

export function getAdminBootstrap(user) {
  return {
    profile: { ...publicProfile(user) },
    settings: user.settings,
    schedule: getWeeklySchedule(),
    students: db.prepare('SELECT * FROM students ORDER BY seq DESC').all().map(mapStudent),
    classes: db.prepare('SELECT * FROM classes ORDER BY seq DESC').all().map(mapClass),
    announcements: db.prepare('SELECT * FROM announcements ORDER BY seq DESC').all().map(mapAnnouncement),
    reports: computeAdminReports(),
    chat: getChatOverview(user),
    groupChat: getGroupChatOverview(user),
  }
}

function parentLinkedStudents(user) {
  const parentKey = normalizeUsername(user?.usernameKey || user?.username)
  if (!parentKey) return []
  const rows = db
    .prepare(
      `SELECT u.username_key AS username_key
       FROM parent_links pl
       JOIN users u ON u.username_key = pl.student_username
       WHERE pl.parent_username = ? AND u.role = 'student' AND u.active = 1
       ORDER BY pl.created_at ASC, u.rowid ASC`,
    )
    .all(parentKey)
  return rows.map((row) => findUser(row.username_key)).filter(Boolean)
}

export function getParentBootstrap(user) {
  const linked = parentLinkedStudents(user)
  const children = linked.map((child) => {
    const childKey = child.usernameKey || normalizeUsername(child.username)
    const className = String(child.className || '').trim()
    const homeworkRows = className
      ? db.prepare('SELECT * FROM homework WHERE class_name = ? ORDER BY seq DESC').all(className)
      : db.prepare('SELECT * FROM homework ORDER BY seq DESC').all()
    const getSubmission = db.prepare('SELECT * FROM homework_submissions WHERE homework_id = ? AND username = ?')
    const roster = db.prepare('SELECT name FROM students WHERE username = ? LIMIT 1').get(childKey)
    const childName = child.displayName || roster?.name || child.username
    return {
      username: child.username,
      name: childName,
      className: className || '—',
      homework: homeworkRows.map((row) =>
        mapStudentHomework(row, getSubmission.get(row.id, childKey), childKey),
      ),
      grades: studentGradeRowsFor(child).map(mapStudentGrade),
      attendance: studentAttendanceFor(child),
    }
  })
  const childNames = children.map((child) => child.name).join('، ')
  return {
    profile: {
      ...publicProfile(user),
      className: childNames || '—',
      org: childNames || 'ولی',
    },
    settings: user.settings,
    schedule: getWeeklySchedule(),
    children,
    messages: getMessagesFor('parent', user.username),
    chat: [],
  }
}

// --- Student mutations ---

function findHomework(id) {
  return db.prepare('SELECT * FROM homework WHERE id = ?').get(id)
}

export function submitHomework(username, homeworkId, { note, files = [] } = {}) {
  const user = findUser(username)
  if (!user) return { ok: false, status: 404, reason: 'not_found', message: 'کاربر پیدا نشد.' }
  const usernameKey = user.usernameKey || normalizeUsername(user.username)
  const hw = findHomework(homeworkId)
  if (!hw) return { ok: false, status: 404, reason: 'not_found', message: 'تکلیف پیدا نشد.' }

  const userClass = String(user?.className || '').trim()
  if (userClass && hw.class_name !== userClass) {
    return { ok: false, status: 403, reason: 'forbidden', message: 'این تکلیف برای کلاس شما نیست.' }
  }

  const noteCheck = validateText(note, { label: 'متن توضیح', max: 1000, required: false })
  if (!noteCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: noteCheck.message }
  }

  if (!Array.isArray(files)) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'فایل‌های ارسالی نامعتبر است.' }
  }
  if (files.length > MAX_HOMEWORK_FILES) {
    return {
      ok: false,
      status: 400,
      reason: 'too_many_files',
      message: `حداکثر ${toFaDigits(MAX_HOMEWORK_FILES)} فایل برای هر تکلیف مجاز است.`,
    }
  }
  const validatedFiles = []
  for (const file of files) {
    const buffer = file?.buffer
    if (!buffer || typeof buffer.length !== 'number' || buffer.length === 0) {
      return { ok: false, status: 400, reason: 'invalid_file', message: 'یکی از فایل‌های انتخابی خالی یا نامعتبر است.' }
    }
    if (buffer.length > MAX_HOMEWORK_FILE_SIZE) {
      return {
        ok: false,
        status: 413,
        reason: 'file_too_large',
        message: `حجم هر فایل نباید بیشتر از ${toFaDigits(Math.round(MAX_HOMEWORK_FILE_SIZE / (1024 * 1024)))} مگابایت باشد.`,
      }
    }
    const mime = detectAllowedMime(buffer)
    if (!mime) {
      return {
        ok: false,
        status: 400,
        reason: 'unsupported_file_type',
        message: 'فقط فایل‌های PDF و تصویر (JPG، PNG، WebP) قابل بارگذاری هستند.',
      }
    }
    validatedFiles.push({
      originalName: file.originalName || 'file',
      buffer,
      mime,
    })
  }

  const visitNote = noteCheck.value
  const submittedAt = new Date().toISOString()
  const savedFiles = []
  try {
    for (const file of validatedFiles) {
      const saved = saveHomeworkBuffer(file.buffer, file.mime)
      savedFiles.push({
        id: uid('hwf'),
        homeworkId: hw.id,
        username: usernameKey,
        originalName: file.originalName,
        storedName: saved.storedName,
        mime: file.mime,
        size: saved.size,
        createdAt: submittedAt,
      })
    }

    db.exec('BEGIN')
    try {
      db.prepare(`
        INSERT INTO homework_submissions (homework_id, username, status, note, submitted_at)
        VALUES (?, ?, 'submitted', ?, ?)
        ON CONFLICT(homework_id, username)
        DO UPDATE SET status = 'submitted', note = excluded.note, submitted_at = excluded.submitted_at
      `).run(hw.id, usernameKey, visitNote, submittedAt)
      const insertFile = db.prepare(`
        INSERT INTO homework_files (id, homework_id, username, original_name, stored_name, mime, size, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      for (const file of savedFiles) {
        insertFile.run(
          file.id,
          file.homeworkId,
          file.username,
          file.originalName,
          file.storedName,
          file.mime,
          file.size,
          file.createdAt,
        )
      }
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  } catch (err) {
    for (const file of savedFiles) deleteStoredFile(file.storedName)
    throw err
  }

  const submission = db
    .prepare('SELECT * FROM homework_submissions WHERE homework_id = ? AND username = ?')
    .get(hw.id, usernameKey)
  return { ok: true, item: mapStudentHomework(hw, submission, usernameKey) }
}

export function getHomeworkSubmissions(homeworkId) {
  const hw = findHomework(homeworkId)
  if (!hw) return { ok: false, status: 404, reason: 'not_found', message: 'تکلیف پیدا نشد.' }
  const rows = db
    .prepare('SELECT * FROM homework_submissions WHERE homework_id = ? ORDER BY submitted_at DESC, rowid DESC')
    .all(homeworkId)
  const items = rows.map((row) => {
    const user = findUser(row.username)
    const roster = db.prepare('SELECT name FROM students WHERE username = ?').get(row.username)
    return {
      username: row.username,
      studentName: user?.displayName || roster?.name || row.username,
      status: row.status,
      note: row.note || '',
      submittedAt: row.submitted_at || '',
      files: homeworkFilesFor(homeworkId, row.username),
    }
  })
  return { ok: true, items }
}

export function resolveHomeworkFile(user, role, fileId) {
  const row = db.prepare('SELECT * FROM homework_files WHERE id = ?').get(fileId)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'فایل پیدا نشد.' }
  if (role === 'student') {
    const usernameKey = user?.usernameKey || normalizeUsername(user?.username)
    if (row.username !== usernameKey) {
      return { ok: false, status: 403, reason: 'forbidden', message: 'به این فایل دسترسی ندارید.' }
    }
  }
  if (role === 'parent') {
    const childKeys = parentLinkedStudents(user).map((child) => child.usernameKey || normalizeUsername(child.username))
    if (!childKeys.includes(row.username)) {
      return { ok: false, status: 403, reason: 'forbidden', message: 'به این فایل دسترسی ندارید.' }
    }
  }
  return { ok: true, file: row }
}

export function deleteHomeworkFile(user, role, fileId) {
  const row = db.prepare('SELECT * FROM homework_files WHERE id = ?').get(fileId)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'فایل پیدا نشد.' }
  const usernameKey = user?.usernameKey || normalizeUsername(user?.username)
  if (row.username !== usernameKey && role !== 'admin') {
    return { ok: false, status: 403, reason: 'forbidden', message: 'امکان حذف این فایل را ندارید.' }
  }
  db.prepare('DELETE FROM homework_files WHERE id = ?').run(row.id)
  deleteStoredFile(row.stored_name)
  return { ok: true, id: row.id }
}

export function markMessageRead(role, username, messageId) {
  const row = db
    .prepare(
      "SELECT * FROM messages WHERE id = ? AND recipient_role = ? AND (recipient_username = '' OR recipient_username = ?)",
    )
    .get(messageId, role, username)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'پیام پیدا نشد.' }
  db.prepare('INSERT OR IGNORE INTO message_reads (message_id, username) VALUES (?, ?)').run(row.id, username)
  return { ok: true, item: mapMessage(row, username) }
}

export function replyToMessage(role, username, messageId, body) {
  const row = db
    .prepare(
      "SELECT * FROM messages WHERE id = ? AND recipient_role = ? AND (recipient_username = '' OR recipient_username = ?)",
    )
    .get(messageId, role, username)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'پیام پیدا نشد.' }
  const bodyCheck = validateText(body, { label: 'متن پاسخ', max: 2000 })
  if (!bodyCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: bodyCheck.message }
  }
  const text = bodyCheck.value
  const user = findUser(username)
  db.prepare(
    'INSERT INTO message_replies (id, message_id, username, author_name, body, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(uid('rep'), row.id, normalizeUsername(username), user?.displayName || 'دبیر', text, new Date().toISOString())
  db.prepare('INSERT OR IGNORE INTO message_reads (message_id, username) VALUES (?, ?)').run(row.id, username)
  return { ok: true, item: mapMessage(row, username) }
}

// --- Teacher mutations ---

export function saveAttendance({ className, date, students } = {}) {
  if (!Array.isArray(students) || students.length > 500) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'لیست دانش‌آموزان نامعتبر است.' }
  }
  for (const student of students) {
    if (
      !student ||
      typeof student !== 'object' ||
      Array.isArray(student) ||
      typeof student.id !== 'string' ||
      !student.id ||
      student.id.length > 100 ||
      !ALLOWED_ATTENDANCE.has(student.status)
    ) {
      return { ok: false, status: 400, reason: 'invalid_payload', message: 'اطلاعات حضور و غیاب نامعتبر است.' }
    }
  }

  const classCheck = validateText(className, { label: 'کلاس', max: 80, required: false })
  if (!classCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: classCheck.message }
  }
  const dateCheck = validateText(date, { label: 'تاریخ', max: 20, required: false })
  if (!dateCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: dateCheck.message }
  }

  const update = db.prepare('UPDATE attendance SET status = ? WHERE id = ?')
  db.exec('BEGIN')
  try {
    for (const s of students) {
      update.run(s.status, s.id)
    }
    if (classCheck.value) setMeta('attendance.className', classCheck.value)
    if (dateCheck.value) setMeta('attendance.date', dateCheck.value)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  const sel = resolveAttendanceSelection(
    classCheck.value || getMeta('attendance.className', ''),
    dateCheck.value || getMeta('attendance.date', ''),
  )
  const data = teacherAttendanceDataFor(sel.className, sel.date)
  return { ok: true, attendance: { classes: sel.classes, ...data } }
}

export function updateGrade(id, { score, outOf }) {
  const row = db.prepare('SELECT * FROM grades WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'نمره پیدا نشد.' }
  const validated = validateScoreInput(score, outOf)
  if (!validated.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: validated.message }
  }
  db.prepare('UPDATE grades SET score = ?, out_of = ? WHERE id = ?').run(validated.scoreText, validated.outNum, row.id)
  const updated = db.prepare('SELECT * FROM grades WHERE id = ?').get(row.id)
  return { ok: true, item: mapTeacherGrade(updated) }
}

export function addGrade(user, { studentId, subject, assessment, date, score, outOf } = {}) {
  if (typeof studentId !== 'string' || !studentId || studentId.length > 100) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'دانش‌آموز نامعتبر است.' }
  }
  const student = db.prepare('SELECT * FROM students WHERE id = ?').get(studentId)
  if (!student) return { ok: false, status: 404, reason: 'not_found', message: 'دانش‌آموز پیدا نشد.' }

  const subjectCheck = validateText(subject, { label: 'درس', max: 100 })
  if (!subjectCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: subjectCheck.message }
  }
  const assessmentCheck = validateText(assessment, { label: 'عنوان ارزیابی', max: 100 })
  if (!assessmentCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: assessmentCheck.message }
  }
  const dateCheck = validateText(date, { label: 'تاریخ', max: 20, required: false })
  if (!dateCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: dateCheck.message }
  }

  const subjectText = subjectCheck.value
  const assessmentText = assessmentCheck.value
  const validated = validateScoreInput(score, outOf)
  if (!validated.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: validated.message }
  }
  const dateText = dateCheck.value || nowFaDate()

  let username = student.username || ''
  if (username) {
    const linked = findUser(username)
    if (!linked || linked.role !== 'student') username = ''
  }
  if (!username) {
    const match = db
      .prepare(
        `SELECT username_key FROM users
         WHERE role = 'student' AND display_name = ?
         ORDER BY CASE WHEN class_name = ? THEN 0 ELSE 1 END, rowid ASC
         LIMIT 1`,
      )
      .get(student.name, student.class_name)
    if (match) {
      username = match.username_key
      db.prepare('UPDATE students SET username = ? WHERE id = ?').run(username, student.id)
    }
  }

  const id = uid('gr')
  db.prepare(`
    INSERT INTO grades (id, student_username, student_name, class_name, subject, assessment, date, score, out_of, teacher_name, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    username,
    student.name,
    student.class_name,
    subjectText,
    assessmentText,
    dateText,
    validated.scoreText,
    validated.outNum,
    user.displayName || 'دبیر',
    user.username,
  )
  const row = db.prepare('SELECT * FROM grades WHERE id = ?').get(id)
  return { ok: true, item: mapTeacherGrade(row) }
}

export function addHomework(user, { title, className, due, subject, note } = {}) {
  const titleCheck = validateText(title, { label: 'عنوان تکلیف', max: 150 })
  if (!titleCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: titleCheck.message }
  }
  const classCheck = validateText(className, { label: 'کلاس', max: 80 })
  if (!classCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: classCheck.message }
  }
  const dueCheck = validateText(due, { label: 'موعد تحویل', max: 20 })
  if (!dueCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: dueCheck.message }
  }
  const subjectCheck = validateText(subject, { label: 'درس', max: 60, required: false })
  if (!subjectCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: subjectCheck.message }
  }
  const noteCheck = validateText(note, { label: 'توضیحات', max: 2000, required: false })
  if (!noteCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: noteCheck.message }
  }

  const now = new Date().toISOString()
  const item = {
    id: uid('th'),
    title: titleCheck.value,
    subject: subjectCheck.value || 'تکلیف',
    className: classCheck.value,
    due: dueCheck.value,
    note: noteCheck.value,
    teacherName: user.displayName || 'دبیر',
    createdBy: user.username,
    status: 'active',
    createdAt: now,
  }
  db.prepare(`
    INSERT INTO homework (id, title, subject, class_name, due, note, teacher_name, created_by, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    item.id,
    item.title,
    item.subject,
    item.className,
    item.due,
    item.note,
    item.teacherName,
    item.createdBy,
    item.status,
    item.createdAt,
  )
  const row = findHomework(item.id)
  return { ok: true, item: mapTeacherHomework(row) }
}

export function deleteHomework(id) {
  const row = findHomework(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'تکلیف پیدا نشد.' }
  const storedNames = db
    .prepare('SELECT stored_name FROM homework_files WHERE homework_id = ?')
    .all(id)
    .map((file) => file.stored_name)
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM homework_files WHERE homework_id = ?').run(id)
    db.prepare('DELETE FROM homework_submissions WHERE homework_id = ?').run(id)
    db.prepare('DELETE FROM homework WHERE id = ?').run(id)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  for (const storedName of storedNames) deleteStoredFile(storedName)
  return { ok: true, id }
}

export function updateHomeworkStatus(id, status) {
  const row = findHomework(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'تکلیف پیدا نشد.' }
  const next = status || HOMEWORK_STATUSES[(HOMEWORK_STATUSES.indexOf(row.status) + 1) % HOMEWORK_STATUSES.length]
  if (!HOMEWORK_STATUSES.includes(next)) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'وضعیت تکلیف نامعتبر است.' }
  }
  db.prepare('UPDATE homework SET status = ? WHERE id = ?').run(next, row.id)
  const updated = findHomework(row.id)
  return { ok: true, item: mapTeacherHomework(updated) }
}

// --- Admin mutations ---

export function addStudent({ name, className, contact } = {}) {
  const nameCheck = validateText(name, { label: 'نام دانش‌آموز', min: 2, max: 80 })
  if (!nameCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: nameCheck.message }
  }
  const classCheck = validateText(className, { label: 'کلاس', max: 80 })
  if (!classCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: classCheck.message }
  }
  const contactCheck = validatePhone(contact, { label: 'شماره تماس' })
  if (!contactCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: contactCheck.message }
  }

  const id = uid('st')
  const studentName = nameCheck.value
  const studentClass = classCheck.value
  const studentContact = contactCheck.value || '—'
  db.prepare(`
    INSERT INTO students (id, name, class_name, average, status, contact, username)
    VALUES (?, ?, ?, '—', 'active', ?, '')
  `).run(id, studentName, studentClass, studentContact)
  if (studentClass === getMeta('attendance.className', 'هشتم پویش')) {
    ensureAttendanceRows(studentClass, getMeta('attendance.date', nowFaDate()))
  }
  const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id)
  return { ok: true, item: mapStudent(row) }
}

export function updateStudent(id, patch = {}) {
  const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'دانش‌آموز پیدا نشد.' }
  const next = {
    name: row.name,
    className: row.class_name,
    average: row.average,
    status: row.status,
    contact: row.contact,
  }

  if (patch.name !== undefined) {
    const check = validateText(patch.name, { label: 'نام دانش‌آموز', min: 2, max: 80 })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    next.name = check.value
  }
  if (patch.className !== undefined) {
    const check = validateText(patch.className, { label: 'کلاس', max: 80 })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    next.className = check.value
  }
  if (patch.average !== undefined) {
    const check = validateText(patch.average, { label: 'میانگین', max: 12, required: false })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    if (check.value) next.average = check.value
  }
  if (patch.status !== undefined) {
    if (typeof patch.status !== 'string' || !STUDENT_STATUSES.has(patch.status)) {
      return { ok: false, status: 400, reason: 'invalid_payload', message: 'وضعیت دانش‌آموز نامعتبر است.' }
    }
    next.status = patch.status
  }
  if (patch.contact !== undefined) {
    const check = validatePhone(patch.contact, { label: 'شماره تماس' })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    next.contact = check.value || '—'
  }

  db.prepare('UPDATE students SET name = ?, class_name = ?, average = ?, status = ?, contact = ? WHERE id = ?').run(
    next.name,
    next.className,
    next.average,
    next.status,
    next.contact,
    id,
  )

  if (row.username) {
    db.prepare('UPDATE users SET display_name = ?, class_name = ?, phone = ? WHERE username_key = ?').run(
      next.name,
      next.className,
      next.contact === '—' ? '' : next.contact,
      row.username,
    )
    db.prepare('UPDATE sessions SET display_name = ? WHERE username = ?').run(next.name, row.username)
  }
  db.prepare(
    `UPDATE attendance SET student_name = ?, class_name = ?, student_username = CASE WHEN student_username = '' THEN ? ELSE student_username END
     WHERE (? <> '' AND student_username = ?) OR (student_username = '' AND student_name = ?)`,
  ).run(next.name, next.className, row.username || '', row.username || '', row.username || '', row.name)
  db.prepare(
    `UPDATE grades SET student_name = ?, class_name = ?,
       student_username = CASE WHEN student_username = '' AND ? <> '' THEN ? ELSE student_username END
     WHERE (? <> '' AND student_username = ?) OR (student_username = '' AND student_name = ? AND class_name = ?)`,
  ).run(
    next.name,
    next.className,
    row.username || '',
    row.username || '',
    row.username || '',
    row.username || '',
    row.name,
    row.class_name,
  )
  if (next.className === getMeta('attendance.className', 'هشتم پویش')) {
    ensureAttendanceRows(next.className, getMeta('attendance.date', nowFaDate()))
  }
  const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id)
  return { ok: true, item: mapStudent(updated) }
}

export function deleteStudent(id) {
  const row = db.prepare('SELECT * FROM students WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'دانش‌آموز پیدا نشد.' }
  db.prepare(
    `DELETE FROM attendance
     WHERE (? <> '' AND student_username = ?) OR (student_username = '' AND student_name = ?)`,
  ).run(row.username || '', row.username || '', row.name)
  db.prepare('DELETE FROM students WHERE id = ?').run(id)
  return { ok: true, id }
}

export function addClass({ name, grade, teacher } = {}) {
  const nameCheck = validateText(name, { label: 'نام کلاس', max: 80 })
  if (!nameCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: nameCheck.message }
  }
  const gradeCheck = validateText(grade, { label: 'پایه', max: 80, required: false })
  if (!gradeCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: gradeCheck.message }
  }
  const teacherCheck = validateText(teacher, { label: 'معلم مسئول', max: 80, required: false })
  if (!teacherCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: teacherCheck.message }
  }

  const id = uid('cl')
  db.prepare(`
    INSERT INTO classes (id, name, grade, teacher, students, schedule, status)
    VALUES (?, ?, ?, ?, 0, '—', 'active')
  `).run(id, nameCheck.value, gradeCheck.value || '—', teacherCheck.value || '—')
  const row = db.prepare('SELECT * FROM classes WHERE id = ?').get(id)
  return { ok: true, item: mapClass(row) }
}

export function updateClass(id, patch = {}) {
  const row = db.prepare('SELECT * FROM classes WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'کلاس پیدا نشد.' }
  const next = {
    name: row.name,
    grade: row.grade,
    teacher: row.teacher,
    students: row.students,
    schedule: row.schedule,
    status: row.status,
  }

  if (patch.name !== undefined) {
    const check = validateText(patch.name, { label: 'نام کلاس', max: 80 })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    next.name = check.value
  }
  if (patch.grade !== undefined) {
    const check = validateText(patch.grade, { label: 'پایه', max: 80, required: false })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    if (check.value) next.grade = check.value
  }
  if (patch.teacher !== undefined) {
    const check = validateText(patch.teacher, { label: 'معلم مسئول', max: 80, required: false })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    if (check.value) next.teacher = check.value
  }
  if (patch.schedule !== undefined) {
    const check = validateText(patch.schedule, { label: 'برنامه کلاس', max: 200, required: false })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    if (check.value) next.schedule = check.value
  }
  if (patch.status !== undefined) {
    const check = validateText(patch.status, { label: 'وضعیت کلاس', max: 30 })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    next.status = check.value
  }
  if (patch.students !== undefined) {
    if (
      typeof patch.students !== 'number' ||
      !Number.isInteger(patch.students) ||
      patch.students < 0 ||
      patch.students > 10000
    ) {
      return { ok: false, status: 400, reason: 'invalid_payload', message: 'تعداد دانش‌آموزان نامعتبر است.' }
    }
    next.students = patch.students
  }

  db.prepare('UPDATE classes SET name = ?, grade = ?, teacher = ?, students = ?, schedule = ?, status = ? WHERE id = ?').run(
    next.name,
    next.grade,
    next.teacher,
    next.students,
    next.schedule,
    next.status,
    id,
  )
  const updated = db.prepare('SELECT * FROM classes WHERE id = ?').get(id)
  return { ok: true, item: mapClass(updated) }
}

export function deleteClass(id) {
  const result = db.prepare('DELETE FROM classes WHERE id = ?').run(id)
  if (result.changes === 0) return { ok: false, status: 404, reason: 'not_found', message: 'کلاس پیدا نشد.' }
  return { ok: true, id }
}

export function addAnnouncement({ title, audience, body, status } = {}) {
  const titleCheck = validateText(title, { label: 'عنوان اعلان', max: 150 })
  if (!titleCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: titleCheck.message }
  }
  const audienceCheck = validateText(audience, { label: 'مخاطبان', max: 100, required: false })
  if (!audienceCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: audienceCheck.message }
  }
  const bodyCheck = validateText(body, { label: 'متن اعلان', max: 5000, required: false })
  if (!bodyCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: bodyCheck.message }
  }
  if (status !== undefined && status !== 'draft' && status !== 'sent') {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'وضعیت اعلان نامعتبر است.' }
  }

  const id = uid('an')
  const item = {
    id,
    title: titleCheck.value,
    audience: audienceCheck.value || 'همه',
    date: nowFaDate(),
    status: status === 'draft' ? 'draft' : 'sent',
    body: bodyCheck.value,
  }
  db.prepare(`
    INSERT INTO announcements (id, title, audience, date, status, body)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(item.id, item.title, item.audience, item.date, item.status, item.body)
  if (item.status === 'sent') deliverAnnouncement(item)
  return { ok: true, item }
}

function deleteMessageById(id) {
  db.prepare('DELETE FROM message_replies WHERE message_id = ?').run(id)
  db.prepare('DELETE FROM message_reads WHERE message_id = ?').run(id)
  db.prepare('DELETE FROM messages WHERE id = ?').run(id)
}

export function updateAnnouncement(id, patch = {}) {
  const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'اعلان پیدا نشد.' }
  const next = { ...mapAnnouncement(row) }

  if (patch.title !== undefined) {
    const check = validateText(patch.title, { label: 'عنوان اعلان', max: 150 })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    next.title = check.value
  }
  if (patch.audience !== undefined) {
    const check = validateText(patch.audience, { label: 'مخاطبان', max: 100, required: false })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    if (check.value) next.audience = check.value
  }
  if (patch.body !== undefined) {
    const check = validateText(patch.body, { label: 'متن اعلان', max: 5000, required: false })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    next.body = check.value
  }
  if (patch.date !== undefined) {
    const check = validateText(patch.date, { label: 'تاریخ', max: 20, required: false })
    if (!check.ok) return { ok: false, status: 400, reason: 'invalid_payload', message: check.message }
    if (check.value) next.date = check.value
  }
  if (patch.status !== undefined) {
    if (patch.status !== 'draft' && patch.status !== 'sent') {
      return { ok: false, status: 400, reason: 'invalid_payload', message: 'وضعیت اعلان نامعتبر است.' }
    }
    next.status = patch.status
  }

  db.prepare('UPDATE announcements SET title = ?, audience = ?, body = ?, status = ?, date = ? WHERE id = ?').run(
    next.title,
    next.audience,
    next.body,
    next.status,
    next.date,
    id,
  )

  // Keep delivered inbox messages in sync with edits/sending.
  db.prepare('UPDATE messages SET title = ?, body = ?, date = ? WHERE source_announcement_id = ?').run(
    next.title,
    next.body,
    next.date,
    id,
  )
  if (next.status === 'sent') {
    deliverAnnouncement(next)
    // Remove deliveries for audiences that no longer match.
    const allowedRoles = rolesForAudience(next.audience)
    const delivered = db.prepare('SELECT id, recipient_role FROM messages WHERE source_announcement_id = ?').all(id)
    for (const msg of delivered) {
      if (!allowedRoles.includes(msg.recipient_role)) deleteMessageById(msg.id)
    }
  } else {
    const delivered = db.prepare('SELECT id FROM messages WHERE source_announcement_id = ?').all(id)
    for (const msg of delivered) deleteMessageById(msg.id)
  }

  return { ok: true, item: next }
}

export function deleteAnnouncement(id) {
  const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'اعلان پیدا نشد.' }
  const delivered = db.prepare('SELECT id FROM messages WHERE source_announcement_id = ?').all(id)
  for (const msg of delivered) deleteMessageById(msg.id)
  db.prepare('DELETE FROM announcements WHERE id = ?').run(id)
  return { ok: true, id }
}

export function refreshReport(id) {
  const item = computeAdminReports().find((report) => report.id === id)
  if (!item) return { ok: false, status: 404, reason: 'not_found', message: 'گزارش پیدا نشد.' }
  return { ok: true, item }
}

// --- Direct 1:1 chat ---

function chatUserKey(user) {
  return normalizeUsername(user?.usernameKey || user?.username)
}

function conversationIdFor(a, b) {
  const [first, second] = [a, b].sort()
  const digest = crypto.createHash('sha256').update(`${first}\u0000${second}`).digest('hex').slice(0, 24)
  return `dm-${digest}`
}

// Every active user can chat 1:1 with any other active user, including
// student-to-student conversations. Inactive accounts and self-chat are blocked.
export function canChatWith(me, other) {
  if (!me || !other) return false
  if (me.active === false || other.active === false) return false
  // Parent accounts are for following their child's progress, not for chat.
  if (me.role === 'parent' || other.role === 'parent') return false
  const meKey = chatUserKey(me)
  const otherKey = chatUserKey(other)
  if (!meKey || !otherKey || meKey === otherKey) return false
  return true
}

function loadChatTarget(me, targetUsername) {
  const other = findUser(targetUsername)
  if (!other || other.active === false) {
    return { ok: false, status: 404, reason: 'not_found', message: 'کاربر پیدا نشد.' }
  }
  const meKey = chatUserKey(me)
  const otherKey = chatUserKey(other)
  if (meKey === otherKey) {
    return { ok: false, status: 400, reason: 'invalid_target', message: 'نمی‌توانید با خودتان گفتگو کنید.' }
  }
  if (!canChatWith(me, other)) {
    return { ok: false, status: 403, reason: 'forbidden', message: 'امکان گفتگو با این کاربر وجود ندارد.' }
  }
  return { ok: true, meKey, otherKey, other }
}

function readCursor(conversationId, username) {
  const row = db
    .prepare('SELECT last_read_seq FROM chat_reads WHERE conversation_id = ? AND username = ?')
    .get(conversationId, username)
  return Number(row?.last_read_seq || 0)
}

function mapChatAttachment(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.original_name,
    mime: row.mime,
    kind: row.kind === 'video' ? 'video' : 'image',
    size: row.size,
    url: `/api/portal/chat-files/${row.id}`,
  }
}

function chatPreview(last, kind) {
  if (!last) return ''
  if (last.body) return last.body
  return kind === 'video' ? 'فیلم' : kind === 'image' ? 'عکس' : ''
}

export function getChatOverview(user) {
  const meKey = chatUserKey(user)
  if (!meKey) return []
  const contacts = db
    .prepare('SELECT * FROM users WHERE active = 1 AND username_key != ?')
    .all(meKey)
    .map((row) => ({
      username: row.username,
      usernameKey: row.username_key,
      displayName: row.display_name || row.username,
      role: row.role,
      className: row.class_name || '',
      active: row.active !== 0,
    }))
    .filter((other) => canChatWith(user, other))

  const getLast = db.prepare('SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT 1')
  const getAttachmentKind = db.prepare('SELECT kind FROM chat_attachments WHERE message_id = ?')
  const getUnread = db.prepare(`
    SELECT COUNT(*) AS count FROM chat_messages
    WHERE conversation_id = ? AND sender != ?
      AND seq > COALESCE((SELECT last_read_seq FROM chat_reads WHERE conversation_id = ? AND username = ?), 0)
  `)

  const items = contacts.map((other) => {
    const conversationId = conversationIdFor(meKey, other.usernameKey)
    const last = getLast.get(conversationId)
    const lastKind = last ? String(getAttachmentKind.get(last.id)?.kind || '') : ''
    const unread = Number(getUnread.get(conversationId, meKey, conversationId, meKey)?.count || 0)
    return {
      username: other.username,
      displayName: other.displayName,
      role: other.role,
      className: other.className,
      unread,
      lastMessage: chatPreview(last, lastKind),
      lastKind,
      lastAt: last?.created_at || '',
      lastSender: last ? (last.sender === meKey ? 'me' : 'them') : '',
      conversationId,
    }
  })

  items.sort((a, b) => {
    const aHas = a.lastAt ? 1 : 0
    const bHas = b.lastAt ? 1 : 0
    if (aHas !== bHas) return bHas - aHas
    if (a.lastAt && b.lastAt && a.lastAt !== b.lastAt) return a.lastAt < b.lastAt ? 1 : -1
    return String(a.displayName).localeCompare(String(b.displayName), 'fa')
  })
  return items
}

export function getChatMessages(user, targetUsername) {
  const target = loadChatTarget(user, targetUsername)
  if (!target.ok) return target
  const { meKey, otherKey, other } = target
  const conversationId = conversationIdFor(meKey, otherKey)
  const rows = db
    .prepare(`
      SELECT * FROM (
        SELECT * FROM chat_messages WHERE conversation_id = ? ORDER BY seq DESC LIMIT 300
      ) ORDER BY seq ASC
    `)
    .all(conversationId)
  const attachmentsByMessage = new Map()
  if (rows.length) {
    const placeholders = rows.map(() => '?').join(',')
    const attRows = db
      .prepare(`SELECT * FROM chat_attachments WHERE message_id IN (${placeholders})`)
      .all(...rows.map((row) => row.id))
    for (const att of attRows) attachmentsByMessage.set(att.message_id, mapChatAttachment(att))
  }
  const messages = rows.map((row) => ({
    id: row.id,
    seq: Number(row.seq),
    sender: row.sender === meKey ? 'me' : 'them',
    body: row.body,
    attachment: attachmentsByMessage.get(row.id) || null,
    createdAt: row.created_at,
  }))
  const lastSeq = messages.length ? messages[messages.length - 1].seq : 0
  return {
    ok: true,
    contact: {
      username: other.username,
      displayName: other.displayName,
      role: other.role,
      className: other.className || '',
    },
    messages,
    lastSeq,
    myLastReadSeq: readCursor(conversationId, meKey),
    otherLastReadSeq: readCursor(conversationId, otherKey),
  }
}

export function sendChatMessage(user, targetUsername, payload = {}) {
  const target = loadChatTarget(user, targetUsername)
  if (!target.ok) return target

  const isObjectPayload = payload !== null && typeof payload === 'object'
  const rawBody = isObjectPayload ? payload.body : payload
  const rawFile = isObjectPayload && payload.file && typeof payload.file === 'object' ? payload.file : null

  const bodyCheck = validateText(rawBody, { label: 'متن پیام', max: 2000, required: false })
  if (!bodyCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: bodyCheck.message }
  }
  const caption = bodyCheck.value || ''

  if (!rawFile && !caption) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'متن پیام یا عکس/فیلم را وارد کنید.' }
  }

  let validatedFile = null
  if (rawFile) {
    const buffer = rawFile.buffer
    if (!buffer || typeof buffer.length !== 'number' || buffer.length === 0) {
      return { ok: false, status: 400, reason: 'invalid_file', message: 'فایل انتخاب‌شده خالی یا نامعتبر است.' }
    }
    if (buffer.length > MAX_CHAT_MEDIA_SIZE) {
      return {
        ok: false,
        status: 413,
        reason: 'file_too_large',
        message: `حجم فایل نباید بیشتر از ${toFaDigits(Math.round(MAX_CHAT_MEDIA_SIZE / (1024 * 1024)))} مگابایت باشد.`,
      }
    }
    const mime = detectChatMediaMime(buffer)
    if (!mime) {
      return {
        ok: false,
        status: 400,
        reason: 'unsupported_file_type',
        message: 'فقط عکس (JPG، PNG، WebP، GIF) یا فیلم (MP4، WebM، MOV) قابل ارسال است.',
      }
    }
    const kind = mime.startsWith('video/') ? 'video' : 'image'
    if (kind === 'image' && buffer.length > MAX_CHAT_IMAGE_SIZE) {
      return {
        ok: false,
        status: 413,
        reason: 'file_too_large',
        message: `حجم عکس نباید بیشتر از ${toFaDigits(Math.round(MAX_CHAT_IMAGE_SIZE / (1024 * 1024)))} مگابایت باشد.`,
      }
    }
    validatedFile = {
      originalName: rawFile.originalName || (kind === 'video' ? 'video' : 'photo'),
      buffer,
      mime,
      kind,
    }
  }

  const { meKey, otherKey } = target
  const conversationId = conversationIdFor(meKey, otherKey)
  const [userA, userB] = [meKey, otherKey].sort()
  const now = new Date().toISOString()
  const id = uid('cm')
  const attachmentId = validatedFile ? uid('cma') : ''
  const saved = validatedFile ? saveChatBuffer(validatedFile.buffer, validatedFile.mime) : null

  db.exec('BEGIN')
  let seq = 0
  try {
    db.prepare(`
      INSERT INTO conversations (id, user_a, user_b, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at
    `).run(conversationId, userA, userB, now, now)
    const info = db
      .prepare('INSERT INTO chat_messages (id, conversation_id, sender, body, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(id, conversationId, meKey, caption, now)
    seq = Number(info.lastInsertRowid || 0)
    if (seq <= 0) {
      const row = db.prepare('SELECT seq FROM chat_messages WHERE id = ?').get(id)
      seq = Number(row?.seq || 0)
    }
    if (saved && validatedFile) {
      db.prepare(`
        INSERT INTO chat_attachments
          (id, message_id, conversation_id, uploader, original_name, stored_name, mime, kind, size, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        attachmentId,
        id,
        conversationId,
        meKey,
        validatedFile.originalName,
        saved.storedName,
        validatedFile.mime,
        validatedFile.kind,
        saved.size,
        now,
      )
    }
    db.prepare(`
      INSERT INTO chat_reads (conversation_id, username, last_read_seq)
      VALUES (?, ?, ?)
      ON CONFLICT(conversation_id, username)
      DO UPDATE SET last_read_seq = CASE
        WHEN excluded.last_read_seq > chat_reads.last_read_seq THEN excluded.last_read_seq
        ELSE chat_reads.last_read_seq
      END
    `).run(conversationId, meKey, seq)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    if (saved) deleteStoredFile(saved.storedName)
    throw err
  }

  return {
    ok: true,
    item: {
      id,
      seq,
      sender: 'me',
      body: caption,
      attachment: saved && validatedFile
        ? {
            id: attachmentId,
            name: validatedFile.originalName,
            mime: validatedFile.mime,
            kind: validatedFile.kind,
            size: saved.size,
            url: `/api/portal/chat-files/${attachmentId}`,
          }
        : null,
      createdAt: now,
    },
  }
}

// Only the two participants of a conversation may view/download its media.
export function resolveChatFile(user, fileId) {
  const row = db.prepare('SELECT * FROM chat_attachments WHERE id = ?').get(fileId)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'فایل پیدا نشد.' }
  const meKey = chatUserKey(user)
  if (!meKey) return { ok: false, status: 403, reason: 'forbidden', message: 'به این فایل دسترسی ندارید.' }
  const conv = db.prepare('SELECT user_a, user_b FROM conversations WHERE id = ?').get(row.conversation_id)
  if (!conv || (conv.user_a !== meKey && conv.user_b !== meKey)) {
    return { ok: false, status: 403, reason: 'forbidden', message: 'به این فایل دسترسی ندارید.' }
  }
  return { ok: true, file: row }
}

export function markChatRead(user, targetUsername, lastSeq) {
  const target = loadChatTarget(user, targetUsername)
  if (!target.ok) return target
  const { meKey, otherKey } = target
  const conversationId = conversationIdFor(meKey, otherKey)
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM chat_messages WHERE conversation_id = ?')
    .get(conversationId)
  const maxSeq = Number(maxRow?.maxSeq || 0)
  const requested = Number(lastSeq)
  const nextSeq = Number.isFinite(requested) ? Math.min(Math.max(0, Math.floor(requested)), maxSeq) : maxSeq
  if (nextSeq <= 0) return { ok: true, lastReadSeq: readCursor(conversationId, meKey) }
  db.prepare(`
    INSERT INTO chat_reads (conversation_id, username, last_read_seq)
    VALUES (?, ?, ?)
    ON CONFLICT(conversation_id, username)
    DO UPDATE SET last_read_seq = CASE
      WHEN excluded.last_read_seq > chat_reads.last_read_seq THEN excluded.last_read_seq
      ELSE chat_reads.last_read_seq
    END
  `).run(conversationId, meKey, nextSeq)
  return { ok: true, lastReadSeq: readCursor(conversationId, meKey) }
}

// --- Class group chat ---

const GROUP_CATEGORIES = new Set(['normal', 'homework', 'announcement'])

function classGroupAccess(user, className) {
  if (!user || user.active === false) {
    return { ok: false, status: 401, reason: 'unauthorized', message: 'نشست فعال پیدا نشد.' }
  }
  const name = String(className || '').trim()
  if (!name || name.length > 80) {
    return { ok: false, status: 400, reason: 'invalid_class', message: 'کلاس نامعتبر است.' }
  }
  const classes = listClassNames()
  if (!classes.includes(name)) {
    return { ok: false, status: 404, reason: 'not_found', message: 'کلاس پیدا نشد.' }
  }
  if (user.role === 'admin' || user.role === 'teacher') return { ok: true, className: name }
  if (user.role === 'student' && String(user.className || '').trim() === name) {
    return { ok: true, className: name }
  }
  return { ok: false, status: 403, reason: 'forbidden', message: 'به گروه این کلاس دسترسی ندارید.' }
}

function classRosterCount(className) {
  const cls = db.prepare('SELECT students FROM classes WHERE name = ?').get(className)
  const roster = Number(
    db.prepare('SELECT COUNT(*) AS count FROM students WHERE class_name = ?').get(className)?.count || 0,
  )
  return Math.max(Number(cls?.students || 0), roster)
}

function groupReadCursor(className, username) {
  const row = db
    .prepare('SELECT last_read_seq FROM group_reads WHERE class_name = ? AND username = ?')
    .get(className, username)
  return Number(row?.last_read_seq || 0)
}

function mapGroupAttachment(row) {
  if (!row) return null
  return {
    id: row.id,
    name: row.original_name,
    mime: row.mime,
    kind: row.kind === 'video' ? 'video' : 'image',
    size: row.size,
    url: `/api/portal/group-chat-files/${row.id}`,
  }
}

export function getGroupChatOverview(user) {
  if (!user || user.role === 'parent') return []
  const myKey = chatUserKey(user)
  const allClasses = listClassNames()
  const ownClass = String(user.className || '').trim()
  const classes =
    user.role === 'student' ? (ownClass && allClasses.includes(ownClass) ? [ownClass] : []) : allClasses

  const getLast = db.prepare('SELECT * FROM group_messages WHERE class_name = ? ORDER BY seq DESC LIMIT 1')
  const getAttKind = db.prepare('SELECT kind FROM group_attachments WHERE message_id = ?')
  const getUnread = db.prepare(`
    SELECT COUNT(*) AS count FROM group_messages
    WHERE class_name = ? AND sender != ?
      AND seq > COALESCE(
        (SELECT last_read_seq FROM group_reads WHERE class_name = ? AND username = ?), 0
      )
  `)

  const items = classes.map((name) => {
    const cls = db.prepare('SELECT teacher FROM classes WHERE name = ?').get(name)
    const last = getLast.get(name)
    const lastKind = last ? String(getAttKind.get(last.id)?.kind || '') : ''
    const unread = Number(getUnread.get(name, myKey, name, myKey)?.count || 0)
    const preview = last
      ? last.body || (lastKind === 'video' ? 'فیلم' : lastKind === 'image' ? 'عکس' : '')
      : ''
    return {
      className: name,
      title: name,
      teacher: cls?.teacher || '—',
      members: classRosterCount(name),
      unread,
      lastMessage: preview,
      lastKind,
      lastCategory: last?.category || '',
      lastAt: last?.created_at || '',
      lastSender: last ? (last.sender === myKey ? 'me' : 'them') : '',
      lastSenderName: last?.sender_name || '',
    }
  })

  items.sort((a, b) => {
    const aHas = a.lastAt ? 1 : 0
    const bHas = b.lastAt ? 1 : 0
    if (aHas !== bHas) return bHas - aHas
    if (a.lastAt && b.lastAt && a.lastAt !== b.lastAt) return a.lastAt < b.lastAt ? 1 : -1
    return String(a.title).localeCompare(String(b.title), 'fa')
  })
  return items
}

export function getGroupChatMessages(user, className) {
  const access = classGroupAccess(user, className)
  if (!access.ok) return access
  const name = access.className
  const myKey = chatUserKey(user)
  const rows = db
    .prepare(`
      SELECT * FROM (
        SELECT * FROM group_messages WHERE class_name = ? ORDER BY seq DESC LIMIT 300
      ) ORDER BY seq ASC
    `)
    .all(name)
  const attachmentsByMessage = new Map()
  if (rows.length) {
    const placeholders = rows.map(() => '?').join(',')
    const attRows = db
      .prepare(`SELECT * FROM group_attachments WHERE message_id IN (${placeholders})`)
      .all(...rows.map((row) => row.id))
    for (const att of attRows) attachmentsByMessage.set(att.message_id, mapGroupAttachment(att))
  }
  const messages = rows.map((row) => ({
    id: row.id,
    seq: Number(row.seq),
    sender: row.sender === myKey ? 'me' : 'them',
    senderName: row.sender_name || '',
    senderRole: row.sender_role || '',
    category: row.category || 'normal',
    body: row.body,
    attachment: attachmentsByMessage.get(row.id) || null,
    createdAt: row.created_at,
  }))
  const lastSeq = messages.length ? messages[messages.length - 1].seq : 0
  const cls = db.prepare('SELECT teacher FROM classes WHERE name = ?').get(name)
  return {
    ok: true,
    group: {
      className: name,
      title: name,
      teacher: cls?.teacher || '—',
      members: classRosterCount(name),
    },
    messages,
    lastSeq,
    myLastReadSeq: groupReadCursor(name, myKey),
  }
}

export function sendGroupMessage(user, className, payload = {}) {
  const access = classGroupAccess(user, className)
  if (!access.ok) return access
  const name = access.className

  const isObjectPayload = payload !== null && typeof payload === 'object'
  const rawBody = isObjectPayload ? payload.body : payload
  const rawFile = isObjectPayload && payload.file && typeof payload.file === 'object' ? payload.file : null

  const bodyCheck = validateText(rawBody, { label: 'متن پیام', max: 2000, required: false })
  if (!bodyCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: bodyCheck.message }
  }
  const caption = bodyCheck.value || ''

  let category = 'normal'
  if (user.role === 'teacher' || user.role === 'admin') {
    const requested = String((isObjectPayload && payload.category) || 'normal')
    if (GROUP_CATEGORIES.has(requested)) category = requested
  }

  if (!rawFile && !caption) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'متن پیام یا عکس/فیلم را وارد کنید.' }
  }

  let validatedFile = null
  if (rawFile) {
    const buffer = rawFile.buffer
    if (!buffer || typeof buffer.length !== 'number' || buffer.length === 0) {
      return { ok: false, status: 400, reason: 'invalid_file', message: 'فایل انتخاب‌شده خالی یا نامعتبر است.' }
    }
    if (buffer.length > MAX_CHAT_MEDIA_SIZE) {
      return {
        ok: false,
        status: 413,
        reason: 'file_too_large',
        message: `حجم فایل نباید بیشتر از ${toFaDigits(Math.round(MAX_CHAT_MEDIA_SIZE / (1024 * 1024)))} مگابایت باشد.`,
      }
    }
    const mime = detectChatMediaMime(buffer)
    if (!mime) {
      return {
        ok: false,
        status: 400,
        reason: 'unsupported_file_type',
        message: 'فقط عکس (JPG، PNG، WebP، GIF) یا فیلم (MP4، WebM، MOV) قابل ارسال است.',
      }
    }
    const kind = mime.startsWith('video/') ? 'video' : 'image'
    if (kind === 'image' && buffer.length > MAX_CHAT_IMAGE_SIZE) {
      return {
        ok: false,
        status: 413,
        reason: 'file_too_large',
        message: `حجم عکس نباید بیشتر از ${toFaDigits(Math.round(MAX_CHAT_IMAGE_SIZE / (1024 * 1024)))} مگابایت باشد.`,
      }
    }
    validatedFile = {
      originalName: rawFile.originalName || (kind === 'video' ? 'video' : 'photo'),
      buffer,
      mime,
      kind,
    }
  }

  const myKey = chatUserKey(user)
  const now = new Date().toISOString()
  const id = uid('gm')
  const attachmentId = validatedFile ? uid('gma') : ''
  const saved = validatedFile ? saveChatBuffer(validatedFile.buffer, validatedFile.mime) : null

  db.exec('BEGIN')
  let seq = 0
  try {
    const info = db
      .prepare(`
        INSERT INTO group_messages (class_name, id, sender, sender_name, sender_role, category, body, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(name, id, myKey, user.displayName || user.username, user.role, category, caption, now)
    seq = Number(info.lastInsertRowid || 0)
    if (seq <= 0) {
      const row = db.prepare('SELECT seq FROM group_messages WHERE id = ?').get(id)
      seq = Number(row?.seq || 0)
    }
    if (saved && validatedFile) {
      db.prepare(`
        INSERT INTO group_attachments
          (id, message_id, class_name, uploader, original_name, stored_name, mime, kind, size, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        attachmentId,
        id,
        name,
        myKey,
        validatedFile.originalName,
        saved.storedName,
        validatedFile.mime,
        validatedFile.kind,
        saved.size,
        now,
      )
    }
    db.prepare(`
      INSERT INTO group_reads (class_name, username, last_read_seq)
      VALUES (?, ?, ?)
      ON CONFLICT(class_name, username)
      DO UPDATE SET last_read_seq = CASE
        WHEN excluded.last_read_seq > group_reads.last_read_seq THEN excluded.last_read_seq
        ELSE group_reads.last_read_seq
      END
    `).run(name, myKey, seq)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    if (saved) deleteStoredFile(saved.storedName)
    throw err
  }

  return {
    ok: true,
    item: {
      id,
      seq,
      sender: 'me',
      senderName: user.displayName || user.username,
      senderRole: user.role,
      category,
      body: caption,
      attachment:
        saved && validatedFile
          ? {
              id: attachmentId,
              name: validatedFile.originalName,
              mime: validatedFile.mime,
              kind: validatedFile.kind,
              size: saved.size,
              url: `/api/portal/group-chat-files/${attachmentId}`,
            }
          : null,
      createdAt: now,
    },
  }
}

export function resolveGroupChatFile(user, fileId) {
  const row = db.prepare('SELECT * FROM group_attachments WHERE id = ?').get(fileId)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'فایل پیدا نشد.' }
  const access = classGroupAccess(user, row.class_name)
  if (!access.ok) {
    return { ok: false, status: 403, reason: 'forbidden', message: 'به این فایل دسترسی ندارید.' }
  }
  return { ok: true, file: row }
}

export function markGroupChatRead(user, className, lastSeq) {
  const access = classGroupAccess(user, className)
  if (!access.ok) return access
  const name = access.className
  const myKey = chatUserKey(user)
  const maxRow = db
    .prepare('SELECT COALESCE(MAX(seq), 0) AS maxSeq FROM group_messages WHERE class_name = ?')
    .get(name)
  const maxSeq = Number(maxRow?.maxSeq || 0)
  const requested = Number(lastSeq)
  const nextSeq = Number.isFinite(requested) ? Math.min(Math.max(0, Math.floor(requested)), maxSeq) : maxSeq
  if (nextSeq <= 0) return { ok: true, lastReadSeq: groupReadCursor(name, myKey) }
  db.prepare(`
    INSERT INTO group_reads (class_name, username, last_read_seq)
    VALUES (?, ?, ?)
    ON CONFLICT(class_name, username)
    DO UPDATE SET last_read_seq = CASE
      WHEN excluded.last_read_seq > group_reads.last_read_seq THEN excluded.last_read_seq
      ELSE group_reads.last_read_seq
    END
  `).run(name, myKey, nextSeq)
  return { ok: true, lastReadSeq: groupReadCursor(name, myKey) }
}
