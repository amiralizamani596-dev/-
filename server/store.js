import crypto from 'node:crypto'
import { db, deliverAnnouncement, rolesForAudience, getMeta, setMeta, getWeeklySchedule } from './db.js'
import { findUser, normalizeUsername, publicProfile } from './users.js'
import { validateText, validatePhone } from './validation.js'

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

function teacherAttendanceData() {
  const className = getMeta('attendance.className', 'هشتم پویش')
  const date = getMeta('attendance.date', nowFaDate())
  ensureAttendanceRows(className, date)
  const rows = db
    .prepare('SELECT * FROM attendance WHERE class_name = ? AND date = ? ORDER BY sort ASC, rowid ASC')
    .all(className, date)
  return {
    className,
    date,
    students: rows.map((row) => ({ id: row.id, name: row.student_name, status: row.status })),
  }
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
  const homeworkRows = className
    ? db.prepare('SELECT * FROM homework WHERE class_name = ? ORDER BY seq DESC').all(className)
    : db.prepare('SELECT * FROM homework ORDER BY seq DESC').all()
  const getSubmission = db.prepare('SELECT * FROM homework_submissions WHERE homework_id = ? AND username = ?')
  const homework = homeworkRows.map((row) => mapStudentHomework(row, getSubmission.get(row.id, user.username)))

  return {
    profile: { ...publicProfile(user), className: className || '—' },
    settings: user.settings,
    schedule: getWeeklySchedule(),
    homework,
    grades: studentGradeRowsFor(user).map(mapStudentGrade),
    attendance: studentAttendanceFor(user),
    messages: getMessagesFor('student', user.username),
  }
}

export function getTeacherBootstrap(user) {
  return {
    profile: { ...publicProfile(user), lesson: '' },
    settings: user.settings,
    schedule: getWeeklySchedule(),
    students: db.prepare('SELECT * FROM students ORDER BY seq DESC').all().map(mapStudent),
    attendance: teacherAttendanceData(),
    grades: db.prepare('SELECT * FROM grades ORDER BY seq ASC').all().map(mapTeacherGrade),
    homework: db.prepare('SELECT * FROM homework ORDER BY seq DESC').all().map(mapTeacherHomework),
    messages: getMessagesFor('teacher', user.username),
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

  const noteCheck = validateText(note, { label: 'متن توضیح', max: 1000, required: false })
  if (!noteCheck.ok) {
    return { ok: false, status: 400, reason: 'invalid_payload', message: noteCheck.message }
  }
  const visitNote = noteCheck.value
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
  return { ok: true, attendance: teacherAttendanceData() }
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
  db.exec('BEGIN')
  try {
    db.prepare('DELETE FROM homework_submissions WHERE homework_id = ?').run(id)
    db.prepare('DELETE FROM homework WHERE id = ?').run(id)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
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
