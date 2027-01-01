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
    contact TEXT NOT NULL DEFAULT '—',
    username TEXT NOT NULL DEFAULT ''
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

  CREATE TABLE IF NOT EXISTS homework_files (
    id TEXT PRIMARY KEY,
    homework_id TEXT NOT NULL,
    username TEXT NOT NULL,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_homework_files_hw_user
    ON homework_files(homework_id, username);

  CREATE TABLE IF NOT EXISTS conversations (
    id TEXT PRIMARY KEY,
    user_a TEXT NOT NULL,
    user_b TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE(user_a, user_b)
  );

  CREATE TABLE IF NOT EXISTS chat_messages (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    conversation_id TEXT NOT NULL,
    sender TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_chat_messages_conv
    ON chat_messages(conversation_id, seq);

  CREATE TABLE IF NOT EXISTS chat_reads (
    conversation_id TEXT NOT NULL,
    username TEXT NOT NULL,
    last_read_seq INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (conversation_id, username)
  );

  CREATE TABLE IF NOT EXISTS chat_attachments (
    id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL UNIQUE,
    conversation_id TEXT NOT NULL,
    uploader TEXT NOT NULL,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    kind TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_chat_attachments_conv
    ON chat_attachments(conversation_id);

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

  CREATE TABLE IF NOT EXISTS message_replies (
    id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL,
    username TEXT NOT NULL,
    author_name TEXT NOT NULL DEFAULT '',
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS schedules (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    day TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0,
    title TEXT NOT NULL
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

  CREATE TABLE IF NOT EXISTS parent_links (
    parent_username TEXT NOT NULL,
    student_username TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (parent_username, student_username)
  );

  CREATE TABLE IF NOT EXISTS group_messages (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    class_name TEXT NOT NULL,
    sender TEXT NOT NULL,
    sender_name TEXT NOT NULL DEFAULT '',
    sender_role TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'normal',
    body TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_group_messages_class
    ON group_messages(class_name, seq);

  CREATE TABLE IF NOT EXISTS group_reads (
    class_name TEXT NOT NULL,
    username TEXT NOT NULL,
    last_read_seq INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (class_name, username)
  );

  CREATE TABLE IF NOT EXISTS group_attachments (
    id TEXT PRIMARY KEY,
    message_id TEXT NOT NULL UNIQUE,
    class_name TEXT NOT NULL,
    uploader TEXT NOT NULL,
    original_name TEXT NOT NULL,
    stored_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    kind TEXT NOT NULL,
    size INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_group_attachments_class
    ON group_attachments(class_name);
`)

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all().map((c) => c.name)
  if (!columns.includes(column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`)
  }
}

// Lightweight forward-only migrations for databases created by older versions.
ensureColumn('users', 'phone', "TEXT NOT NULL DEFAULT ''")
ensureColumn('users', 'settings', "TEXT NOT NULL DEFAULT '{}'")
ensureColumn('students', 'username', "TEXT NOT NULL DEFAULT ''")

export const weeklySchedule = [
  { day: 'شنبه', items: ['زنگ اول: فیزیک', 'زنگ دوم: تربیت بدنی', 'زنگ سوم: تفکر و سبک زندگی'] },
  { day: 'یکشنبه', items: ['زنگ اول: ادبیات فارسی', 'زنگ دوم: مطالعات اجتماعی', 'زنگ سوم: شیمی', 'زنگ چهارم: زبان انگلیسی'] },
  { day: 'دوشنبه', items: ['زنگ اول: ریاضی', 'زنگ دوم: قرآن', 'زنگ سوم: ریاضی', 'زنگ چهارم: عربی'] },
  { day: 'سه‌شنبه', items: ['زنگ اول: ادبیات فارسی', 'زنگ دوم: کار و فناوری', 'زنگ سوم: مطالعات اجتماعی/نگارش', 'زنگ چهارم: دینی'] },
  { day: 'چهارشنبه', items: ['زنگ اول: فرهنگ و هنر', 'زنگ دوم: ریاضی', 'زنگ سوم: زیست'] },
  { day: 'پنجشنبه', items: ['کلاسی ندارید'] },
  { day: 'جمعه', items: ['کلاسی ندارید'] },
]

function seedSchedule() {
  const count = Number(db.prepare('SELECT COUNT(*) AS count FROM schedules').get()?.count || 0)
  if (count > 0) return
  const insert = db.prepare('INSERT INTO schedules (day, sort, title) VALUES (?, ?, ?)')
  weeklySchedule.forEach((row, dayIndex) => {
    row.items.forEach((title, itemIndex) => {
      insert.run(row.day, dayIndex * 100 + itemIndex, title)
    })
  })
}

export function getWeeklySchedule() {
  const rows = db.prepare('SELECT day, title FROM schedules ORDER BY sort ASC, id ASC').all()
  const map = new Map()
  for (const row of rows) {
    if (!map.has(row.day)) map.set(row.day, [])
    map.get(row.day).push(row.title)
  }
  return [...map.entries()].map(([day, items]) => ({ day, items }))
}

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
      const role = ['student', 'teacher', 'admin', 'parent'].includes(u.role) ? u.role : 'student'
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
    INSERT INTO students (id, name, class_name, average, status, contact, username)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `)
  ;[
    ['st-1', 'علی رضایی', 'هشتم پویش', '۱۸.۹', 'active', '۰۹۱۲۳۴۵۶۷۸۹', 'student'],
    ['st-2', 'مریم کاظمی', 'هشتم پویش', '۱۹.۳', 'active', '۰۹۱۲۷۶۵۴۳۲۱', ''],
    ['st-3', 'سینا احمدی', 'نهم تلاش', '۱۶.۸', 'leave', '۰۹۱۲۹۸۷۶۵۴۳', ''],
    ['st-4', 'نگار حسینی', 'هفتم امید', '۱۷.۵', 'active', '۰۹۱۲۰۰۱۱۲۲۳', ''],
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
  ].forEach(([id, name, username, status], index) => {
    insertAttendance.run(id, 'هشتم پویش', '۱۴۰۵/۰۹/۰۱', name, username, status, index)
  })
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('attendance.className', 'هشتم پویش')").run()
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('attendance.date', '۱۴۰۵/۰۹/۰۱')").run()

}

export function rolesForAudience(audience) {
  const text = String(audience || '')
  const roles = new Set()
  if (text.includes('دانش‌آموز') || text.includes('همه') || text.includes('اولیا')) roles.add('student')
  if (text.includes('دبیر') || text.includes('معلم') || text.includes('همه') || text.includes('کارکنان')) roles.add('teacher')
  if (
    text.includes('اولیا') ||
    text.includes('والدین') ||
    text.includes('خانواده') ||
    text.includes('همه')
  ) {
    roles.add('parent')
  }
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
  seedSchedule()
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

// One-time cleanup: previous versions seeded fictional inbox messages,
// announcements and reports. Those rows were not created by any real user,
// so remove them and link the demo student account to its roster row.
function runDataMigrations() {
  const flag = db.prepare("SELECT value FROM meta WHERE key = 'migration.cleanup_fake_seed_v1'").get()
  if (flag) {
    seedSchedule()
    return
  }
  db.exec('BEGIN')
  try {
    db.prepare(`
      DELETE FROM message_replies WHERE message_id IN (
        SELECT id FROM messages WHERE id IN ('msg-1','msg-2','msg-3','tm-1','tm-2','tm-3')
          OR id LIKE 'ann-an-%' OR source_announcement_id IN ('an-1','an-2','an-3')
      )
    `).run()
    db.prepare(`
      DELETE FROM message_reads WHERE message_id IN (
        SELECT id FROM messages WHERE id IN ('msg-1','msg-2','msg-3','tm-1','tm-2','tm-3')
          OR id LIKE 'ann-an-%' OR source_announcement_id IN ('an-1','an-2','an-3')
      )
    `).run()
    db.prepare(`
      DELETE FROM messages WHERE id IN ('msg-1','msg-2','msg-3','tm-1','tm-2','tm-3')
        OR id LIKE 'ann-an-%' OR source_announcement_id IN ('an-1','an-2','an-3')
    `).run()
    db.prepare("DELETE FROM announcements WHERE id IN ('an-1','an-2','an-3')").run()
    db.prepare("DELETE FROM reports WHERE id IN ('rp-1','rp-2','rp-3')").run()
    db.prepare("DELETE FROM attendance WHERE id IN ('att-5','att-6')").run()
    db.prepare(`
      UPDATE students SET username = 'student'
      WHERE id = 'st-1' AND username = ''
        AND EXISTS (SELECT 1 FROM users WHERE username_key = 'student')
    `).run()
    seedSchedule()
    db.prepare("INSERT INTO meta (key, value) VALUES ('migration.cleanup_fake_seed_v1', ?)").run(new Date().toISOString())
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    throw err
  }
}

// Demo parent account linked to the demo student, so the parent panel can be
// tried out right away. Existing installations get this once, only when the
// username "parent" is still free.
function ensureDemoParentUser() {
  const flag = db.prepare("SELECT value FROM meta WHERE key = 'migration.demo_parent_v1'").get()
  if (flag) return
  const existing = db.prepare("SELECT id FROM users WHERE username_key = 'parent'").get()
  if (!existing) {
    const now = new Date().toISOString()
    const student = db
      .prepare("SELECT username_key FROM users WHERE username_key = 'student' AND role = 'student'")
      .get()
    db.exec('BEGIN')
    try {
      db.prepare(`
        INSERT INTO users (id, username, username_key, password_hash, role, display_name, class_name, active, created_at)
        VALUES (?, 'parent', 'parent', ?, 'parent', ?, '', 1, ?)
      `).run('usr-demo-parent', bcrypt.hashSync('1234', SALT_ROUNDS), 'ولی نمونه', now)
      if (student?.username_key) {
        db.prepare(
          'INSERT OR IGNORE INTO parent_links (parent_username, student_username, created_at) VALUES (?, ?, ?)',
        ).run('parent', student.username_key, now)
      }
      db.prepare("INSERT INTO meta (key, value) VALUES ('migration.demo_parent_v1', ?)").run(now)
      db.exec('COMMIT')
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
    return
  }
  db.prepare("INSERT OR REPLACE INTO meta (key, value) VALUES ('migration.demo_parent_v1', ?)").run(
    new Date().toISOString(),
  )
}

// Make sure previously-sent announcements also reach the parent role (and any
// other audience role added later) without duplicating existing copies.
function ensureAnnouncementRoleDelivery() {
  const flag = db.prepare("SELECT value FROM meta WHERE key = 'migration.parent_announcement_delivery_v1'").get()
  if (flag) return
  const rows = db.prepare("SELECT * FROM announcements WHERE status = 'sent'").all()
  for (const row of rows) {
    deliverAnnouncement({
      id: row.id,
      title: row.title,
      audience: row.audience,
      date: row.date,
      status: row.status,
      body: row.body,
    })
  }
  db.prepare("INSERT INTO meta (key, value) VALUES ('migration.parent_announcement_delivery_v1', ?)").run(
    new Date().toISOString(),
  )
}

ensureSeeded()
runDataMigrations()
ensureDemoParentUser()
ensureAnnouncementRoleDelivery()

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
