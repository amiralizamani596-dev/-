import crypto from 'node:crypto'
import { db, weeklySchedule, deliverAnnouncement, rolesForAudience, getMeta, setMeta } from './db.js'
import { findUser, normalizeUsername } from './users.js'

const SESSION_TTL_MS = 1000 * 60 * 60 * 12 // 12 hours
const ALLOWED_ATTENDANCE = new Set(['present', 'absent', 'late'])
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

function parseScore(score, outOf) {
  const normalized = String(score ?? '')
    .replace(/[۰-۹]/g, (d) => FA_DIGITS.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/،/g, '.')
    .replace(/,/g, '.')
    .trim()
  if (!normalized || normalized === '-' || normalized === '—') return null
  const n = Number(normalized)
  if (Number.isNaN(n)) return null
  if (!outOf || outOf <= 0) return null
  return n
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

function mapStudentHomework(row, submission) {
  return {
    id: row.id,
    title: row.title,
    subject: row.subject || 'تکلیف',
    due: row.due,
    status: submission?.status || 'pending',
    teacher: row.teacher_name || 'دبیر',
    note: submission?.note || row.note || '',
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

function mapStudentMessage(row, username) {
  const read = Boolean(
    db.prepare('SELECT 1 AS ok FROM message_reads WHERE message_id = ? AND username = ?').get(row.id, username),
  )
  return {
    id: row.id,
    title: row.title,
    from: row.from_label,
    date: row.date,
    body: row.body,
    read,
  }
}

function getMessagesFor(role, username) {
  const rows = db
    .prepare(
      "SELECT * FROM messages WHERE recipient_role = ? AND (recipient_username = '' OR recipient_username = ?) ORDER BY seq DESC",
    )
    .all(role, username)
  return rows.map((row) => mapStudentMessage(row, username))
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

function teacherAttendanceData() {
  const className = getMeta('attendance.className', 'هشتم پویش')
  const date = getMeta('attendance.date', nowFaDate())
  const rows = db.prepare('SELECT * FROM attendance ORDER BY sort ASC, rowid ASC').all()
  return {
    className,
    date,
    students: rows.map((row) => ({ id: row.id, name: row.student_name, status: row.status })),
  }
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

function mapReport(row) {
  return {
    id: row.id,
    title: row.title,
    type: row.type,
    period: row.period,
    status: row.status,
    summary: row.summary,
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

// --- Bootstrap per role ---

export function getStudentBootstrap(user) {
  const className = String(user.className || '').trim()
  const homeworkRows = className
    ? db.prepare('SELECT * FROM homework WHERE class_name = ? ORDER BY seq DESC').all(className)
    : db.prepare('SELECT * FROM homework ORDER BY seq DESC').all()
  const getSubmission = db.prepare('SELECT * FROM homework_submissions WHERE homework_id = ? AND username = ?')

  const homework = homeworkRows.map((row) => mapStudentHomework(row, getSubmission.get(row.id, user.username)))

  const gradeRows = db
    .prepare('SELECT * FROM grades WHERE student_username = ? ORDER BY seq DESC')
    .all(user.username)

  return {
    profile: {
      name: user.displayName,
      className: className || '—',
      nationalId: '—',
      phone: '—',
    },
    schedule: weeklySchedule,
    homework,
    grades: gradeRows.map(mapStudentGrade),
    messages: getMessagesFor('student', user.username),
  }
}

export function getTeacherBootstrap(user) {
  return {
    profile: { name: user.displayName, lesson: 'ریاضی', phone: '—' },
    schedule: weeklySchedule,
    attendance: teacherAttendanceData(),
    grades: db.prepare('SELECT * FROM grades ORDER BY seq ASC').all().map(mapTeacherGrade),
    homework: db.prepare('SELECT * FROM homework ORDER BY seq DESC').all().map(mapTeacherHomework),
    messages: getMessagesFor('teacher', user.username),
  }
}

export function getAdminBootstrap() {
  return {
    profile: { name: 'مدیر مدرسه', roleTitle: 'مدیر مدرسه', phone: '—' },
    students: db.prepare('SELECT * FROM students ORDER BY seq DESC').all().map(mapStudent),
    classes: db.prepare('SELECT * FROM classes ORDER BY seq DESC').all().map(mapClass),
    announcements: db.prepare('SELECT * FROM announcements ORDER BY seq DESC').all().map(mapAnnouncement),
    reports: db.prepare('SELECT * FROM reports ORDER BY seq DESC').all().map(mapReport),
  }
}

// --- Student mutations ---

function findHomework(id) {
  return db.prepare('SELECT * FROM homework WHERE id = ?').get(id)
}

export function submitHomework(username, homeworkId, { note } = {}) {
  const user = findUser(username)
  const hw = findHomework(homeworkId)
  if (!hw) return { ok: false, status: 404, reason: 'not_found', message: 'تکلیف پیدا نشد.' }

  const userClass = String(user?.className || '').trim()
  if (userClass && hw.class_name !== userClass) {
    return { ok: false, status: 403, reason: 'forbidden', message: 'این تکلیف برای کلاس شما نیست.' }
  }

  const visitNote = typeof note === 'string' ? note.trim() : ''
  const submittedAt = new Date().toISOString()
  db.prepare(`
    INSERT INTO homework_submissions (homework_id, username, status, note, submitted_at)
    VALUES (?, ?, 'submitted', ?, ?)
    ON CONFLICT(homework_id, username)
    DO UPDATE SET status = 'submitted', note = excluded.note, submitted_at = excluded.submitted_at
  `).run(hw.id, username, visitNote, submittedAt)

  const submission = db.prepare('SELECT * FROM homework_submissions WHERE homework_id = ? AND username = ?').get(hw.id, username)
  return { ok: true, item: mapStudentHomework(hw, submission) }
}

export function markMessageRead(role, username, messageId) {
  const row = db
    .prepare(
      "SELECT * FROM messages WHERE id = ? AND recipient_role = ? AND (recipient_username = '' OR recipient_username = ?)",
    )
    .get(messageId, role, username)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'پیام پیدا نشد.' }
  db.prepare('INSERT OR IGNORE INTO message_reads (message_id, username) VALUES (?, ?)').run(row.id, username)
  return { ok: true, item: mapStudentMessage(row, username) }
}

// --- Teacher mutations ---

export function saveAttendance({ className, date, students }) {
  const update = db.prepare('UPDATE attendance SET status = ? WHERE id = ?')
  db.exec('BEGIN')
  try {
    for (const s of students) {
      if (!s || !ALLOWED_ATTENDANCE.has(s.status)) continue
      update.run(s.status, s.id)
    }
    if (typeof className === 'string' && className.trim()) setMeta('attendance.className', className.trim())
    if (typeof date === 'string' && date.trim()) setMeta('attendance.date', date.trim())
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
  return { ok: true, attendance: teacherAttendanceData() }
}

export function updateGrade(id, { score, outOf }) {
  const row = db.prepare('SELECT * FROM grades WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'نمره پیدا نشد.' }
  const scoreText = String(score ?? '').trim()
  const outNum = Number(outOf)
  if (!scoreText) return { ok: false, status: 400, reason: 'invalid_payload', message: 'نمره الزامی است.' }
  if (![5, 10, 20].includes(outNum)) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: 'مقیاس نمره نامعتبر است.' }
  }
  const normalized = scoreText
    .replace(/[۰-۹]/g, (d) => FA_DIGITS.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/،/g, '.')
    .replace(/,/g, '.')
  const n = Number(normalized)
  if (Number.isNaN(n) || n < 0 || n > outNum) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: `نمره باید بین ۰ تا ${outNum} باشد.` }
  }
  db.prepare('UPDATE grades SET score = ?, out_of = ? WHERE id = ?').run(scoreText, outNum, row.id)
  const updated = db.prepare('SELECT * FROM grades WHERE id = ?').get(row.id)
  return { ok: true, item: mapTeacherGrade(updated) }
}

export function addHomework(user, { title, className, due, subject, note }) {
  const now = new Date().toISOString()
  const item = {
    id: uid('th'),
    title: String(title).trim(),
    subject: String(subject || 'تکلیف').trim() || 'تکلیف',
    className: String(className).trim(),
    due: String(due).trim(),
    note: String(note || '').trim(),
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

export function addStudent({ name, className, contact }) {
  const id = uid('st')
  db.prepare(`
    INSERT INTO students (id, name, class_name, average, status, contact)
    VALUES (?, ?, ?, '—', 'active', ?)
  `).run(id, String(name).trim(), String(className).trim(), String(contact || '—').trim() || '—')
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
  for (const k of ['name', 'className', 'average', 'status', 'contact']) {
    if (typeof patch[k] === 'string' && patch[k].trim()) next[k] = patch[k].trim()
  }
  db.prepare('UPDATE students SET name = ?, class_name = ?, average = ?, status = ?, contact = ? WHERE id = ?').run(
    next.name,
    next.className,
    next.average,
    next.status,
    next.contact,
    id,
  )
  const updated = db.prepare('SELECT * FROM students WHERE id = ?').get(id)
  return { ok: true, item: mapStudent(updated) }
}

export function deleteStudent(id) {
  const result = db.prepare('DELETE FROM students WHERE id = ?').run(id)
  if (result.changes === 0) return { ok: false, status: 404, reason: 'not_found', message: 'دانش‌آموز پیدا نشد.' }
  return { ok: true, id }
}

export function addClass({ name, grade, teacher }) {
  const id = uid('cl')
  db.prepare(`
    INSERT INTO classes (id, name, grade, teacher, students, schedule, status)
    VALUES (?, ?, ?, ?, 0, '—', 'active')
  `).run(id, String(name).trim(), String(grade || '—').trim(), String(teacher || '—').trim())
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
  for (const k of ['name', 'grade', 'teacher', 'schedule', 'status']) {
    if (typeof patch[k] === 'string' && patch[k].trim()) next[k] = patch[k].trim()
  }
  if (typeof patch.students === 'number') next.students = patch.students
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

export function addAnnouncement({ title, audience, body, status }) {
  const id = uid('an')
  const item = {
    id,
    title: String(title).trim(),
    audience: String(audience || 'همه').trim(),
    date: nowFaDate(),
    status: status === 'draft' ? 'draft' : 'sent',
    body: String(body || '').trim(),
  }
  db.prepare(`
    INSERT INTO announcements (id, title, audience, date, status, body)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(item.id, item.title, item.audience, item.date, item.status, item.body)
  if (item.status === 'sent') deliverAnnouncement(item)
  return { ok: true, item }
}

export function updateAnnouncement(id, patch = {}) {
  const row = db.prepare('SELECT * FROM announcements WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'اعلان پیدا نشد.' }
  const next = { ...mapAnnouncement(row) }
  for (const k of ['title', 'audience', 'body', 'status', 'date']) {
    if (typeof patch[k] === 'string' && patch[k].trim()) next[k] = patch[k].trim()
  }
  if (next.status !== 'draft' && next.status !== 'sent') next.status = row.status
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
      if (!allowedRoles.includes(msg.recipient_role)) {
        db.prepare('DELETE FROM messages WHERE id = ?').run(msg.id)
        db.prepare('DELETE FROM message_reads WHERE message_id = ?').run(msg.id)
      }
    }
  } else {
    const delivered = db.prepare('SELECT id FROM messages WHERE source_announcement_id = ?').all(id)
    for (const msg of delivered) {
      db.prepare('DELETE FROM messages WHERE id = ?').run(msg.id)
      db.prepare('DELETE FROM message_reads WHERE message_id = ?').run(msg.id)
    }
  }

  return { ok: true, item: next }
}

export function refreshReport(id) {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(id)
  if (!row) return { ok: false, status: 404, reason: 'not_found', message: 'گزارش پیدا نشد.' }
  const summary = row.summary || 'گزارش به‌روزرسانی شد.'
  db.prepare("UPDATE reports SET status = 'ready', summary = ? WHERE id = ?").run(summary, id)
  const updated = db.prepare('SELECT * FROM reports WHERE id = ?').get(id)
  return { ok: true, item: mapReport(updated) }
}
