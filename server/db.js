import fs from 'node:fs'
import path from 'node:path'
import bcrypt from 'bcryptjs'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const DATA_DIR = path.join(__dirname, 'data')
export const DB_FILE = process.env.DB_PATH || path.join(DATA_DIR, 'madreseyar.db')
const LEGACY_USERS_FILE = path.join(DATA_DIR, 'users.json')
const SALT_ROUNDS = 10

fs.mkdirSync(path.dirname(DB_FILE), { recursive: true })

export const db = new DatabaseSync(DB_FILE)

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    username_key TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL,
    display_name TEXT NOT NULL,
    class_name TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    role TEXT NOT NULL,
    display_name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS classes (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    grade TEXT NOT NULL DEFAULT '—',
    teacher TEXT NOT NULL DEFAULT '—',
    students INTEGER NOT NULL DEFAULT 0,
    schedule TEXT NOT NULL DEFAULT '—',
    status TEXT NOT NULL DEFAULT 'active'
  );

  CREATE TABLE IF NOT EXISTS students (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    average TEXT NOT NULL DEFAULT '—',
    status TEXT NOT NULL DEFAULT 'active',
    contact TEXT NOT NULL DEFAULT '—'
  );

  CREATE TABLE IF NOT EXISTS homework (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT 'تکلیف',
    class_name TEXT NOT NULL,
    due TEXT NOT NULL,
    note TEXT NOT NULL DEFAULT '',
    teacher_name TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS homework_submissions (
    homework_id TEXT NOT NULL,
    username TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'submitted',
    note TEXT NOT NULL DEFAULT '',
    submitted_at TEXT,
    PRIMARY KEY (homework_id, username)
  );

  CREATE TABLE IF NOT EXISTS grades (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    student_username TEXT NOT NULL DEFAULT '',
    student_name TEXT NOT NULL,
    class_name TEXT NOT NULL,
    subject TEXT NOT NULL DEFAULT '',
    assessment TEXT NOT NULL,
    date TEXT NOT NULL,
    score TEXT NOT NULL DEFAULT '-',
    out_of INTEGER NOT NULL DEFAULT 20,
    teacher_name TEXT NOT NULL DEFAULT '',
    created_by TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS attendance (
    id TEXT PRIMARY KEY,
    class_name TEXT NOT NULL,
    date TEXT NOT NULL,
    student_name TEXT NOT NULL,
    student_username TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'present',
    sort INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS messages (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    recipient_role TEXT NOT NULL,
    recipient_username TEXT NOT NULL DEFAULT '',
    from_label TEXT NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    date TEXT NOT NULL,
    source_announcement_id TEXT
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_announcement
    ON messages(source_announcement_id, recipient_role)
    WHERE source_announcement_id IS NOT NULL;

  CREATE TABLE IF NOT EXISTS message_reads (
    message_id TEXT NOT NULL,
    username TEXT NOT NULL,
    PRIMARY KEY (message_id, username)
  );

  CREATE TABLE IF NOT EXISTS announcements (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    audience TEXT NOT NULL,
    date TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'draft',
    body TEXT NOT NULL DEFAULT ''
  );

  CREATE TABLE IF NOT EXISTS reports (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    type TEXT NOT NULL,
    period TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'ready',
    summary TEXT NOT NULL DEFAULT ''
  );
`)

export const weeklySchedule = [
  { day: 'شنبه', items: ['زنگ اول: فیزیک', 'زنگ دوم: تربیت بدنی', 'زنگ سوم: تفکر و سبک زندگی'] },
  { day: 'یکشنبه', items: ['زنگ اول: ادبیات فارسی', 'زنگ دوم: مطالعات اجتماعی', 'زنگ سوم: شیمی', 'زنگ چهارم: زبان انگلیسی'] },
  { day: 'دوشنبه', items: ['زنگ اول: ریاضی', 'زنگ دوم: قرآن', 'زنگ سوم: ریاضی', 'زنگ چهارم: عربی'] },
  { day: 'سه‌شنبه', items: ['زنگ اول: ادبیات فارسی', 'زنگ دوم: کار و فناوری', 'زنگ سوم: مطالعات اجتماعی/نگارش', 'زنگ چهارم: دینی'] },
  { day: 'چهارشنبه', items: ['زنگ اول: فرهنگ و هنر', 'زنگ دوم: ریاضی', 'زنگ سوم: زیست'] },
  { day: 'پنجشنبه', items: ['کلاسی ندارید'] },
  { day: 'جمعه', items: ['کلاسی ندارید'] },
]

const DEMO_USERS = [
  { username: 'student', password: '1234', role: 'student', displayName: 'دانش‌آموز نمونه', className: 'هشتم پویش' },
  { username: 'teacher', password: '1234', role: 'teacher', displayName: 'دبیر نمونه', className: '' },
  { username: 'admin', password: '1234', role: 'admin', displayName: 'مدیر مدرسه', className: '' },
]

function seedUsers() {
  const insert = db.prepare(`
    INSERT INTO users (id, username, username_key, password_hash, role, display_name, class_name, active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)

  let imported = []
  try {
    if (fs.existsSync(LEGACY_USERS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LEGACY_USERS_FILE, 'utf8'))
      if (Array.isArray(parsed)) imported = parsed
    }
  } catch {
    imported = []
  }

  if (imported.length) {
    imported.forEach((u, index) => {
      const username = String(u.username || '').trim()
      if (!username) return
      const usernameKey = String(u.usernameKey || username).toLowerCase()
      const role = ['student', 'teacher', 'admin'].includes(u.role) ? u.role : 'student'
      let className = String(u.className || '').trim()
      if (usernameKey === 'student' && !className) className = 'هشتم پویش'
      const passwordHash = u.passwordHash || bcrypt.hashSync('1234', SALT_ROUNDS)
      insert.run(
        u.id || `usr-import-${index + 1}`,
        username,
        usernameKey,
        passwordHash,
        role,
        String(u.displayName || '').trim() || username,
        className,
        u.active === false ? 0 : 1,
        u.createdAt || new Date().toISOString(),
      )
    })
    return
  }

  DEMO_USERS.forEach((u, index) => {
    insert.run(
      `usr-demo-${index + 1}`,
      u.username,
      u.username.toLowerCase(),
      bcrypt.hashSync(u.password, SALT_ROUNDS),
      u.role,
      u.displayName,
      u.className,
      1,
      new Date().toISOString(),
    )
  })
}

function seedPortalData() {
  const insertClass = db.prepare(`
    INSERT INTO classes (id, name, grade, teacher, students, schedule, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  ;[
    ['cl-1', 'هشتم پویش', 'پایه هشتم', 'خانم کریمی', 24, 'شنبه تا چهارشنبه - ۴ زنگ', 'active'],
    ['cl-2', 'نهم تلاش', 'پایه نهم', 'آقای مرادی', 22, 'شنبه، دوشنبه، چهارشنبه - ۳ زنگ', 'active'],
    ['cl-3', 'هفتم امید', 'پایه هفتم', 'خانم احمدی', 26, 'یکشنبه تا چهارشنبه - ۴ زنگ', 'active'],
  ].forEach((row) => insertClass.run(...row))

  const insertStudent = db.prepare(`
    INSERT INTO students (id, name, class_name, average, status, contact)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  ;[
    ['st-1', 'علی رضایی', 'هشتم پویش', '۱۸.۹', 'active', '۰۹۱۲۳۴۵۶۷۸۹'],
    ['st-2', 'مریم کاظمی', 'هشتم پویش', '۱۹.۳', 'active', '۰۹۱۲۷۶۵۴۳۲۱'],
    ['st-3', 'سینا احمدی', 'نهم تلاش', '۱۶.۸', 'leave', '۰۹۱۲۹۸۷۶۵۴۳'],
    ['st-4', 'نگار حسینی', 'هفتم امید', '۱۷.۵', 'active', '۰۹۱۲۰۰۱۱۲۲۳'],
  ].forEach((row) => insertStudent.run(...row))

  const insertHomework = db.prepare(`
    INSERT INTO homework (id, title, subject, class_name, due, note, teacher_name, created_by, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  const now = new Date().toISOString()
  ;[
    ['th-1', 'تمرین‌های فصل ۳', 'ریاضی', 'هشتم پویش', '۱۴۰۵/۰۹/۰۳', 'تمرین‌های ۱ تا ۱۰ در دفتر نوشته شود.', 'خانم کریمی', 'teacher', 'active'],
    ['th-2', 'جزوه جمع‌بندی فیزیک', 'فیزیک', 'نهم تلاش', '۱۴۰۵/۰۹/۰۴', 'جزوه جمع‌بندی را مطالعه کنید.', 'آقای مرادی', 'teacher', 'review'],
    ['th-3', 'پروژه تحقیق علوم', 'علوم', 'هشتم پویش', '۱۴۰۵/۰۸/۲۹', 'پروژه تحقیقی کلاسی.', 'خانم کریمی', 'teacher', 'closed'],
    ['hw-4', 'پرسش‌های کتبی درس ۵', 'مطالعات اجتماعی', 'هشتم پویش', '۱۴۰۵/۰۹/۰۷', 'پاسخ‌ها کامل و خوانا نوشته شود.', 'آقای حسینی', 'teacher', 'active'],
    ['hw-3', 'خلاصه‌نویسی درس ۴', 'ادبیات فارسی', 'هشتم پویش', '۱۴۰۵/۰۹/۰۲', 'خلاصه حداقل یک صفحه باشد.', 'خانم احمدی', 'teacher', 'active'],
    ['hw-2', 'گزارش آزمایش حرکت', 'فیزیک', 'هشتم پویش', '۱۴۰۵/۰۹/۰۵', 'فایل گزارش در کلاس ارائه می‌شود.', 'آقای مرادی', 'teacher', 'active'],
    ['hw-1', 'حل تمرین‌های فصل ۳', 'ریاضی', 'هشتم پویش', '۱۴۰۵/۰۹/۰۳', 'تمرین‌های ۱ تا ۱۰ در دفتر نوشته شود.', 'خانم کریمی', 'teacher', 'active'],
  ].forEach(([id, title, subject, className, due, note, teacherName, createdBy, status]) => {
    insertHomework.run(id, title, subject, className, due, note, teacherName, createdBy, status, now)
  })

  const insertSubmission = db.prepare(`
    INSERT INTO homework_submissions (homework_id, username, status, note, submitted_at)
    VALUES (?, ?, ?, ?, ?)
  `)
  insertSubmission.run('hw-2', 'student', 'submitted', '', now)
  insertSubmission.run('hw-3', 'student', 'late', '', now)
  insertSubmission.run('th-3', 'student', 'submitted', '', now)

  const insertGrade = db.prepare(`
    INSERT INTO grades (id, student_username, student_name, class_name, subject, assessment, date, score, out_of, teacher_name, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `)
  ;[
    ['tg-1', 'student', 'علی رضایی', 'هشتم پویش', 'ریاضی', 'آزمون فصل ۳ ریاضی', '۱۴۰۵/۰۹/۰۱', '۱۹', 20, 'دبیر نمونه', 'teacher'],
    ['tg-2', '', 'مریم کاظمی', 'هشتم پویش', 'ریاضی', 'آزمون فصل ۳ ریاضی', '۱۴۰۵/۰۹/۰۱', '۱۸', 20, 'دبیر نمونه', 'teacher'],
    ['tg-3', '', 'سینا احمدی', 'هشتم پویش', 'ریاضی', 'کوییز هفتگی', '۱۴۰۵/۰۸/۲۸', '۸', 10, 'دبیر نمونه', 'teacher'],
    ['tg-4', '', 'نگار حسینی', 'هشتم پویش', 'ریاضی', 'فعالیت کلاسی', '۱۴۰۵/۰۸/۲۷', '-', 20, 'دبیر نمونه', 'teacher'],
    ['gr-1', 'student', 'علی رضایی', 'هشتم پویش', 'ریاضی', 'آزمون فصل ۲', '۱۴۰۵/۰۸/۲۰', '19', 20, 'خانم کریمی', 'teacher'],
    ['gr-2', 'student', 'علی رضایی', 'هشتم پویش', 'فیزیک', 'کوییز درس ۳', '۱۴۰۵/۰۸/۲۵', '17', 20, 'آقای مرادی', 'teacher'],
    ['gr-3', 'student', 'علی رضایی', 'هشتم پویش', 'ادبیات فارسی', 'املا و نگارش', '۱۴۰۵/۰۸/۱۸', '18.5', 20, 'خانم احمدی', 'teacher'],
    ['gr-4', 'student', 'علی رضایی', 'هشتم پویش', 'شیمی', 'آزمون میان‌ترم', '۱۴۰۵/۰۸/۲۸', '16', 20, 'دبیر نمونه', 'teacher'],
  ].forEach((row) => insertGrade.run(...row))

  const insertAttendance = db.prepare(`
    INSERT INTO attendance (id, class_name, date, student_name, student_username, status, sort)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  ;[
    ['att-1', 'علی رضایی', 'student', 'present'],
    ['att-2', 'مریم کاظمی', '', 'present'],
    ['att-3', 'سینا احمدی', '', 'late'],
    ['att-4', 'نگار حسینی', '', 'absent'],
    ['att-5', 'پارسا محمدی', '', 'present'],
    ['att-6', 'الهام کریمی', '', 'present'],
  ].forEach(([id, name, username, status], index) => {
    insertAttendance.run(id, 'هشتم پویش', '۱۴۰۵/۰۹/۰۱', name, username, status, index)
  })
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('attendance.className', 'هشتم پویش')").run()
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('attendance.date', '۱۴۰۵/۰۹/۰۱')").run()

  const insertMessage = db.prepare(`
    INSERT INTO messages (id, recipient_role, recipient_username, from_label, title, body, date, source_announcement_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)
  ;[
    ['msg-1', 'student', '', 'خانم کریمی (ریاضی)', 'یادآوری آزمون ریاضی', 'آزمون فصل ۳ روز دوشنبه برگزار می‌شود. تمرین‌های پایان فصل را مرور کنید.', '۱۴۰۵/۰۸/۳۰'],
    ['msg-2', 'student', '', 'معاون آموزشی', 'برنامه کلاس جبرانی', 'کلاس جبرانی فیزیک روز چهارشنبه ساعت سوم در آزمایشگاه برگزار می‌شود.', '۱۴۰۵/۰۸/۲۹'],
    ['msg-3', 'student', '', 'آقای مرادی (فیزیک)', 'تأیید دریافت تکلیف', 'گزارش آزمایش شما دریافت شد. نتیجه بررسی به‌زودی اعلام می‌شود.', '۱۴۰۵/۰۸/۲۷'],
    ['tm-1', 'teacher', '', 'ولی دانش‌آموز: علی رضایی', 'سؤال درباره تکلیف ریاضی', 'سلام، لطفاً در مورد نحوه تحویل تمرین‌های فصل ۳ راهنمایی بفرمایید.', '۱۴۰۵/۰۸/۳۰'],
    ['tm-2', 'teacher', '', 'معاون آموزشی', 'هماهنگی کلاس جبرانی', 'کلاس جبرانی این هفته طبق برنامه جدید برگزار می‌شود. لطفاً حضور دانش‌آموزان را اطلاع‌رسانی کنید.', '۱۴۰۵/۰۸/۲۹'],
    ['tm-3', 'teacher', '', 'مدیر مدرسه', 'گزارش وضعیت کلاس', 'لطفاً گزارش کوتاه عملکرد کلاس هشتم پویش را تا پایان هفته ارسال کنید.', '۱۴۰۵/۰۸/۲۸'],
  ].forEach(([id, role, uname, from, title, body, date]) => {
    insertMessage.run(id, role, uname, from, title, body, date, null)
  })
  const markRead = db.prepare('INSERT OR IGNORE INTO message_reads (message_id, username) VALUES (?, ?)')
  markRead.run('msg-3', 'student')
  markRead.run('tm-3', 'teacher')

  const insertAnnouncement = db.prepare(`
    INSERT INTO announcements (id, title, audience, date, status, body)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  ;[
    ['an-1', 'برگزاری جلسه اولیا', 'اولیا و دبیران', '۱۴۰۵/۰۹/۰۴', 'sent', 'جلسه عمومی اولیا روز چهارشنبه ساعت ۱۷ در سالن مدرسه برگزار می‌شود.'],
    ['an-2', 'تغییر برنامه امتحانات میان‌ترم', 'دانش‌آموزان پایه هشتم و نهم', '۱۴۰۵/۰۹/۰۲', 'sent', 'برنامه امتحانات میان‌ترم با تغییرات جدید در سامانه منتشر شد.'],
    ['an-3', 'یادآوری ثبت نمرات مستمر', 'دبیران', '۱۴۰۵/۰۹/۰۱', 'draft', 'لطفاً نمرات مستمر کلاس‌ها تا پایان هفته در سامانه ثبت شود.'],
  ].forEach((row) => insertAnnouncement.run(...row))

  const insertReport = db.prepare(`
    INSERT INTO reports (id, title, type, period, status, summary)
    VALUES (?, ?, ?, ?, ?, ?)
  `)
  ;[
    ['rp-1', 'گزارش حضور و غیاب هفتگی', 'حضور و غیاب', 'هفته چهارم آبان ۱۴۰۵', 'ready', 'میانگین حضور مدرسه ۹۶٪ و ۸ مورد غیبت ثبت شده است.'],
    ['rp-2', 'گزارش عملکرد تحصیلی پایه هشتم', 'عملکرد تحصیلی', 'آبان ۱۴۰۵', 'ready', 'میانگین نمرات پایه هشتم ۱۸.۱ و روند پیشرفت مثبت است.'],
    ['rp-3', 'گزارش فعالیت دبیران', 'فعالیت آموزشی', 'آبان ۱۴۰۵', 'in-progress', 'در حال جمع‌آوری اطلاعات ثبت تکالیف، نمرات و بازخورد کلاس‌ها.'],
  ].forEach((row) => insertReport.run(...row))
}

export function rolesForAudience(audience) {
  const text = String(audience || '')
  const roles = new Set()
  if (text.includes('دانش‌آموز') || text.includes('همه') || text.includes('اولیا')) roles.add('student')
  if (text.includes('دبیر') || text.includes('معلم') || text.includes('همه') || text.includes('کارکنان')) roles.add('teacher')
  if (!roles.size) {
    roles.add('student')
    roles.add('teacher')
  }
  return [...roles]
}

export function deliverAnnouncement(announcement) {
  if (!announcement || announcement.status !== 'sent') return
  const insert = db.prepare(`
    INSERT OR IGNORE INTO messages (id, recipient_role, recipient_username, from_label, title, body, date, source_announcement_id)
    VALUES (?, ?, '', 'مدیر مدرسه', ?, ?, ?, ?)
  `)
  for (const role of rolesForAudience(announcement.audience)) {
    insert.run(
      `ann-${announcement.id}-${role}`,
      role,
      announcement.title,
      announcement.body,
      announcement.date,
      announcement.id,
    )
  }
}

function seedAll() {
  seedUsers()
  seedPortalData()
  const sent = db.prepare("SELECT id, title, audience, date, status, body FROM announcements WHERE status = 'sent'").all()
  for (const announcement of sent) deliverAnnouncement(announcement)
}

function ensureSeeded() {
  const row = db.prepare("SELECT value FROM meta WHERE key = 'seeded'").get()
  if (row) return
  db.exec('BEGIN')
  try {
    seedAll()
    db.prepare("INSERT INTO meta (key, value) VALUES ('seeded', ?)").run(new Date().toISOString())
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

ensureSeeded()

export function getMeta(key, fallback = '') {
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key)
  return row ? row.value : fallback
}

export function setMeta(key, value) {
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(
    key,
    String(value ?? ''),
  )
}

export function closeDb() {
  try {
    db.close()
  } catch {
    // already closed
  }
}
