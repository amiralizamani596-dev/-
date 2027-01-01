import { useEffect, useMemo, useRef, useState } from 'react'
import { isMockMode } from '../config/app'
import { getPortalBootstrap, portalApi } from '../services/portal'
import ThemeToggle from './ThemeToggle'
import BrandMark from './BrandMark'
import Icon from './Icon'

function validateUsernameField(value) {
  const t = typeof value === 'string' ? value.trim() : ''
  if (!t) return 'نام کاربری الزامی است.'
  if ([...t].length < 3) return 'نام کاربری باید حداقل ۳ نویسه باشد.'
  if ([...t].length > 32) return 'نام کاربری نباید بیشتر از ۳۲ نویسه باشد.'
  if (/\s/.test(t)) return 'نام کاربری نباید فاصله داشته باشد.'
  if (!/^[\p{L}\p{N}._-]+$/u.test(t)) {
    return 'نام کاربری فقط می‌تواند شامل حرف، عدد و نویسه‌های . _ - باشد.'
  }
  return ''
}

function validateStrongPassword(password, username = '') {
  if (!password) return 'رمز عبور را وارد کنید.'
  if (password.length < 8) return 'رمز عبور باید حداقل ۸ نویسه باشد.'
  if (new TextEncoder().encode(password).length > 72) return 'رمز عبور بیش از حد طولانی است.'
  if (!/\p{L}/u.test(password) || !/\p{N}/u.test(password)) {
    return 'رمز عبور باید شامل حرف و عدد باشد.'
  }
  if (username && password.toLowerCase() === username.trim().toLowerCase()) {
    return 'رمز عبور نباید با نام کاربری یکسان باشد.'
  }
  return ''
}

const studentCards = [
  { title: 'برنامه هفتگی', desc: 'مشاهده کلاس‌ها، ساعت برگزاری و معلم هر درس.', meta: '۴ کلاس امروز' },
  { title: 'تکالیف و پروژه‌ها', desc: 'پیگیری تکالیف در جریان، موعد تحویل و وضعیت ارسال.', meta: '۳ تکلیف فعال' },
  { title: 'کارنامه و نمرات', desc: 'دسترسی سریع به نمره‌های آزمون‌ها و روند پیشرفت درسی.', meta: 'میانگین: ۱۸.۴' },
  { title: 'حضور و غیاب', desc: 'بررسی وضعیت حضور، تأخیرها و گزارش‌های ماهانه.', meta: 'حضور: ۹۶٪' },
  { title: 'اعلان‌ها و پیام‌ها', desc: 'دریافت اطلاعیه‌های مدرسه و پیام‌های مرتبط با درس‌ها.', meta: '۲ پیام جدید' },
  { title: 'گفتگوی مستقیم', desc: 'گفتگوی مستقیم با دبیران، مدیر و هم‌کلاسی‌ها همراه با ارسال عکس و فیلم.', meta: 'چت آنلاین' },
]

const parentCards = [
  { title: 'برنامه هفتگی', desc: 'مشاهده برنامه کلاس‌های هفته و زنگ‌های درسی فرزند.', meta: 'برنامه هفتگی' },
  { title: 'تکالیف و پروژه‌ها', desc: 'پیگیری تکالیف، موعد تحویل و وضعیت ارسال فرزند.', meta: 'پیگیری تکالیف' },
  { title: 'کارنامه و نمرات', desc: 'مشاهده نمرات ثبت‌شده و روند پیشرفت تحصیلی فرزند.', meta: 'نمرات فرزند' },
  { title: 'حضور و غیاب', desc: 'بررسی حضور، تأخیر و غیبت‌های ثبت‌شده فرزند.', meta: 'وضعیت حضور' },
  { title: 'اعلان‌ها و پیام‌ها', desc: 'دریافت اعلان‌های مدرسه و پیام‌های مرتبط با اولیا.', meta: 'اعلان‌های مدرسه' },
]

const adminCards = [
  { title: 'مدیریت دانش‌آموزان', desc: 'ثبت، ویرایش و مرور پرونده تحصیلی دانش‌آموزان.', meta: '۳۲۰ دانش‌آموز' },
  { title: 'مدیریت کلاس‌ها', desc: 'برنامه‌ریزی کلاس‌ها، درس‌ها و تخصیص معلمان.', meta: '۱۸ کلاس فعال' },
  { title: 'گزارش‌گیری عملکرد', desc: 'تهیه گزارش‌های تحصیلی، حضور و وضعیت کلی مدرسه.', meta: '۱۲ گزارش آماده' },
  { title: 'ارسال اعلان', desc: 'اطلاع‌رسانی سریع به دانش‌آموزان و گروه‌های مختلف.', meta: 'ارسال گروهی' },
  { title: 'گفتگوی مستقیم', desc: 'گفتگوی مستقیم با دبیران، دانش‌آموزان و مدیران همراه با عکس و فیلم.', meta: 'چت آنلاین' },
  { title: 'مدیریت کاربران', desc: 'ساخت حساب، تعیین نقش، بازنشانی رمز و کنترل وضعیت کاربران.', meta: '۳ نقش کاربری' },
]

const teacherCards = [
  { title: 'برنامه هفتگی', desc: 'مشاهده برنامه کلاس‌ها، زنگ‌ها و درس‌های تحت تدریس.', meta: '۴ کلاس امروز' },
  { title: 'ثبت حضور و غیاب', desc: 'ثبت وضعیت حضور، غیبت و تأخیر دانش‌آموزان هر جلسه.', meta: 'کلاس هشتم پویش' },
  { title: 'ثبت نمرات', desc: 'ثبت نمره‌های مستمر، آزمون‌ها و ارزیابی‌های کلاسی.', meta: '۸ مورد در انتظار' },
  { title: 'تکالیف و محتوا', desc: 'ارسال تکلیف، فایل آموزشی و پیگیری وضعیت تحویل.', meta: '۳ تکلیف فعال' },
  { title: 'گفتگوی مستقیم', desc: 'گفتگوی مستقیم با دانش‌آموزان، دبیران و مدیر همراه با ارسال عکس و فیلم.', meta: 'چت آنلاین' },
  { title: 'گزارش عملکرد کلاس', desc: 'بررسی پیشرفت تحصیلی و وضعیت کلی کلاس‌ها.', meta: 'میانگین: ۱۷.۹' },
]

const weeklySchedule = [
  { day: 'شنبه', items: ['زنگ اول: فیزیک', 'زنگ دوم: تربیت بدنی', 'زنگ سوم: تفکر و سبک زندگی'] },
  { day: 'یکشنبه', items: ['زنگ اول: ادبیات فارسی', 'زنگ دوم: مطالعات اجتماعی', 'زنگ سوم: شیمی', 'زنگ چهارم: زبان انگلیسی'] },
  { day: 'دوشنبه', items: ['زنگ اول: ریاضی', 'زنگ دوم: قرآن', 'زنگ سوم: ریاضی', 'زنگ چهارم: عربی'] },
  { day: 'سه‌شنبه', items: ['زنگ اول: ادبیات فارسی', 'زنگ دوم: کار و فناوری', 'زنگ سوم: مطالعات اجتماعی/نگارش', 'زنگ چهارم: دینی'] },
  { day: 'چهارشنبه', items: ['زنگ اول: فرهنگ و هنر', 'زنگ دوم: ریاضی', 'زنگ سوم: زیست'] },
  { day: 'پنجشنبه', items: ['کلاسی ندارید'] },
  { day: 'جمعه', items: ['کلاسی ندارید'] },
]

const studentHomeworkSeed = [
  { id: 'hw-1', title: 'حل تمرین‌های فصل ۳', subject: 'ریاضی', due: '۱۴۰۵/۰۹/۰۳', status: 'pending', teacher: 'خانم کریمی', note: 'تمرین‌های ۱ تا ۱۰ در دفتر نوشته شود.' },
  { id: 'hw-2', title: 'گزارش آزمایش حرکت', subject: 'فیزیک', due: '۱۴۰۵/۰۹/۰۵', status: 'submitted', teacher: 'آقای مرادی', note: 'فایل گزارش در کلاس ارائه می‌شود.' },
  { id: 'hw-3', title: 'خلاصه‌نویسی درس ۴', subject: 'ادبیات فارسی', due: '۱۴۰۵/۰۹/۰۲', status: 'late', teacher: 'خانم احمدی', note: 'خلاصه حداقل یک صفحه باشد.' },
  { id: 'hw-4', title: 'پرسش‌های کتبی درس ۵', subject: 'مطالعات اجتماعی', due: '۱۴۰۵/۰۹/۰۷', status: 'pending', teacher: 'آقای حسینی', note: 'پاسخ‌ها کامل و خوانا نوشته شود.' },
]

const studentGradesSeed = [
  { id: 'gr-1', subject: 'ریاضی', assessment: 'آزمون فصل ۲', date: '۱۴۰۵/۰۸/۲۰', score: 19, outOf: 20, status: 'عالی' },
  { id: 'gr-2', assessment: 'کوییز درس ۳', subject: 'فیزیک', date: '۱۴۰۵/۰۸/۲۵', score: 17, outOf: 20, status: 'خوب' },
  { id: 'gr-3', assessment: 'املا و نگارش', subject: 'ادبیات فارسی', date: '۱۴۰۵/۰۸/۱۸', score: 18.5, outOf: 20, status: 'عالی' },
  { id: 'gr-4', assessment: 'آزمون میان‌ترم', subject: 'شیمی', date: '۱۴۰۵/۰۸/۲۸', score: 16, outOf: 20, status: 'قابل قبول' },
]

const studentMessagesSeed = [
  { id: 'msg-1', title: 'یادآوری آزمون ریاضی', from: 'خانم کریمی (ریاضی)', date: '۱۴۰۵/۰۸/۳۰', body: 'آزمون فصل ۳ روز دوشنبه برگزار می‌شود. تمرین‌های پایان فصل را مرور کنید.', read: false },
  { id: 'msg-2', title: 'برنامه کلاس جبرانی', from: 'معاون آموزشی', date: '۱۴۰۵/۰۸/۲۹', body: 'کلاس جبرانی فیزیک روز چهارشنبه ساعت سوم در آزمایشگاه برگزار می‌شود.', read: false },
  { id: 'msg-3', title: 'تأیید دریافت تکلیف', from: 'آقای مرادی (فیزیک)', date: '۱۴۰۵/۰۸/۲۷', body: 'گزارش آزمایش شما دریافت شد. نتیجه بررسی به‌زودی اعلام می‌شود.', read: true },
]

function makeMockAttendanceHistory(present = 8, late = 1, absent = 0) {
  const items = [
    ...Array.from({ length: present }, () => 'present'),
    ...Array.from({ length: late }, () => 'late'),
    ...Array.from({ length: absent }, () => 'absent'),
  ]
  return {
    present,
    late,
    absent,
    total: items.length,
    recent: items.slice(-6).map((status, index) => ({ date: `۱۴۰۵/۰۸/${toFaDigits(20 + index)}`, status })),
  }
}

const teacherAttendanceSeed = [
  { id: 'att-1', name: 'علی رضایی', status: 'present', history: makeMockAttendanceHistory(9, 1, 0) },
  { id: 'att-2', name: 'مریم کاظمی', status: 'present', history: makeMockAttendanceHistory(8, 0, 1) },
  { id: 'att-3', name: 'سینا احمدی', status: 'late', history: makeMockAttendanceHistory(7, 2, 1) },
  { id: 'att-4', name: 'نگار حسینی', status: 'absent', history: makeMockAttendanceHistory(8, 1, 2) },
]

const studentAttendanceSeed = [
  { id: 'att-1', date: '۱۴۰۵/۰۹/۰۱', className: 'هشتم پویش', status: 'present' },
]

const demoProfiles = {
  admin: { name: 'مدیر مدرسه', username: 'admin', roleTitle: 'مدیر', phone: '—', className: '', org: 'مدیر' },
  teacher: { name: 'دبیر', username: 'teacher', roleTitle: 'دبیر', phone: '—', className: '', org: 'دبیر' },
  student: { name: 'دانش‌آموز', username: 'student', roleTitle: 'دانش‌آموز', phone: '—', className: 'هشتم پویش', org: 'هشتم پویش' },
  parent: { name: 'ولی نمونه', username: 'parent', roleTitle: 'ولی', phone: '—', className: 'دانش‌آموز نمونه', org: 'دانش‌آموز نمونه' },
}

const parentChildrenSeed = [
  {
    username: 'student',
    name: 'دانش‌آموز نمونه',
    className: 'هشتم پویش',
    homework: studentHomeworkSeed,
    grades: studentGradesSeed,
    attendance: studentAttendanceSeed,
  },
]

function toFaDigits(value) {
  return String(value ?? '').replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
}

function getTodayFaDayName() {
  const names = ['یکشنبه', 'دوشنبه', 'سه‌شنبه', 'چهارشنبه', 'پنجشنبه', 'جمعه', 'شنبه']
  return names[new Date().getDay()] || 'شنبه'
}

const HOMEWORK_UPLOAD_TYPES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
const HOMEWORK_MAX_FILES = 5
const HOMEWORK_MAX_FILE_SIZE = 10 * 1024 * 1024

const CHAT_MEDIA_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
  'video/mp4',
  'video/webm',
  'video/quicktime',
]
const CHAT_IMAGE_MAX_SIZE = 10 * 1024 * 1024
const CHAT_VIDEO_MAX_SIZE = 50 * 1024 * 1024
const CHAT_MEDIA_ACCEPT =
  '.jpg,.jpeg,.png,.webp,.gif,.mp4,.webm,.mov,image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime'

function isVideoChatFile(file) {
  const type = String(file?.type || '').toLowerCase()
  if (type.startsWith('video/')) return true
  return /\.(mp4|webm|mov)$/i.test(file?.name || '')
}

function validateChatFile(file) {
  if (!file) return ''
  const type = String(file.type || '').toLowerCase()
  const typeOk =
    CHAT_MEDIA_TYPES.includes(type) || /\.(jpe?g|png|webp|gif|mp4|webm|mov)$/i.test(file.name || '')
  if (!typeOk) return 'فقط عکس (JPG، PNG، WebP، GIF) یا فیلم (MP4، WebM، MOV) قابل ارسال است.'
  if (!file.size) return 'فایل انتخاب‌شده خالی است.'
  const video = isVideoChatFile(file)
  const max = video ? CHAT_VIDEO_MAX_SIZE : CHAT_IMAGE_MAX_SIZE
  if (file.size > max) {
    return `حجم ${video ? 'فیلم' : 'عکس'} نباید بیشتر از ${toFaDigits(Math.round(max / (1024 * 1024)))} مگابایت باشد.`
  }
  return ''
}

function chatMessagePreview(message) {
  const body = String(message?.body || '').trim()
  if (body) return body
  if (message?.attachment) return message.attachment.kind === 'video' ? 'فیلم' : 'عکس'
  return ''
}

function formatBytesFa(bytes) {
  const n = Number(bytes) || 0
  if (n >= 1024 * 1024) return `${toFaDigits((n / (1024 * 1024)).toFixed(1))} مگابایت`
  if (n >= 1024) return `${toFaDigits(Math.round(n / 1024))} کیلوبایت`
  return `${toFaDigits(n)} بایت`
}

function formatChatTime(iso) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  try {
    return new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit' }).format(date)
  } catch {
    return ''
  }
}

function fileIconName(mime) {
  return String(mime || '').startsWith('image/') ? 'image' : 'fileText'
}

function normalizeGradeDigits(str) {
  return String(str ?? '')
    .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/،/g, '.')
    .replace(/,/g, '.')
    .trim()
}

const teacherGradesSeed = [
  { id: 'tg-1', student: 'علی رضایی', className: 'هشتم پویش', assessment: 'آزمون فصل ۳ ریاضی', date: '۱۴۰۵/۰۹/۰۱', score: '۱۹', outOf: 20 },
  { id: 'tg-2', student: 'مریم کاظمی', className: 'هشتم پویش', assessment: 'آزمون فصل ۳ ریاضی', date: '۱۴۰۵/۰۹/۰۱', score: '۱۸', outOf: 20 },
  { id: 'tg-3', student: 'سینا احمدی', className: 'هشتم پویش', assessment: 'کوییز هفتگی', date: '۱۴۰۵/۰۸/۲۸', score: '۸', outOf: 10 },
  { id: 'tg-4', student: 'نگار حسینی', className: 'هشتم پویش', assessment: 'فعالیت کلاسی', date: '۱۴۰۵/۰۸/۲۷', score: '—', outOf: 20 },
]

const teacherHomeworkSeed = [
  { id: 'th-1', title: 'تمرین‌های فصل ۳', className: 'هشتم پویش', due: '۱۴۰۵/۰۹/۰۳', status: 'active', submissions: '۱۸/۲۴' },
  { id: 'th-2', title: 'جزوه جمع‌بندی فیزیک', className: 'نهم تلاش', due: '۱۴۰۵/۰۹/۰۴', status: 'review', submissions: '۲۰/۲۲' },
  { id: 'th-3', title: 'پروژه تحقیق علوم', className: 'هشتم پویش', due: '۱۴۰۵/۰۸/۲۹', status: 'closed', submissions: '۲۴/۲۴' },
]

const teacherMessagesSeed = [
  { id: 'tm-1', title: 'سؤال درباره تکلیف ریاضی', from: 'ولی دانش‌آموز: علی رضایی', date: '۱۴۰۵/۰۸/۳۰', body: 'سلام، لطفاً در مورد نحوه تحویل تمرین‌های فصل ۳ راهنمایی بفرمایید.', read: false },
  { id: 'tm-2', title: 'هماهنگی کلاس جبرانی', from: 'معاون آموزشی', date: '۱۴۰۵/۰۸/۲۹', body: 'کلاس جبرانی این هفته طبق برنامه جدید برگزار می‌شود. لطفاً حضور دانش‌آموزان را اطلاع‌رسانی کنید.', read: false },
  { id: 'tm-3', title: 'گزارش وضعیت کلاس', from: 'مدیر مدرسه', date: '۱۴۰۵/۰۸/۲۸', body: 'لطفاً گزارش کوتاه عملکرد کلاس هشتم پویش را تا پایان هفته ارسال کنید.', read: true },
]

const chatRoleLabels = { student: 'دانش‌آموز', teacher: 'دبیر', admin: 'مدیر', parent: 'ولی' }
const groupCategoryLabels = { normal: 'گفتگو', homework: 'تکلیف', announcement: 'اطلاعیه' }

const chatContactsSeed = {
  student: [
    { username: 'teacher', displayName: 'دبیر نمونه', role: 'teacher', className: '', unread: 1, lastMessage: 'سلام، تکلیف فصل ۳ را زودتر بارگذاری کن.', lastAt: new Date(Date.now() - 1000 * 60 * 18).toISOString(), lastSender: 'them' },
    { username: 'student2', displayName: 'دانش‌آموز دوم', role: 'student', className: 'هشتم پویش', unread: 1, lastMessage: 'سلام، جزوه ریاضی رو داری؟', lastAt: new Date(Date.now() - 1000 * 60 * 35).toISOString(), lastSender: 'them' },
    { username: 'admin', displayName: 'مدیر مدرسه', role: 'admin', className: '', unread: 0, lastMessage: '', lastAt: '', lastSender: '' },
  ],
  teacher: [
    { username: 'student', displayName: 'دانش‌آموز نمونه', role: 'student', className: 'هشتم پویش', unread: 1, lastMessage: 'سلام استاد، فایل تکلیف را بارگذاری کردم.', lastAt: new Date(Date.now() - 1000 * 60 * 12).toISOString(), lastSender: 'them' },
    { username: 'admin', displayName: 'مدیر مدرسه', role: 'admin', className: '', unread: 0, lastMessage: '', lastAt: '', lastSender: '' },
  ],
  admin: [
    { username: 'teacher', displayName: 'دبیر نمونه', role: 'teacher', className: '', unread: 0, lastMessage: '', lastAt: '', lastSender: '' },
    { username: 'student', displayName: 'دانش‌آموز نمونه', role: 'student', className: 'هشتم پویش', unread: 0, lastMessage: '', lastAt: '', lastSender: '' },
  ],
}

const chatSeedMessages = {
  student: {
    teacher: [
      { id: 'cm-s1', seq: 1, sender: 'them', body: 'سلام، تکلیف فصل ۳ را زودتر بارگذاری کن.', createdAt: new Date(Date.now() - 1000 * 60 * 18).toISOString() },
    ],
    student2: [
      { id: 'cm-s2', seq: 1, sender: 'them', body: 'سلام، جزوه ریاضی رو داری؟', createdAt: new Date(Date.now() - 1000 * 60 * 35).toISOString() },
    ],
  },
  teacher: {
    student: [
      { id: 'cm-t1', seq: 1, sender: 'them', body: 'سلام استاد، فایل تکلیف را بارگذاری کردم.', createdAt: new Date(Date.now() - 1000 * 60 * 12).toISOString() },
    ],
  },
  admin: {},
}

const adminStudentsSeed = [
  { id: 'st-1', name: 'علی رضایی', className: 'هشتم پویش', average: '۱۸.۹', status: 'active', contact: '۰۹۱۲۳۴۵۶۷۸۹' },
  { id: 'st-2', name: 'مریم کاظمی', className: 'هشتم پویش', average: '۱۹.۳', status: 'active', contact: '۰۹۱۲۷۶۵۴۳۲۱' },
  { id: 'st-3', name: 'سینا احمدی', className: 'نهم تلاش', average: '۱۶.۸', status: 'leave', contact: '۰۹۱۲۹۸۷۶۵۴۳' },
  { id: 'st-4', name: 'نگار حسینی', className: 'هفتم امید', average: '۱۷.۵', status: 'active', contact: '۰۹۱۲۰۰۱۱۲۲۳' },
]

const adminClassesSeed = [
  { id: 'cl-1', name: 'هشتم پویش', grade: 'پایه هشتم', teacher: 'خانم کریمی', students: 24, schedule: 'شنبه تا چهارشنبه - ۴ زنگ', status: 'active' },
  { id: 'cl-2', name: 'نهم تلاش', grade: 'پایه نهم', teacher: 'آقای مرادی', students: 22, schedule: 'شنبه، دوشنبه، چهارشنبه - ۳ زنگ', status: 'active' },
  { id: 'cl-3', name: 'هفتم امید', grade: 'پایه هفتم', teacher: 'خانم احمدی', students: 26, schedule: 'یکشنبه تا چهارشنبه - ۴ زنگ', status: 'active' },
]

const adminAnnouncementsSeed = [
  { id: 'an-1', title: 'برگزاری جلسه اولیا', audience: 'اولیا و دبیران', date: '۱۴۰۵/۰۹/۰۴', status: 'sent', body: 'جلسه عمومی اولیا روز چهارشنبه ساعت ۱۷ در سالن مدرسه برگزار می‌شود.' },
  { id: 'an-2', title: 'تغییر برنامه امتحانات میان‌ترم', audience: 'دانش‌آموزان پایه هشتم و نهم', date: '۱۴۰۵/۰۹/۰۲', status: 'sent', body: 'برنامه امتحانات میان‌ترم با تغییرات جدید در سامانه منتشر شد.' },
  { id: 'an-3', title: 'یادآوری ثبت نمرات مستمر', audience: 'دبیران', date: '۱۴۰۵/۰۹/۰۱', status: 'draft', body: 'لطفاً نمرات مستمر کلاس‌ها تا پایان هفته در سامانه ثبت شود.' },
]

const adminReportsSeed = [
  { id: 'rp-1', title: 'گزارش حضور و غیاب هفتگی', type: 'حضور و غیاب', period: 'هفته چهارم آبان ۱۴۰۵', status: 'ready', summary: 'میانگین حضور مدرسه ۹۶٪ و ۸ مورد غیبت ثبت شده است.' },
  { id: 'rp-2', title: 'گزارش عملکرد تحصیلی پایه هشتم', type: 'عملکرد تحصیلی', period: 'آبان ۱۴۰۵', status: 'ready', summary: 'میانگین نمرات پایه هشتم ۱۸.۱ و روند پیشرفت مثبت است.' },
  { id: 'rp-3', title: 'گزارش فعالیت دبیران', type: 'فعالیت آموزشی', period: 'آبان ۱۴۰۵', status: 'in-progress', summary: 'در حال جمع‌آوری اطلاعات ثبت تکالیف، نمرات و بازخورد کلاس‌ها.' },
]

const adminUsersSeed = [
  { id: 'usr-demo-3', username: 'admin', displayName: 'مدیر مدرسه', role: 'admin', active: true, createdAt: '۱۴۰۵/۰۸/۰۱' },
  { id: 'usr-demo-2', username: 'teacher', displayName: 'دبیر نمونه', role: 'teacher', active: true, createdAt: '۱۴۰۵/۰۸/۰۱' },
  { id: 'usr-demo-1', username: 'student', displayName: 'دانش‌آموز نمونه', role: 'student', className: 'هشتم پویش', active: true, createdAt: '۱۴۰۵/۰۸/۰۱' },
  { id: 'usr-demo-4', username: 'sara.k', displayName: 'سارا کریمی', role: 'student', className: 'هشتم پویش', active: true, createdAt: '۱۴۰۵/۰۸/۱۲' },
  { id: 'usr-demo-5', username: 'm.moradi', displayName: 'محمد مرادی', role: 'teacher', active: false, createdAt: '۱۴۰۵/۰۸/۱۴' },
  { id: 'usr-demo-6', username: 'parent', displayName: 'ولی نمونه', role: 'parent', childUsername: 'student', childName: 'دانش‌آموز نمونه', className: '', active: true, createdAt: '۱۴۰۵/۰۸/۰۱' },
]

const groupClassMembers = [
  { className: 'هشتم پویش', teacher: 'خانم کریمی', members: 24 },
  { className: 'نهم تلاش', teacher: 'آقای مرادی', members: 22 },
  { className: 'هفتم امید', teacher: 'خانم احمدی', members: 26 },
]

const groupChatSeedMessages = {
  'هشتم پویش': [
    {
      id: 'gm-seed-1',
      seq: 1,
      sender: 'them',
      senderName: 'خانم کریمی',
      senderRole: 'teacher',
      category: 'announcement',
      body: 'اطلاعیه: آزمون ریاضی فصل ۳ روز دوشنبه برگزار می‌شود.',
      attachment: null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(),
    },
    {
      id: 'gm-seed-2',
      seq: 2,
      sender: 'them',
      senderName: 'خانم کریمی',
      senderRole: 'teacher',
      category: 'homework',
      body: 'تکلیف فصل ۳ را تا پایان هفته بارگذاری کنید.',
      attachment: null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString(),
    },
  ],
  'نهم تلاش': [
    {
      id: 'gm-seed-3',
      seq: 1,
      sender: 'them',
      senderName: 'آقای مرادی',
      senderRole: 'teacher',
      category: 'announcement',
      body: 'جلسه پرسش و پاسخ فردا ساعت ۱۰ برگزار می‌شود.',
      attachment: null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
    },
  ],
  'هفتم امید': [
    {
      id: 'gm-seed-4',
      seq: 1,
      sender: 'them',
      senderName: 'خانم احمدی',
      senderRole: 'teacher',
      category: 'normal',
      body: 'به گروه کلاسی خوش آمدید.',
      attachment: null,
      createdAt: new Date(Date.now() - 1000 * 60 * 60 * 48).toISOString(),
    },
  ],
}

function makeMockGroupOverview(role) {
  const allowed = role === 'student' ? groupClassMembers.filter((c) => c.className === 'هشتم پویش') : groupClassMembers
  return allowed.map((cls) => {
    const messages = groupChatSeedMessages[cls.className] || []
    const last = messages.length ? messages[messages.length - 1] : null
    return {
      className: cls.className,
      title: cls.className,
      teacher: cls.teacher,
      members: cls.members,
      unread: role === 'student' && cls.className === 'هشتم پویش' ? 1 : 0,
      lastMessage: last ? chatMessagePreview(last) : '',
      lastKind: last?.attachment?.kind || '',
      lastCategory: last?.category || '',
      lastAt: last?.createdAt || '',
      lastSender: last ? last.sender : '',
      lastSenderName: last?.senderName || '',
    }
  })
}

const DRAFT_PREFIX = 'madreseyar.draft.'

function readDraft(key) {
  try {
    const raw = window.localStorage.getItem(`${DRAFT_PREFIX}${key}`)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

function writeDraft(key, values) {
  try {
    if (!values) window.localStorage.removeItem(`${DRAFT_PREFIX}${key}`)
    else window.localStorage.setItem(`${DRAFT_PREFIX}${key}`, JSON.stringify(values))
  } catch {
    // ignore storage errors (private mode / quota)
  }
}

function clearDraft(key) {
  try {
    window.localStorage.removeItem(`${DRAFT_PREFIX}${key}`)
  } catch {
    // ignore storage errors
  }
}

function formatUserDate(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  try {
    return new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
  } catch {
    return String(value)
  }
}

const scheduleModal = {
  title: 'برنامه کلاسی هفتگی',
  desc: 'برنامه کلاس‌های هفتگی به شرح زیر است:',
  schedule: weeklySchedule,
  action: 'بستن',
  done: 'برنامه کلاسی نمایش داده شد.',
}

const quickActions = {
  student: [
    { ...scheduleModal, title: 'مشاهده برنامه کلاسی', desc: 'برنامه کامل کلاس‌های هفته را مشاهده کنید.', action: 'بستن', done: 'برنامه کلاسی نمایش داده شد.' },
    { title: 'ارسال تکلیف', desc: 'مشاهده تکالیف و ثبت ارسال تکلیف.', targetSection: 'homework', done: 'بخش تکالیف باز شد.' },
    { title: 'مشاهده آخرین نمرات', desc: 'مشاهده نمرات و وضعیت تحصیلی.', targetSection: 'grades', done: 'بخش نمرات باز شد.' },
    { title: 'پیام‌ها و اعلان‌ها', desc: 'مشاهده پیام‌ها و اعلان‌های مدرسه.', targetSection: 'messages', done: 'بخش پیام‌ها باز شد.' },
    { title: 'گفتگوی مستقیم', desc: 'گفتگو با دبیران، مدیر و هم‌کلاسی‌ها همراه با عکس و فیلم.', targetSection: 'chat', done: 'بخش گفتگو باز شد.' },
  ],
  teacher: [
    { ...scheduleModal, title: 'مشاهده برنامه کلاسی', desc: 'برنامه کامل کلاس‌ها و زنگ‌های تدریس را مشاهده کنید.', action: 'بستن', done: 'برنامه کلاسی نمایش داده شد.' },
    { title: 'ثبت حضور و غیاب', desc: 'ثبت و بررسی حضور و غیاب دانش‌آموزان کلاس.', targetSection: 'attendance', done: 'بخش حضور و غیاب باز شد.' },
    { title: 'ثبت نمره', desc: 'ثبت و ویرایش نمرات با مقیاس ۵، ۱۰ یا ۲۰.', targetSection: 'grading', done: 'بخش ثبت نمره باز شد.' },
    { title: 'تکالیف و پیام‌ها', desc: 'مدیریت تکالیف، محتوا و ارتباطات آموزشی.', targetSection: 'teacher-homework', done: 'بخش تکالیف و محتوا باز شد.' },
    { title: 'گفتگوی مستقیم', desc: 'گفتگو با دانش‌آموزان، دبیران و مدیر مدرسه همراه با عکس و فیلم.', targetSection: 'chat', done: 'بخش گفتگو باز شد.' },
  ],
  parent: [
    { ...scheduleModal, title: 'مشاهده برنامه کلاسی', desc: 'برنامه کامل کلاس‌های هفته فرزند را مشاهده کنید.', action: 'بستن', done: 'برنامه کلاسی نمایش داده شد.' },
    { title: 'تکالیف فرزند', desc: 'بررسی تکالیف، موعد تحویل و وضعیت ارسال.', targetSection: 'homework', done: 'بخش تکالیف باز شد.' },
    { title: 'نمرات فرزند', desc: 'مشاهده نمرات و وضعیت تحصیلی.', targetSection: 'grades', done: 'بخش نمرات باز شد.' },
    { title: 'حضور و غیاب', desc: 'بررسی حضور، تأخیر و غیبت‌های ثبت‌شده.', targetSection: 'attendance', done: 'بخش حضور و غیاب باز شد.' },
    { title: 'پیام‌ها و اعلان‌ها', desc: 'مشاهده اعلان‌ها و پیام‌های مدرسه.', targetSection: 'messages', done: 'بخش پیام‌ها باز شد.' },
  ],
  admin: [
    { title: 'مدیریت دانش‌آموزان', desc: 'مشاهده، ثبت و ویرایش اطلاعات دانش‌آموزان.', targetSection: 'admin-students', done: 'بخش دانش‌آموزان باز شد.' },
    { title: 'مدیریت کلاس‌ها', desc: 'مدیریت کلاس‌ها و برنامه‌ریزی.', targetSection: 'admin-classes', done: 'بخش کلاس‌ها باز شد.' },
    { title: 'اعلان‌ها و اطلاع‌رسانی', desc: 'ایجاد و ارسال اعلان‌های مدرسه.', targetSection: 'admin-announcements', done: 'بخش اعلان‌ها باز شد.' },
    { title: 'گزارش‌های عملکرد', desc: 'مشاهده گزارش‌های مدیریتی و آموزشی.', targetSection: 'admin-reports', done: 'بخش گزارش‌ها باز شد.' },
    { title: 'مدیریت کاربران', desc: 'ساخت و مدیریت حساب‌های کاربران مدرسه.', targetSection: 'admin-users', done: 'بخش کاربران باز شد.' },
    { title: 'گفتگوی مستقیم', desc: 'گفتگو با دانش‌آموزان، دبیران و مدیران همراه با عکس و فیلم.', targetSection: 'chat', done: 'بخش گفتگو باز شد.' },
  ],
}

function HeroSlider({ role, onNotify, onNavigate, summary }) {
  const slides = useMemo(() => {
    const panelLabel =
      role === 'admin'
        ? 'پنل مدیریت'
        : role === 'teacher'
          ? 'پنل دبیر'
          : role === 'parent'
            ? 'پنل والدین'
            : 'پنل دانش‌آموز'
    const overviewNotify = `${panelLabel} آماده استفاده است.`

    const roleCopy =
      role === 'admin'
        ? {
            tag: 'پنل مدیر',
            title: 'مدیریت مدرسه، یکپارچه و شفاف',
            text: 'دانش‌آموزان، کلاس‌ها، اعلان‌ها و گزارش‌های مدرسه را از یک داشبورد مدیریتی ببینید و کنترل کنید.',
            meta: [
              { value: '+۲۴', label: 'ابزار مدیریتی' },
              { value: '۳ نقش', label: 'دسترسی تفکیک‌شده' },
              { value: '۷/۲۴', label: 'دسترسی آنلاین' },
            ],
          }
        : role === 'teacher'
          ? {
              tag: 'پنل دبیر',
              title: 'کلاس و نمره، منظم‌تر از همیشه',
              text: 'حضور و غیاب، نمره‌ها، تکالیف و ارتباط آموزشی را سریع ثبت کنید و وقت بیشتری برای تدریس بگذارید.',
              meta: [
                { value: '+۲۴', label: 'ابزار آموزشی' },
                { value: '۳ نقش', label: 'دسترسی تفکیک‌شده' },
                { value: '۷/۲۴', label: 'دسترسی آنلاین' },
              ],
            }
          : role === 'parent'
            ? {
                tag: 'پنل والدین',
                title: 'وضعیت تحصیل فرزند، شفاف و در دسترس',
                text: 'نمرات، حضور و غیاب، تکالیف و اعلان‌های مدرسه فرزندتان را در یک نگاه دنبال کنید.',
                meta: [
                  { value: '+۲۴', label: 'امکان پیگیری' },
                  { value: '۳ نقش', label: 'دسترسی تفکیک‌شده' },
                  { value: '۷/۲۴', label: 'دسترسی آنلاین' },
                ],
              }
            : {
                tag: 'پنل دانش‌آموز',
                title: 'کلاس، تکلیف و نمره؛ همه در یک نگاه',
                text: 'برنامه هفتگی، تکالیف، نمرات و اعلان‌های مدرسه را ساده و سریع دنبال کن.',
                meta: [
                  { value: '+۲۴', label: 'امکان آموزشی' },
                  { value: '۳ نقش', label: 'دسترسی تفکیک‌شده' },
                  { value: '۷/۲۴', label: 'دسترسی آنلاین' },
                ],
              }

    const slide2 =
      role === 'admin'
        ? {
            id: 2,
            tag: 'ویژه مدیر',
            title: 'گزارش‌های هوشمند برای تصمیم‌های سریع‌تر',
            text: 'وضعیت حضور، نمرات و فعالیت کلاس‌ها را در یک نگاه بررسی کنید و گزارش‌های مدیریتی بگیرید.',
            primary: { label: 'رفتن به نمای کلی مدیریت', target: 'panel', notify: overviewNotify },
            secondary: { label: 'مشاهده امکانات مدیریتی', target: 'services', notify: 'امکانات مدیریتی نمایش داده شد.' },
            tone: 'tone-b',
          }
        : role === 'teacher'
          ? {
              id: 2,
              tag: 'ویژه دبیر',
              title: 'ثبت سریع حضور، نمره و تکالیف',
              text: 'همه ابزارهای کلاس در چند کلیک؛ از ثبت غیبت و نمره تا ارسال تکلیف و پیام به خانواده‌ها.',
              primary: { label: 'رفتن به نمای کلی کلاس‌ها', target: 'panel', notify: overviewNotify },
              secondary: { label: 'مشاهده ابزارهای تدریس', target: 'services', notify: 'ابزارهای تدریس نمایش داده شد.' },
              tone: 'tone-b',
            }
          : role === 'parent'
            ? {
                id: 2,
                tag: 'ویژه اولیا',
                title: 'پیگیری نمره، حضور و اعلان‌های مدرسه',
                text: 'از نمرات و تکالیف فرزند تا حضور و غیاب و اطلاعیه‌های مدرسه، همه در یک پنل ساده و امن.',
                primary: { label: 'رفتن به نمای کلی فرزند', target: 'panel', notify: overviewNotify },
                secondary: { label: 'مشاهده امکانات پنل', target: 'services', notify: 'امکانات پنل والدین نمایش داده شد.' },
                tone: 'tone-b',
              }
            : {
                id: 2,
                tag: 'ویژه دانش‌آموز',
                title: 'پیگیری پیشرفت درسی با گزارش‌های شفاف',
                text: 'وضعیت درس‌ها، حضور و غیاب، تکالیف و پیام‌های مدرسه را هر زمان که بخواهی بررسی کن.',
                primary: { label: 'رفتن به نمای کلی وضعیت تحصیلی', target: 'panel', notify: overviewNotify },
                secondary: { label: 'مشاهده کارت‌های امکانات', target: 'services', notify: 'کارت‌های امکانات نمایش داده شد.' },
                tone: 'tone-b',
              }

    return [
      {
        id: 1,
        tag: roleCopy.tag,
        title: roleCopy.title,
        text: roleCopy.text,
        primary: { label: 'رفتن به بخش امکانات', target: 'services', notify: 'بخش امکانات سامانه نمایش داده شد.' },
        secondary: { label: 'رفتن به پنل کاربری', target: 'panel', notify: `${panelLabel} نمایش داده شد.` },
        tone: 'tone-a',
        meta: roleCopy.meta,
      },
      slide2,
      {
        id: 3,
        tag: 'ارتباط و پشتیبانی',
        title: 'ارتباط مؤثر میان دانش‌آموز، دبیر، مدیر و خانواده',
        text: 'اعلان‌های به‌موقع و رابط کاربری ساده، جریان آموزش و اطلاع‌رسانی را روان‌تر می‌کند.',
        primary: { label: 'رفتن به دسترسی‌های سریع', target: 'panel', notify: 'بخش دسترسی‌های سریع نمایش داده شد.' },
        secondary: { label: 'رفتن به بخش پشتیبانی', target: 'portal-contact', notify: 'بخش پشتیبانی نمایش داده شد.' },
        tone: 'tone-c',
      },
    ]
  }, [role])

  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused) return undefined
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return undefined
    }
    const timer = setInterval(() => setIndex((i) => (i + 1) % slides.length), 6500)
    return () => clearInterval(timer)
  }, [slides.length, paused, role])

  const goSlide = (dir) => setIndex((i) => (i + dir + slides.length) % slides.length)
  const current = slides[index]
  const metaItems =
    current.meta || [
      { value: '+۲۴', label: 'امکان آموزشی' },
      { value: '۳ نقش', label: 'دسترسی تفکیک‌شده' },
      { value: '۷/۲۴', label: 'دسترسی آنلاین' },
    ]

  return (
    <section
      className="portal-hero"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="container">
        <div className={`portal-hero-slide ${current.tone}`}>
          <div className="portal-hero-content">
            <span className="portal-badge"><Icon name="sparkles" size={15} />{current.tag}</span>
            <h1>{current.title}</h1>
            <p>{current.text}</p>
            <div className="portal-hero-actions">
              <button className="btn btn-primary" type="button" onClick={() => { onNavigate?.(current.primary.target); onNotify?.(current.primary.notify) }} title={current.primary.notify}>
                <span>{current.primary.label}</span>
                <Icon name="arrowLeft" size={18} />
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => { onNavigate?.(current.secondary.target); onNotify?.(current.secondary.notify) }} title={current.secondary.notify}>
                <span>{current.secondary.label}</span>
              </button>
            </div>
            <div className="portal-hero-meta">
              {metaItems.map((m) => (
                <div key={m.label}><strong>{m.value}</strong><span>{m.label}</span></div>
              ))}
            </div>
          </div>
          <div className="portal-hero-visual" aria-hidden="true">
            <div className="portal-orb o1" />
            <div className="portal-orb o2" />
            <div className="portal-glass main">
              <h3><Icon name="activity" size={16} />داشبورد امروز</h3>
              <ul>
                {(Array.isArray(summary) && summary.length
                  ? summary
                  : [
                      { label: 'کلاس‌های امروز', value: '۰ جلسه' },
                      { label: 'اقدامات فعال', value: '۰ مورد' },
                      { label: 'اعلان جدید', value: '۰ پیام' },
                    ]
                ).map((item) => (
                  <li key={item.label}><span>{item.label}</span><b>{item.value}</b></li>
                ))}
              </ul>
            </div>
            <div className="portal-glass mini"><p>وضعیت کلی</p><strong>پایدار و به‌روز</strong></div>
          </div>
        </div>
        <div className="portal-slider-controls">
          <button type="button" onClick={() => goSlide(-1)} aria-label="اسلاید قبلی"><Icon name="chevronLeft" size={18} /></button>
          <div className="portal-dots" role="group" aria-label="اسلایدها">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className={`portal-dot ${i === index ? 'active' : ''}`}
                onClick={() => setIndex(i)}
                aria-label={`اسلاید ${i + 1}`}
                aria-current={i === index ? 'true' : undefined}
              />
            ))}
          </div>
          <button type="button" onClick={() => goSlide(1)} aria-label="اسلاید بعدی" className="portal-slider-next"><Icon name="chevronLeft" size={18} /></button>
        </div>
      </div>
    </section>
  )
}

export default function StudentPortal({ onBack, mode = 'student' }) {
  const role =
    mode === 'admin' ? 'admin' : mode === 'teacher' ? 'teacher' : mode === 'parent' ? 'parent' : 'student'
  const [toast, setToast] = useState(null)
  const [modal, setModal] = useState(null)
  const [inputValue, setInputValue] = useState('')
  const [formValues, setFormValues] = useState({})
  const [modalError, setModalError] = useState('')
  const [modalTouched, setModalTouched] = useState({})
  const [modalFieldErrors, setModalFieldErrors] = useState({})
  const [modalSubmitting, setModalSubmitting] = useState(false)
  const [modalDraftAvailable, setModalDraftAvailable] = useState(false)
  const [modalDraftRestored, setModalDraftRestored] = useState(false)
  const [activeSection, setActiveSection] = useState('dashboard')
  const [portalProfile, setPortalProfile] = useState(() => ({ ...(demoProfiles[role] || demoProfiles.student) }))
  const [portalSettings, setPortalSettings] = useState({ notifications: true, summary: true })
  const [portalSchedule, setPortalSchedule] = useState(weeklySchedule)
  const [studentHomework, setStudentHomework] = useState(studentHomeworkSeed)
  const [studentGrades, setStudentGrades] = useState(studentGradesSeed)
  const [studentMessages, setStudentMessages] = useState(studentMessagesSeed)
  const [studentAttendance, setStudentAttendance] = useState(studentAttendanceSeed)
  const [parentChildren, setParentChildren] = useState(parentChildrenSeed)
  const [parentChildUsername, setParentChildUsername] = useState(parentChildrenSeed[0]?.username || '')
  const [teacherAttendance, setTeacherAttendance] = useState(teacherAttendanceSeed)
  const [teacherAttendanceMeta, setTeacherAttendanceMeta] = useState(() => ({
    className: 'هشتم پویش',
    date: new Date().toLocaleDateString('fa-IR-u-nu-latn'),
  }))
  const [attendanceClasses, setAttendanceClasses] = useState(() => adminClassesSeed.map((c) => c.name))
  const [attendanceDateDraft, setAttendanceDateDraft] = useState(() =>
    new Date().toLocaleDateString('fa-IR-u-nu-latn'),
  )
  const [attendanceBusy, setAttendanceBusy] = useState(false)
  const [teacherStudents, setTeacherStudents] = useState(adminStudentsSeed)
  const [teacherGrades, setTeacherGrades] = useState(teacherGradesSeed)
  const [teacherHomework, setTeacherHomework] = useState(teacherHomeworkSeed)
  const [teacherMessages, setTeacherMessages] = useState(teacherMessagesSeed)
  const [adminStudents, setAdminStudents] = useState(adminStudentsSeed)
  const [adminClasses, setAdminClasses] = useState(adminClassesSeed)
  const [adminAnnouncements, setAdminAnnouncements] = useState(adminAnnouncementsSeed)
  const [adminReports, setAdminReports] = useState(adminReportsSeed)
  const [adminUsers, setAdminUsers] = useState(adminUsersSeed)
  const [studentHomeworkQuery, setStudentHomeworkQuery] = useState('')
  const [studentHomeworkFilter, setStudentHomeworkFilter] = useState('all')
  const [studentMessagesQuery, setStudentMessagesQuery] = useState('')
  const [studentMessagesFilter, setStudentMessagesFilter] = useState('all')
  const [teacherGradesQuery, setTeacherGradesQuery] = useState('')
  const [teacherHomeworkQuery, setTeacherHomeworkQuery] = useState('')
  const [teacherHomeworkFilter, setTeacherHomeworkFilter] = useState('all')
  const [teacherMessagesQuery, setTeacherMessagesQuery] = useState('')
  const [adminStudentsQuery, setAdminStudentsQuery] = useState('')
  const [adminStudentsFilter, setAdminStudentsFilter] = useState('all')
  const [adminClassesQuery, setAdminClassesQuery] = useState('')
  const [adminAnnouncementsQuery, setAdminAnnouncementsQuery] = useState('')
  const [adminAnnouncementsFilter, setAdminAnnouncementsFilter] = useState('all')
  const [adminReportsQuery, setAdminReportsQuery] = useState('')
  const [adminReportsFilter, setAdminReportsFilter] = useState('all')
  const [adminUsersQuery, setAdminUsersQuery] = useState('')
  const [adminUsersRoleFilter, setAdminUsersRoleFilter] = useState('all')
  const [adminUsersStatusFilter, setAdminUsersStatusFilter] = useState('all')
  const [portalLoading, setPortalLoading] = useState(!isMockMode)
  const [portalApiError, setPortalApiError] = useState('')
  const [portalApiReason, setPortalApiReason] = useState('')
  const [portalReloadKey, setPortalReloadKey] = useState(0)
  const [modalFiles, setModalFiles] = useState([])
  const [chatContacts, setChatContacts] = useState(() => chatContactsSeed[role] || [])
  const [mockChatMessages, setMockChatMessages] = useState(() => chatSeedMessages[role] || {})
  const [chatActive, setChatActive] = useState('')
  const [chatMessages, setChatMessages] = useState([])
  const [chatOtherReadSeq, setChatOtherReadSeq] = useState(0)
  const [chatQuery, setChatQuery] = useState('')
  const [chatDraft, setChatDraft] = useState('')
  const [chatFile, setChatFile] = useState(null)
  const [chatLoading, setChatLoading] = useState(false)
  const [chatSending, setChatSending] = useState(false)
  const [chatError, setChatError] = useState('')
  const [chatTab, setChatTab] = useState('direct')
  const [groupChats, setGroupChats] = useState(() => (role === 'parent' ? [] : makeMockGroupOverview(role)))
  const [mockGroupMessages, setMockGroupMessages] = useState(groupChatSeedMessages)
  const [groupChatActive, setGroupChatActive] = useState('')
  const [groupChatMessages, setGroupChatMessages] = useState([])
  const [groupChatQuery, setGroupChatQuery] = useState('')
  const [groupChatCategory, setGroupChatCategory] = useState('normal')
  const [groupChatDraft, setGroupChatDraft] = useState('')
  const [groupChatFile, setGroupChatFile] = useState(null)
  const [groupChatLoading, setGroupChatLoading] = useState(false)
  const [groupChatSending, setGroupChatSending] = useState(false)
  const [groupChatError, setGroupChatError] = useState('')
  const toastTimer = useRef(null)
  const modalRef = useRef(null)
  const modalSubmittingRef = useRef(false)
  const lastFocusRef = useRef(null)
  const panelRef = useRef(null)
  const portalMainRef = useRef(null)
  const sectionNavRef = useRef(null)
  const activeLinkRef = useRef(null)
  const didMountSectionRef = useRef(false)
  const chatThreadRef = useRef(null)
  const chatMarkedSeqRef = useRef(0)
  const groupChatThreadRef = useRef(null)
  const groupChatMarkedSeqRef = useRef(0)

  const chatUnreadCount = chatContacts.reduce((sum, contact) => sum + Number(contact.unread || 0), 0)
  const groupChatUnreadCount = groupChats.reduce((sum, group) => sum + Number(group.unread || 0), 0)
  const chatNavUnreadCount = chatUnreadCount + groupChatUnreadCount

  const isAdmin = role === 'admin'
  const isTeacher = role === 'teacher'
  const isParent = role === 'parent'
  const actions = isAdmin
    ? quickActions.admin
    : isTeacher
      ? quickActions.teacher
      : isParent
        ? quickActions.parent
        : quickActions.student
  const headerSmall = isAdmin
    ? 'پنل مدیریت'
    : isTeacher
      ? 'پنل دبیر'
      : isParent
        ? 'حساب ولی'
        : 'حساب دانش‌آموز'
  const panelEyebrow = isAdmin
    ? 'پنل مدیر'
    : isTeacher
      ? 'پنل دبیر'
      : isParent
        ? 'پنل والدین'
        : 'پنل دانش‌آموز'
  const panelTitle = isAdmin
    ? 'نمای کلی مدیریت'
    : isTeacher
      ? 'نمای کلی کلاس‌ها و تدریس'
      : isParent
        ? 'نمای کلی وضعیت فرزند'
        : 'نمای کلی وضعیت تحصیلی'
  const panelDesc = isAdmin
    ? 'خلاصه‌ای از مهم‌ترین اطلاعات مدیریتی برای تصمیم‌گیری سریع.'
    : isTeacher
      ? 'خلاصه‌ای از وضعیت کلاس‌ها، نمرات و فعالیت‌های آموزشی امروز.'
      : isParent
        ? 'خلاصه‌ای از وضعیت تحصیلی، حضور و پیام‌های فرزند شما.'
        : 'خلاصه‌ای از مهم‌ترین اطلاعات تحصیلی برای پیگیری سریع.'
  const sectionDesc = isAdmin
    ? 'مجموعه‌ای از ابزارهای کاربردی برای مدیر مدرسه با طراحی مدرن و دسترسی سریع.'
    : isTeacher
      ? 'مجموعه‌ای از ابزارهای کاربردی برای دبیر جهت مدیریت کلاس، نمرات و تکالیف.'
      : isParent
        ? 'امکانات پنل والدین برای پیگیری تحصیل، حضور و اطلاعیه‌های مدرسه.'
        : 'مجموعه‌ای از ابزارهای کاربردی برای دانش‌آموز با طراحی مدرن و دسترسی سریع.'
  const sectionTitle = isAdmin
    ? 'مدیریت هوشمند امور مدرسه'
    : isTeacher
      ? 'ابزارهای تدریس، منظم و در دسترس'
      : isParent
        ? 'پیگیری تحصیل فرزند، ساده و شفاف'
        : 'ابزارهای کلاس، در یک نگاه'

  const activeChild = isParent
    ? parentChildren.find((child) => child.username === parentChildUsername) || parentChildren[0] || null
    : null
  const viewHomework = activeChild ? activeChild.homework || [] : studentHomework
  const viewGrades = activeChild ? activeChild.grades || [] : studentGrades
  const viewAttendance = activeChild ? activeChild.attendance || [] : studentAttendance
  const cardIcons = {
    'برنامه هفتگی': 'calendar',
    'تکالیف و پروژه‌ها': 'clipboard',
    'کارنامه و نمرات': 'chart',
    'حضور و غیاب': 'checkCircle',
    'اعلان‌ها و پیام‌ها': 'bell',
    'تقویم آموزشی': 'calendar',
    'گفتگوی مستقیم': 'message',
    'مدیریت دانش‌آموزان': 'users',
    'مدیریت کلاس‌ها': 'layers',
    'گزارش‌گیری عملکرد': 'chart',
    'ارسال اعلان': 'bell',
    'کنترل نمرات': 'checkCircle',
    'مدیریت کاربران': 'settings',
    'ثبت حضور و غیاب': 'checkCircle',
    'ثبت نمرات': 'chart',
    'تکالیف و محتوا': 'clipboard',
    'ارتباط با اولیا و مدیر': 'message',
    'گزارش عملکرد کلاس': 'chart',
  }
  const portalSections = useMemo(() => {
    if (role === 'teacher') {
      return [
        { id: 'dashboard', label: 'داشبورد' },
        { id: 'schedule', label: 'برنامه هفتگی' },
        { id: 'attendance', label: 'حضور و غیاب' },
        { id: 'grading', label: 'ثبت نمره' },
        { id: 'teacher-homework', label: 'تکالیف و محتوا' },
        { id: 'teacher-messages', label: 'پیام‌ها' },
        { id: 'chat', label: 'گفتگو' },
        { id: 'profile', label: 'پروفایل و تنظیمات' },
      ]
    }
    if (role === 'admin') {
      return [
        { id: 'dashboard', label: 'داشبورد' },
        { id: 'admin-students', label: 'دانش‌آموزان' },
        { id: 'admin-users', label: 'کاربران' },
        { id: 'admin-classes', label: 'کلاس‌ها' },
        { id: 'admin-announcements', label: 'اعلان‌ها' },
        { id: 'admin-reports', label: 'گزارش‌ها' },
        { id: 'schedule', label: 'برنامه آموزشی' },
        { id: 'chat', label: 'گفتگو' },
        { id: 'profile', label: 'پروفایل و تنظیمات' },
      ]
    }
    if (role === 'parent') {
      return [
        { id: 'dashboard', label: 'داشبورد' },
        { id: 'schedule', label: 'برنامه هفتگی' },
        { id: 'homework', label: 'تکالیف' },
        { id: 'grades', label: 'نمرات' },
        { id: 'attendance', label: 'حضور و غیاب' },
        { id: 'messages', label: 'اعلان‌ها' },
        { id: 'profile', label: 'پروفایل و تنظیمات' },
      ]
    }
    return [
      { id: 'dashboard', label: 'داشبورد' },
      { id: 'schedule', label: 'برنامه هفتگی' },
      { id: 'homework', label: 'تکالیف' },
      { id: 'grades', label: 'نمرات' },
      { id: 'attendance', label: 'حضور و غیاب' },
      { id: 'messages', label: 'اعلان‌ها' },
      { id: 'chat', label: 'گفتگو' },
      { id: 'profile', label: 'پروفایل و تنظیمات' },
    ]
  }, [role])

  const homeworkStatusLabel = {
    pending: 'در انتظار ارسال',
    submitted: 'ارسال شده',
    late: 'گذشته از موعد',
  }

  const removeStudentHomeworkFile = async (homeworkId, file) => {
    if (isMockMode) {
      setStudentHomework((items) =>
        items.map((hw) =>
          hw.id === homeworkId
            ? { ...hw, attachments: (hw.attachments || []).filter((item) => item.id !== file.id) }
            : hw,
        ),
      )
      notify('فایل حذف شد.')
      return
    }
    const res = await portalApi.deleteHomeworkFile(file.id)
    if (!res.ok) {
      notify(res.message || 'حذف فایل ناموفق بود.')
      return
    }
    setStudentHomework((items) =>
      items.map((hw) =>
        hw.id === homeworkId
          ? { ...hw, attachments: (hw.attachments || []).filter((item) => item.id !== file.id) }
          : hw,
      ),
    )
    notify('فایل حذف شد.')
  }

  const submitHomework = (id) => {
    const target = studentHomework.find((hw) => hw.id === id)
    if (!target) return
    openModal({
      title: `ارسال تکلیف: ${target.title}`,
      desc:
        target.status === 'submitted'
          ? 'می‌توانید فایل‌های جدید (PDF یا تصویر) به ارسال خود اضافه کنید.'
          : 'فایل‌های PDF یا تصویر تکلیف را انتخاب کنید و ارسال را ثبت کنید.',
      action: target.status === 'submitted' ? 'ثبت و افزودن فایل' : 'ثبت ارسال',
      cancelAction: 'انصراف',
      done: 'تکلیف با موفقیت ارسال شد.',
      files: true,
      homeworkId: id,
      onRemoveAttachment: (file) => removeStudentHomeworkFile(id, file),
      onConfirm: async (_values, { files }) => {
        if (!isMockMode) {
          const form = new FormData()
          form.append('note', target.submissionNote || '')
          for (const file of files) form.append('files', file, file.name)
          const res = await portalApi.student.submitHomework(id, form)
          if (!res.ok) return { ok: false, message: res.message }
          setStudentHomework((items) => items.map((hw) => (hw.id === id ? { ...hw, ...res.item } : hw)))
          return
        }
        const added = files.map((file, index) => ({
          id: `local-${Date.now()}-${index}`,
          name: file.name,
          mime: file.type,
          size: file.size,
          uploadedAt: new Date().toISOString(),
          url: typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : '',
        }))
        setStudentHomework((items) =>
          items.map((hw) =>
            hw.id === id
              ? { ...hw, status: 'submitted', attachments: [...(hw.attachments || []), ...added] }
              : hw,
          ),
        )
      },
    })
  }

  const markMessageRead = async (id) => {
    if (!isMockMode) {
      const api = role === 'parent' ? portalApi.parent : portalApi.student
      const res = await api.markMessageRead(id)
      if (res.ok) setStudentMessages((items) => items.map((m) => (m.id === id ? { ...m, ...res.item } : m)))
      return
    }
    setStudentMessages((items) => items.map((m) => (m.id === id ? { ...m, read: true } : m)))
  }

  const openMessage = (msg) => {
    void markMessageRead(msg.id)
    const repliesText = (msg.replies || [])
      .map((reply) => `↩ ${reply.author} (${reply.date}): ${reply.body}`)
      .join('\n')
    openModal({
      title: msg.title,
      desc: `${msg.from} • ${msg.date}\n\n${msg.body}${repliesText ? `\n\nپاسخ‌ها:\n${repliesText}` : ''}`,
      action: 'بستن',
      done: 'پیام مشاهده شد.',
    })
  }

  const replyParentMessage = (msg) => {
    openModal({
      title: `پاسخ به: ${msg.title}`,
      desc: `گیرنده/فرستنده: ${msg.from}\nپاسخ شما برای این پیام ثبت می‌شود.`,
      action: 'ارسال پاسخ',
      cancelAction: 'انصراف',
      done: 'پاسخ پیام با موفقیت ارسال شد.',
      fields: [
        { name: 'reply', label: 'متن پاسخ', placeholder: 'متن پاسخ خود را بنویسید...', type: 'textarea', required: true },
      ],
      onConfirm: async (values) => {
        const text = String(values?.reply ?? '').trim()
        if (!isMockMode) {
          const res = await portalApi.parent.replyMessage(msg.id, { body: text })
          if (!res.ok) return { ok: false, message: res.message }
          setStudentMessages((items) => items.map((m) => (m.id === msg.id ? { ...m, ...res.item } : m)))
          return
        }
        setStudentMessages((items) =>
          items.map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  read: true,
                  replies: [
                    ...(Array.isArray(m.replies) ? m.replies : []),
                    { id: `rep-${Date.now()}`, author: portalProfile.name || 'ولی', body: text, date: 'امروز' },
                  ],
                }
              : m,
          ),
        )
      },
    })
  }

  const studentAverage = useMemo(() => {
    const grades = activeChild ? activeChild.grades || [] : studentGrades
    if (!grades.length) return 0
    const sum = grades.reduce((acc, g) => acc + (Number(g.score) || 0), 0)
    return (sum / grades.length).toFixed(1)
  }, [activeChild, studentGrades])

  const unreadMessagesCount = studentMessages.filter((m) => !m.read).length
  const pendingHomeworkCount = viewHomework.filter((hw) => hw.status !== 'submitted').length

  const attendanceStatusLabel = {
    present: 'حاضر',
    absent: 'غایب',
    late: 'تأخیر',
  }

  const applyAttendancePayload = (attendance) => {
    if (!attendance) return
    if (Array.isArray(attendance.classes)) setAttendanceClasses(attendance.classes)
    if (attendance.className || attendance.date) {
      setTeacherAttendanceMeta((prev) => ({
        className: attendance.className || prev.className,
        date: attendance.date || prev.date,
      }))
      if (attendance.date) setAttendanceDateDraft(attendance.date)
    }
    if (Array.isArray(attendance.students)) setTeacherAttendance(attendance.students)
  }

  const loadTeacherAttendance = async (nextClass, nextDate) => {
    const className = String(nextClass || teacherAttendanceMeta.className || '').trim()
    const date = String(nextDate || teacherAttendanceMeta.date || '').trim()
    if (!className || !date || attendanceBusy) return
    if (isMockMode) {
      const classChanged = className !== teacherAttendanceMeta.className
      const dateChanged = date !== teacherAttendanceMeta.date
      setTeacherAttendanceMeta({ className, date })
      setAttendanceDateDraft(date)
      if (classChanged) {
        const roster = adminStudentsSeed.filter((s) => s.className === className)
        const source = roster.length ? roster : teacherAttendanceSeed.slice(0, 3).map((s) => ({ ...s, className }))
        setTeacherAttendance(
          source.map((s, index) => ({
            id: s.id || `att-mock-${index}`,
            name: s.name || 'دانش‌آموز',
            status: 'present',
            history: s.history || makeMockAttendanceHistory(8, 0, 0),
          })),
        )
      } else if (dateChanged) {
        setTeacherAttendance((items) => items.map((s) => ({ ...s, status: 'present' })))
      }
      return
    }
    setAttendanceBusy(true)
    const res = await portalApi.teacher.attendance(className, date)
    setAttendanceBusy(false)
    if (!res.ok) {
      notify(res.message || 'بارگذاری حضور و غیاب ناموفق بود.')
      return
    }
    applyAttendancePayload({ ...res, className: res.className || className, date: res.date || date })
  }

  const setTeacherStudentStatus = async (student, status) => {
    if (!student || student.status === status || attendanceBusy) return
    if (isMockMode) {
      setTeacherAttendance((items) =>
        items.map((s) => (s.id === student.id ? { ...s, status } : s)),
      )
      return
    }
    setAttendanceBusy(true)
    const res = await portalApi.teacher.setAttendanceStatus(student.id, {
      status,
      className: teacherAttendanceMeta.className,
      date: teacherAttendanceMeta.date,
    })
    setAttendanceBusy(false)
    if (!res.ok) {
      notify(res.message || 'ثبت وضعیت حضور و غیاب ناموفق بود.')
      return
    }
    if (res.attendance) {
      applyAttendancePayload(res.attendance)
    } else {
      setTeacherAttendance((items) => items.map((s) => (s.id === student.id ? { ...s, status } : s)))
    }
    notify(`وضعیت «${student.name}» ثبت شد.`)
  }

  const markAllTeacherPresent = async () => {
    if (attendanceBusy || !teacherAttendance.length) return
    if (isMockMode) {
      setTeacherAttendance((items) => items.map((s) => ({ ...s, status: 'present' })))
      notify('همه دانش‌آموزان حاضر ثبت شدند.')
      return
    }
    setAttendanceBusy(true)
    const res = await portalApi.teacher.markAllPresent({
      className: teacherAttendanceMeta.className,
      date: teacherAttendanceMeta.date,
    })
    setAttendanceBusy(false)
    if (!res.ok) {
      notify(res.message || 'ثبت همه حاضر ناموفق بود.')
      return
    }
    if (res.attendance) applyAttendancePayload(res.attendance)
    notify('همه دانش‌آموزان حاضر ثبت شدند.')
  }

  const registerTeacherGrade = (id) => {
    const target = teacherGrades.find((g) => g.id === id)
    if (!target) return
    const normalizeDigits = (str) =>
      String(str)
        .replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
        .replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
        .replace(/،/g, '.')
        .replace(/,/g, '.')
        .trim()
    openModal({
      title: 'ثبت/ویرایش نمره',
      desc: `${target.student} • ${target.className}\n${target.assessment} • ${target.date}`,
      action: 'ثبت نمره',
      done: `نمره «${target.student}» با موفقیت ثبت شد.`,
      fields: [
        {
          name: 'outOf',
          label: 'مقیاس نمره',
          type: 'select',
          required: true,
          initialValue: String(target.outOf || 20),
          options: [
            { value: '5', label: 'از ۵ نمره' },
            { value: '10', label: 'از ۱۰ نمره' },
            { value: '20', label: 'از ۲۰ نمره' },
          ],
        },
        {
          name: 'score',
          label: 'نمره',
          placeholder: 'مثلاً ۱۸ یا 4.5',
          required: true,
          initialValue: ['-', '—', ''].includes(String(target.score)) ? '' : String(target.score),
          validate: (value, allValues) => {
            const normalized = normalizeDigits(value)
            if (!/^\d{1,2}(\.\d{1,2})?$/.test(normalized)) return 'نمره باید عددی معتبر باشد.'
            const num = Number(normalized)
            const max = Number(allValues?.outOf || target.outOf || 20)
            if (Number.isNaN(num) || num < 0 || num > max) return `نمره باید بین ۰ تا ${max} باشد.`
            return ''
          },
        },
      ],
      onConfirm: async (values) => {
        const payload = { score: normalizeDigits(values.score).trim(), outOf: Number(values.outOf) }
        if (!isMockMode) {
          const res = await portalApi.teacher.updateGrade(id, payload)
          if (!res.ok) return { ok: false, message: res.message }
          setTeacherGrades((items) => items.map((g) => (g.id === id ? { ...g, ...res.item } : g)))
          return
        }
        setTeacherGrades((items) =>
          items.map((g) => (g.id === id ? { ...g, ...payload } : g)),
        )
      },
    })
  }

  const addTeacherGrade = () => {
    openModal({
      title: 'ثبت نمره جدید',
      desc: 'دانش‌آموز، درس و ارزیابی نمره جدید را وارد کنید.',
      action: 'ثبت نمره',
      done: 'نمره جدید با موفقیت ثبت شد.',
      fields: [
        {
          name: 'studentId',
          label: 'دانش‌آموز',
          type: 'select',
          required: true,
          initialValue: teacherStudents[0]?.id || '',
          options: teacherStudents.map((s) => ({ value: s.id, label: `${s.name} — ${s.className}` })),
        },
        { name: 'subject', label: 'درس', placeholder: 'مثلاً ریاضی', required: true },
        { name: 'assessment', label: 'عنوان ارزیابی', placeholder: 'مثلاً آزمون فصل ۴', required: true },
        {
          name: 'date',
          label: 'تاریخ',
          placeholder: 'مثلاً ۱۴۰۵/۰۹/۱۰',
          required: true,
          initialValue: new Date().toLocaleDateString('fa-IR-u-nu-latn'),
        },
        {
          name: 'outOf',
          label: 'مقیاس نمره',
          type: 'select',
          required: true,
          initialValue: '20',
          options: [
            { value: '5', label: 'از ۵ نمره' },
            { value: '10', label: 'از ۱۰ نمره' },
            { value: '20', label: 'از ۲۰ نمره' },
          ],
        },
        {
          name: 'score',
          label: 'نمره',
          placeholder: 'مثلاً ۱۸ یا 4.5',
          required: true,
          validate: (value, allValues) => {
            const normalized = normalizeGradeDigits(value)
            if (!/^\d{1,2}(\.\d{1,2})?$/.test(normalized)) return 'نمره باید عددی معتبر باشد.'
            const num = Number(normalized)
            const max = Number(allValues?.outOf || 20)
            if (Number.isNaN(num) || num < 0 || num > max) return `نمره باید بین ۰ تا ${max} باشد.`
            return ''
          },
        },
      ],
      onConfirm: async (values) => {
        const score = normalizeGradeDigits(values.score)
        const payload = {
          studentId: values.studentId,
          subject: values.subject,
          assessment: values.assessment,
          date: values.date,
          score,
          outOf: Number(values.outOf),
        }
        if (!isMockMode) {
          const res = await portalApi.teacher.addGrade(payload)
          if (!res.ok) return { ok: false, message: res.message }
          setTeacherGrades((items) => [res.item, ...items])
          return
        }
        const student = teacherStudents.find((s) => s.id === values.studentId)
        setTeacherGrades((items) => [
          {
            id: `gr-${Date.now()}`,
            student: student?.name || '—',
            className: student?.className || '',
            subject: values.subject,
            assessment: values.assessment,
            date: values.date,
            score,
            outOf: Number(values.outOf),
          },
          ...items,
        ])
      },
    })
  }

  const teacherHomeworkStatusLabel = {
    active: 'فعال',
    review: 'در حال بررسی',
    closed: 'بسته شده',
  }

  const addTeacherHomework = () => {
    openModal({
      title: 'افزودن تکلیف/محتوا',
      desc: 'اطلاعات تکلیف یا محتوای آموزشی جدید را وارد کنید.',
      action: 'افزودن',
      draftKey: 'teacher-homework-new',
      done: 'تکلیف/محتوای جدید با موفقیت اضافه شد.',
      fields: [
        { name: 'title', label: 'عنوان تکلیف/محتوا', placeholder: 'مثلاً تمرین‌های فصل ۴', required: true },
        { name: 'className', label: 'کلاس', placeholder: 'مثلاً هشتم پویش', required: true, initialValue: 'هشتم پویش' },
        { name: 'due', label: 'موعد تحویل', placeholder: 'مثلاً ۱۴۰۵/۰۹/۱۰', required: true },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.teacher.addHomework(values)
          if (!res.ok) return { ok: false, message: res.message }
          setTeacherHomework((items) => [res.item, ...items])
          return
        }
        setTeacherHomework((items) => [
          { id: `th-${Date.now()}`, title: values.title, className: values.className, due: values.due, status: 'active', submissions: '۰/۲۴' },
          ...items,
        ])
      },
    })
  }

  const toggleTeacherHomeworkStatus = (id) => {
    const target = teacherHomework.find((hw) => hw.id === id)
    if (!target) return
    const next = target.status === 'active' ? 'review' : target.status === 'review' ? 'closed' : 'active'
    if (!isMockMode) {
      void portalApi.teacher.updateHomeworkStatus(id, { status: next }).then((res) => {
        if (!res.ok) {
          notify(res.message || 'تغییر وضعیت تکلیف ناموفق بود.')
          return
        }
        setTeacherHomework((items) => items.map((hw) => (hw.id === id ? { ...hw, ...res.item } : hw)))
        notify('وضعیت تکلیف به‌روزرسانی شد.')
      })
      return
    }
    setTeacherHomework((items) =>
      items.map((hw) => (hw.id === id ? { ...hw, status: next } : hw)),
    )
    notify('وضعیت تکلیف به‌روزرسانی شد.')
  }

  const deleteTeacherHomework = (hw) => {
    openModal({
      title: 'حذف تکلیف/محتوا',
      desc: `آیا از حذف «${hw.title}» مطمئن هستید؟ ارسال‌های ثبت‌شده برای این تکلیف هم حذف می‌شوند و این کار قابل بازگشت نیست.`,
      action: 'حذف تکلیف',
      cancelAction: 'انصراف',
      danger: true,
      done: 'تکلیف/محتوا حذف شد.',
      onConfirm: async () => {
        if (!isMockMode) {
          const res = await portalApi.teacher.deleteHomework(hw.id)
          if (!res.ok) return { ok: false, message: res.message }
          setTeacherHomework((items) => items.filter((item) => item.id !== hw.id))
          return
        }
        setTeacherHomework((items) => items.filter((item) => item.id !== hw.id))
      },
    })
  }

  const openTeacherHomeworkDetails = async (hw) => {
    let submissions = []
    if (!isMockMode) {
      const res = await portalApi.teacher.homeworkSubmissions(hw.id)
      if (!res.ok) {
        notify(res.message || 'دریافت تحویل‌ها ناموفق بود.')
        return
      }
      submissions = res.items || []
    } else {
      submissions = [
        { username: 'student', studentName: 'دانش‌آموز نمونه', status: 'submitted', note: '', submittedAt: new Date().toISOString(), files: [] },
      ]
    }
    const content = (
      <div className="portal-submissions">
        <h4>تحویل‌ها ({toFaDigits(submissions.length)})</h4>
        {submissions.length ? (
          submissions.map((sub) => (
            <div key={sub.username} className="portal-submission-row">
              <div className="portal-submission-head">
                <strong>{sub.studentName}</strong>
                <span className={`portal-status ${sub.status === 'submitted' ? 'submitted' : 'late'}`}>
                  {sub.status === 'late' ? 'گذشته از موعد' : 'ارسال شده'}
                </span>
              </div>
              {sub.note && <p className="portal-item-note">{sub.note}</p>}
              {Array.isArray(sub.files) && sub.files.length ? (
                <div className="portal-file-list">
                  {sub.files.map((file) => (
                    <a key={file.id} className="portal-file-chip" href={file.url} target="_blank" rel="noreferrer">
                      <Icon name={fileIconName(file.mime)} size={16} />
                      <span>{file.name}</span>
                      <small>{formatBytesFa(file.size)}</small>
                    </a>
                  ))}
                </div>
              ) : (
                <p className="portal-item-meta">فایلی بارگذاری نشده است.</p>
              )}
            </div>
          ))
        ) : (
          <p className="portal-item-meta">هنوز دانش‌آموزی این تکلیف را تحویل نداده است.</p>
        )}
      </div>
    )
    openModal({
      title: hw.title,
      desc: `${hw.className} • موعد: ${hw.due} • تحویل‌ها: ${hw.submissions}\nوضعیت: ${teacherHomeworkStatusLabel[hw.status]}`,
      content,
      wide: true,
      action: 'بستن',
      done: 'جزئیات تحویل‌ها نمایش داده شد.',
    })
  }

  const openTeacherMessage = (msg) => {
    if (!isMockMode) {
      void portalApi.teacher.markMessageRead(msg.id).then((res) => {
        if (res.ok) setTeacherMessages((items) => items.map((m) => (m.id === msg.id ? { ...m, ...res.item } : m)))
      })
    } else {
      setTeacherMessages((items) => items.map((m) => (m.id === msg.id ? { ...m, read: true } : m)))
    }
    const repliesText = (msg.replies || [])
      .map((reply) => `↩ ${reply.author} (${reply.date}): ${reply.body}`)
      .join('\n')
    openModal({
      title: msg.title,
      desc: `${msg.from} • ${msg.date}\n\n${msg.body}${repliesText ? `\n\nپاسخ‌ها:\n${repliesText}` : ''}`,
      action: 'بستن',
      done: 'پیام مشاهده شد.',
    })
  }

  const replyTeacherMessage = (msg) => {
    openModal({
      title: `پاسخ به: ${msg.title}`,
      desc: `گیرنده/فرستنده: ${msg.from}\nپاسخ شما برای این پیام ثبت می‌شود.`,
      action: 'ارسال پاسخ',
      cancelAction: 'انصراف',
      done: 'پاسخ پیام با موفقیت ارسال شد.',
      fields: [
        { name: 'reply', label: 'متن پاسخ', placeholder: 'متن پاسخ خود را بنویسید...', type: 'textarea', required: true },
      ],
      onConfirm: async (values) => {
        const text = String(values?.reply ?? '').trim()
        if (!isMockMode) {
          const res = await portalApi.teacher.replyMessage(msg.id, { body: text })
          if (!res.ok) return { ok: false, message: res.message }
          setTeacherMessages((items) => items.map((m) => (m.id === msg.id ? { ...m, ...res.item } : m)))
          return
        }
        setTeacherMessages((items) =>
          items.map((m) =>
            m.id === msg.id
              ? {
                  ...m,
                  read: true,
                  replies: [
                    ...(Array.isArray(m.replies) ? m.replies : []),
                    { id: `rep-${Date.now()}`, author: 'دبیر', body: text, date: 'امروز' },
                  ],
                }
              : m,
          ),
        )
      },
    })
  }

  const teacherUnreadMessagesCount = teacherMessages.filter((m) => !m.read).length
  const teacherPendingGradesCount = teacherGrades.filter((g) => ['-', '—', ''].includes(String(g.score ?? ''))).length
  const teacherActiveHomeworkCount = teacherHomework.filter((hw) => hw.status === 'active').length
  const attendanceSummary = teacherAttendance.reduce(
    (acc, s) => {
      acc[s.status] += 1
      return acc
    },
    { present: 0, absent: 0, late: 0 },
  )

  const adminStudentStatusLabel = {
    active: 'فعال',
    leave: 'مرخصی',
    transferred: 'انتقالی',
  }

  const adminAnnouncementStatusLabel = {
    sent: 'ارسال شده',
    draft: 'پیش‌نویس',
  }

  const adminReportStatusLabel = {
    ready: 'آماده',
    'in-progress': 'در حال تهیه',
  }

  const addAdminStudent = () => {
    openModal({
      title: 'ثبت دانش‌آموز جدید',
      desc: 'اطلاعات دانش‌آموز جدید را وارد کنید.',
      action: 'ثبت دانش‌آموز',
      draftKey: 'admin-student-new',
      done: 'دانش‌آموز جدید با موفقیت ثبت شد.',
      fields: [
        { name: 'name', label: 'نام و نام خانوادگی', placeholder: 'مثلاً علی رضایی', required: true },
        { name: 'className', label: 'کلاس', placeholder: 'مثلاً هشتم پویش', required: true },
        { name: 'contact', label: 'شماره تماس', placeholder: 'مثلاً 09123456789', required: false },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.admin.addStudent(values)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminStudents((items) => [res.item, ...items])
          return
        }
        setAdminStudents((items) => [{ id: `st-${Date.now()}`, name: values.name, className: values.className, average: '—', status: 'active', contact: values.contact || '—' }, ...items])
      },
    })
  }

  const editAdminStudent = (student) => {
    openModal({
      title: 'ویرایش دانش‌آموز',
      desc: `اطلاعات «${student.name}» را ویرایش کنید.`,
      action: 'ذخیره تغییرات',
      done: 'اطلاعات دانش‌آموز به‌روزرسانی شد.',
      fields: [
        { name: 'name', label: 'نام و نام خانوادگی', placeholder: 'نام دانش‌آموز', required: true, initialValue: student.name },
        { name: 'className', label: 'کلاس', placeholder: 'نام کلاس', required: true, initialValue: student.className === 'بدون کلاس' ? '' : student.className },
        { name: 'contact', label: 'شماره تماس', placeholder: 'شماره تماس', required: false, initialValue: student.contact === '—' ? '' : student.contact },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.admin.updateStudent(student.id, { name: values.name, className: values.className, contact: values.contact || '—' })
          if (!res.ok) return { ok: false, message: res.message }
          setAdminStudents((items) => items.map((s) => (s.id === student.id ? { ...s, ...res.item } : s)))
          return
        }
        setAdminStudents((items) =>
          items.map((s) => (s.id === student.id ? { ...s, name: values.name, className: values.className, contact: values.contact || '—' } : s)),
        )
      },
    })
  }

  const addAdminClass = () => {
    openModal({
      title: 'افزودن کلاس جدید',
      desc: 'اطلاعات کلاس جدید را وارد کنید.',
      action: 'ایجاد کلاس',
      draftKey: 'admin-class-new',
      done: 'کلاس جدید با موفقیت ایجاد شد.',
      fields: [
        { name: 'name', label: 'نام کلاس', placeholder: 'مثلاً هشتم شایستگی', required: true },
        { name: 'grade', label: 'پایه', placeholder: 'مثلاً پایه هشتم', required: true },
        { name: 'teacher', label: 'معلم مسئول', placeholder: 'مثلاً خانم کریمی', required: true },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.admin.addClass(values)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminClasses((items) => [res.item, ...items])
          return
        }
        setAdminClasses((items) => [{ id: `cl-${Date.now()}`, name: values.name, grade: values.grade, teacher: values.teacher, students: 0, schedule: 'برنامه‌ریزی نشده', status: 'active' }, ...items])
      },
    })
  }

  const editAdminClass = (cls) => {
    openModal({
      title: 'ویرایش کلاس',
      desc: `اطلاعات کلاس «${cls.name}» را ویرایش کنید.`,
      action: 'ذخیره تغییرات',
      done: 'اطلاعات کلاس به‌روزرسانی شد.',
      fields: [
        { name: 'name', label: 'نام کلاس', placeholder: 'نام کلاس', required: true, initialValue: cls.name },
        { name: 'grade', label: 'پایه', placeholder: 'پایه', required: true, initialValue: cls.grade === 'تعیین نشده' ? '' : cls.grade },
        { name: 'teacher', label: 'معلم مسئول', placeholder: 'معلم مسئول', required: true, initialValue: cls.teacher === 'تعیین نشده' ? '' : cls.teacher },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.admin.updateClass(cls.id, values)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminClasses((items) => items.map((c) => (c.id === cls.id ? { ...c, ...res.item } : c)))
          return
        }
        setAdminClasses((items) =>
          items.map((c) => (c.id === cls.id ? { ...c, name: values.name, grade: values.grade, teacher: values.teacher } : c)),
        )
      },
    })
  }

  const addAdminAnnouncement = () => {
    openModal({
      title: 'ایجاد اعلان جدید',
      desc: 'اعلان جدید را به‌صورت پیش‌نویس ایجاد کنید.',
      action: 'ذخیره پیش‌نویس',
      draftKey: 'admin-announcement-new',
      done: 'اعلان جدید به‌صورت پیش‌نویس ذخیره شد.',
      fields: [
        { name: 'title', label: 'عنوان اعلان', placeholder: 'مثلاً برگزاری جلسه اولیا', required: true },
        { name: 'audience', label: 'مخاطبان', placeholder: 'مثلاً همه دانش‌آموزان و اولیا', required: true },
        { name: 'body', label: 'متن اعلان', placeholder: 'متن اعلان را بنویسید...', type: 'textarea', required: true },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.admin.addAnnouncement({ ...values, status: 'draft' })
          if (!res.ok) return { ok: false, message: res.message }
          setAdminAnnouncements((items) => [res.item, ...items])
          return
        }
        setAdminAnnouncements((items) => [{ id: `an-${Date.now()}`, title: values.title, audience: values.audience, date: '۱۴۰۵/۰۹/۰۱', status: 'draft', body: values.body }, ...items])
      },
    })
  }

  const sendAdminAnnouncement = (id) => {
    const target = adminAnnouncements.find((a) => a.id === id)
    if (!target) return
    openModal({
      title: 'ارسال اعلان',
      desc: `آیا از ارسال اعلان «${target.title}» برای مخاطبان (${target.audience}) مطمئن هستید؟`,
      action: 'ارسال اعلان',
      cancelAction: 'انصراف',
      done: 'اعلان با موفقیت ارسال شد.',
      onConfirm: async () => {
        if (!isMockMode) {
          const res = await portalApi.admin.updateAnnouncement(id, { status: 'sent' })
          if (!res.ok) return { ok: false, message: res.message }
          setAdminAnnouncements((items) => items.map((a) => (a.id === id ? { ...a, ...res.item } : a)))
          return
        }
        setAdminAnnouncements((items) => items.map((a) => (a.id === id ? { ...a, status: 'sent' } : a)))
      },
    })
  }

  const openAdminAnnouncement = (announcement) => {
    openModal({
      title: announcement.title,
      desc: `مخاطب: ${announcement.audience}\nتاریخ: ${announcement.date}\nوضعیت: ${adminAnnouncementStatusLabel[announcement.status]}\n\n${announcement.body}`,
      action: 'بستن',
      done: 'جزئیات اعلان نمایش داده شد.',
    })
  }

  const openAdminReport = (report) => {
    openModal({
      title: report.title,
      desc: `نوع: ${report.type}\nبازه: ${report.period}\nوضعیت: ${adminReportStatusLabel[report.status]}\n\n${report.summary}`,
      action: 'بستن',
      done: 'جزئیات گزارش نمایش داده شد.',
    })
  }

  const adminUserRoleLabel = {
    admin: 'مدیر',
    teacher: 'دبیر',
    student: 'دانش‌آموز',
    parent: 'ولی',
  }

  const adminUserRoleOptions = [
    { value: 'student', label: 'دانش‌آموز' },
    { value: 'teacher', label: 'دبیر' },
    { value: 'admin', label: 'مدیر' },
    { value: 'parent', label: 'ولی' },
  ]

  const adminChildOptions = [
    { value: '', label: 'بدون اتصال' },
    ...adminUsers
      .filter((u) => u.role === 'student')
      .map((u) => ({
        value: u.username,
        label: `${u.displayName} (${u.username})${u.className ? ` — ${u.className}` : ''}`,
      })),
  ]

  const addAdminUser = () => {
    openModal({
      title: 'ساخت کاربر جدید',
      desc: 'اطلاعات حساب کاربری جدید را وارد کنید. کاربر می‌تواند با همین نام کاربری و رمز عبور وارد شود.',
      action: 'ساخت حساب',
      done: 'حساب کاربری جدید ساخته شد.',
      draftKey: 'admin-user-new',
      fields: [
        {
          name: 'displayName',
          label: 'نام نمایشی',
          placeholder: 'مثلاً علی رضایی',
          required: true,
          validate: (value) => (value.trim().length < 2 ? 'نام نمایشی باید حداقل ۲ نویسه باشد.' : ''),
        },
        {
          name: 'username',
          label: 'نام کاربری',
          placeholder: 'مثلاً ali.rezaei',
          required: true,
          hint: '۳ تا ۳۲ نویسه بدون فاصله؛ فقط حرف، عدد و . _ - مجاز است.',
          validate: (value) => validateUsernameField(value),
        },
        {
          name: 'password',
          label: 'رمز عبور',
          type: 'password',
          placeholder: 'حداقل ۸ نویسه شامل حرف و عدد',
          required: true,
          hint: 'رمز عبور به‌صورت امن (هش bcrypt) ذخیره می‌شود و در پیش‌نویس نگه داشته نمی‌شود.',
          validate: (value, allValues) => validateStrongPassword(value, allValues?.username || ''),
        },
        {
          name: 'role',
          label: 'نقش کاربر',
          type: 'select',
          required: true,
          initialValue: 'student',
          options: adminUserRoleOptions,
        },
        {
          name: 'className',
          label: 'کلاس (ویژه دانش‌آموز)',
          type: 'select',
          required: false,
          initialValue: '',
          options: [{ value: '', label: 'بدون کلاس' }, ...adminClasses.map((c) => ({ value: c.name, label: `${c.name}${c.teacher ? ` — ${c.teacher}` : ''}` }))],
        },
        {
          name: 'childUsername',
          label: 'دانش‌آموز مرتبط (ویژه ولی)',
          type: 'select',
          required: false,
          initialValue: '',
          options: adminChildOptions,
          hint: 'برای حساب ولی، دانش‌آموزی را که این حساب باید وضعیت او را ببیند انتخاب کنید.',
        },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.admin.createUser(values)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminUsers((items) => [res.item, ...items])
          return
        }
        const username = values.username.trim()
        if (adminUsers.some((u) => u.username.toLowerCase() === username.toLowerCase())) {
          return { ok: false, message: 'این نام کاربری قبلاً ثبت شده است.' }
        }
        const childUser =
          values.role === 'parent'
            ? adminUsers.find((u) => u.role === 'student' && u.username === values.childUsername)
            : null
        setAdminUsers((items) => [
          {
            id: `usr-${Date.now()}`,
            username,
            displayName: values.displayName.trim(),
            role: values.role,
            className: values.role === 'parent' ? '' : values.className || '',
            childUsername: values.role === 'parent' ? childUser?.username || '' : '',
            childName: values.role === 'parent' ? childUser?.displayName || '' : '',
            active: true,
            createdAt: 'امروز',
          },
          ...items,
        ])
      },
    })
  }

  const editAdminUser = (user) => {
    openModal({
      title: 'ویرایش کاربر',
      desc: `اطلاعات حساب «${user.displayName}» (${user.username}) را ویرایش کنید.`,
      action: 'ذخیره تغییرات',
      done: 'اطلاعات کاربر به‌روزرسانی شد.',
      fields: [
        {
          name: 'displayName',
          label: 'نام نمایشی',
          placeholder: 'نام نمایشی کاربر',
          required: true,
          initialValue: user.displayName,
          validate: (value) => (value.trim().length < 2 ? 'نام نمایشی باید حداقل ۲ نویسه باشد.' : ''),
        },
        {
          name: 'role',
          label: 'نقش کاربر',
          type: 'select',
          required: true,
          initialValue: user.role,
          options: adminUserRoleOptions,
        },
        {
          name: 'className',
          label: 'کلاس (ویژه دانش‌آموز)',
          type: 'select',
          required: false,
          initialValue: user.role === 'parent' ? '' : user.className || '',
          options: [
            { value: '', label: 'بدون کلاس' },
            ...adminClasses.map((c) => ({ value: c.name, label: `${c.name}${c.teacher ? ` — ${c.teacher}` : ''}` })),
            ...(user.className && !adminClasses.some((c) => c.name === user.className)
              ? [{ value: user.className, label: user.className }]
              : []),
          ],
        },
        {
          name: 'childUsername',
          label: 'دانش‌آموز مرتبط (ویژه ولی)',
          type: 'select',
          required: false,
          initialValue: user.role === 'parent' ? user.childUsername || '' : '',
          options: adminChildOptions,
          hint: 'برای حساب ولی، دانش‌آموزی را که این حساب باید وضعیت او را ببیند انتخاب کنید.',
        },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.admin.updateUser(user.id, values)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminUsers((items) => items.map((u) => (u.id === user.id ? { ...u, ...res.item } : u)))
          return
        }
        if (user.username === 'admin' && values.role !== 'admin') {
          return { ok: false, message: 'نقش حساب مدیر اصلی قابل تغییر نیست.' }
        }
        const childUser =
          values.role === 'parent'
            ? adminUsers.find((u) => u.role === 'student' && u.username === values.childUsername)
            : null
        setAdminUsers((items) =>
          items.map((u) =>
            u.id === user.id
              ? {
                  ...u,
                  displayName: values.displayName,
                  role: values.role,
                  className: values.role === 'parent' ? '' : values.className || '',
                  childUsername: values.role === 'parent' ? childUser?.username || '' : '',
                  childName: values.role === 'parent' ? childUser?.displayName || '' : '',
                }
              : u,
          ),
        )
      },
    })
  }

  const resetAdminUserPassword = (user) => {
    openModal({
      title: 'بازنشانی رمز عبور',
      desc: `رمز عبور جدید برای «${user.displayName}» (${user.username}) تعیین کنید.`,
      action: 'تغییر رمز عبور',
      done: 'رمز عبور کاربر با موفقیت تغییر کرد.',
      fields: [
        {
          name: 'password',
          label: 'رمز عبور جدید',
          type: 'password',
          placeholder: 'حداقل ۸ نویسه شامل حرف و عدد',
          required: true,
          hint: 'کاربر با رمز جدید وارد می‌شود و نشست‌های قبلی او بسته می‌شوند.',
          validate: (value) => validateStrongPassword(value, user.username),
        },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.admin.resetUserPassword(user.id, { password: values.password })
          if (!res.ok) return { ok: false, message: res.message }
        }
      },
    })
  }

  const toggleAdminUserActive = (user) => {
    const nextActive = user.active === false
    openModal({
      title: nextActive ? 'فعال‌سازی کاربر' : 'غیرفعال‌سازی کاربر',
      desc: nextActive
        ? `آیا می‌خواهید حساب «${user.displayName}» دوباره فعال شود؟`
        : `آیا می‌خواهید حساب «${user.displayName}» غیرفعال شود؟ کاربر دیگر نمی‌تواند وارد شود و نشست‌های فعالش بسته می‌شوند.`,
      action: nextActive ? 'فعال‌سازی' : 'غیرفعال‌سازی',
      cancelAction: 'انصراف',
      done: nextActive ? 'حساب کاربر فعال شد.' : 'حساب کاربر غیرفعال شد.',
      onConfirm: async () => {
        if (!isMockMode) {
          const res = await portalApi.admin.updateUser(user.id, { active: nextActive })
          if (!res.ok) return { ok: false, message: res.message }
          setAdminUsers((items) => items.map((u) => (u.id === user.id ? { ...u, ...res.item } : u)))
          return
        }
        if (!nextActive && user.username === 'admin') {
          return { ok: false, message: 'حساب مدیر اصلی را نمی‌توان غیرفعال کرد.' }
        }
        setAdminUsers((items) => items.map((u) => (u.id === user.id ? { ...u, active: nextActive } : u)))
      },
    })
  }

  const deleteAdminUser = (user) => {
    openModal({
      title: 'حذف کاربر',
      desc: `آیا از حذف حساب «${user.displayName}» (${user.username}) مطمئن هستید؟ این کار قابل بازگشت نیست.`,
      action: 'حذف حساب',
      cancelAction: 'انصراف',
      danger: true,
      done: 'کاربر حذف شد.',
      onConfirm: async () => {
        if (!isMockMode) {
          const res = await portalApi.admin.deleteUser(user.id)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminUsers((items) => items.filter((u) => u.id !== user.id))
          return
        }
        if (user.username === 'admin') {
          return { ok: false, message: 'حساب مدیر اصلی قابل حذف نیست.' }
        }
        setAdminUsers((items) => items.filter((u) => u.id !== user.id))
      },
    })
  }

  const deleteAdminStudent = (student) => {
    openModal({
      title: 'حذف دانش‌آموز',
      desc: `آیا از حذف «${student.name}» مطمئن هستید؟ رکوردهای حضور و غیاب مرتبط نیز حذف می‌شوند و این کار قابل بازگشت نیست.`,
      action: 'حذف دانش‌آموز',
      cancelAction: 'انصراف',
      danger: true,
      done: 'دانش‌آموز حذف شد.',
      onConfirm: async () => {
        if (!isMockMode) {
          const res = await portalApi.admin.deleteStudent(student.id)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminStudents((items) => items.filter((s) => s.id !== student.id))
          return
        }
        setAdminStudents((items) => items.filter((s) => s.id !== student.id))
      },
    })
  }

  const deleteAdminClass = (cls) => {
    openModal({
      title: 'حذف کلاس',
      desc: `آیا از حذف کلاس «${cls.name}» مطمئن هستید؟ این کار قابل بازگشت نیست.`,
      action: 'حذف کلاس',
      cancelAction: 'انصراف',
      danger: true,
      done: 'کلاس حذف شد.',
      onConfirm: async () => {
        if (!isMockMode) {
          const res = await portalApi.admin.deleteClass(cls.id)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminClasses((items) => items.filter((c) => c.id !== cls.id))
          return
        }
        setAdminClasses((items) => items.filter((c) => c.id !== cls.id))
      },
    })
  }

  const deleteAdminAnnouncement = (announcement) => {
    openModal({
      title: 'حذف اعلان',
      desc: `آیا از حذف اعلان «${announcement.title}» مطمئن هستید؟ پیام‌های تحویل‌شده مرتبط نیز حذف می‌شوند.`,
      action: 'حذف اعلان',
      cancelAction: 'انصراف',
      danger: true,
      done: 'اعلان حذف شد.',
      onConfirm: async () => {
        if (!isMockMode) {
          const res = await portalApi.admin.deleteAnnouncement(announcement.id)
          if (!res.ok) return { ok: false, message: res.message }
          setAdminAnnouncements((items) => items.filter((a) => a.id !== announcement.id))
          return
        }
        setAdminAnnouncements((items) => items.filter((a) => a.id !== announcement.id))
      },
    })
  }

  const refreshAdminReport = async (report) => {
    if (!isMockMode) {
      const res = await portalApi.admin.refreshReport(report.id)
      if (!res.ok) {
        notify(res.message || 'به‌روزرسانی گزارش ناموفق بود.')
        return
      }
      setAdminReports((items) => items.map((r) => (r.id === report.id ? { ...r, ...res.item } : r)))
    }
    notify('گزارش با آخرین اطلاعات به‌روزرسانی شد.')
  }

  const editPortalProfile = () => {
    openModal({
      title: 'ویرایش پروفایل',
      desc: 'نام نمایشی و شماره تماس حساب خود را ویرایش کنید.',
      action: 'ذخیره تغییرات',
      done: 'اطلاعات پروفایل به‌روزرسانی شد.',
      fields: [
        {
          name: 'displayName',
          label: 'نام نمایشی',
          placeholder: 'نام و نام خانوادگی',
          required: true,
          initialValue: portalProfile.name || '',
          validate: (value) => (value.trim().length < 2 ? 'نام نمایشی باید حداقل ۲ نویسه باشد.' : ''),
        },
        {
          name: 'phone',
          label: 'شماره تماس',
          placeholder: 'مثلاً 09123456789',
          required: false,
          initialValue: portalProfile.phone === '—' ? '' : portalProfile.phone || '',
        },
      ],
      onConfirm: async (values) => {
        if (!isMockMode) {
          const res = await portalApi.updateProfile({ displayName: values.displayName, phone: values.phone || '' })
          if (!res.ok) return { ok: false, message: res.message }
          setPortalProfile((prev) => ({ ...prev, ...res.profile }))
          if (role === 'admin') {
            setAdminUsers((items) =>
              items.map((u) => (u.username === res.profile.username ? { ...u, displayName: res.profile.name } : u)),
            )
          }
          return
        }
        setPortalProfile((prev) => ({ ...prev, name: values.displayName, phone: values.phone || '—' }))
        if (role === 'admin') {
          setAdminUsers((items) =>
            items.map((u) => (u.username === portalProfile.username ? { ...u, displayName: values.displayName } : u)),
          )
        }
      },
    })
  }

  const savePortalSettings = async () => {
    if (!isMockMode) {
      const res = await portalApi.updateSettings({
        notifications: portalSettings.notifications !== false,
        summary: portalSettings.summary !== false,
      })
      if (!res.ok) {
        notify(res.message || 'ذخیره تنظیمات ناموفق بود.')
        return
      }
      if (res.settings) setPortalSettings(res.settings)
    }
    notify('تنظیمات پنل ذخیره شد.')
  }

  const adminActiveStudentsCount = adminStudents.filter((s) => s.status === 'active').length
  const adminDraftAnnouncementsCount = adminAnnouncements.filter((a) => a.status === 'draft').length
  const adminReadyReportsCount = adminReports.filter((r) => r.status === 'ready').length

  const normalizeText = (v) => String(v ?? '').toLowerCase()

  const filteredChatContacts = chatContacts.filter((contact) => {
    const q = normalizeText(chatQuery)
    return (
      !q ||
      normalizeText(
        `${contact.displayName} ${contact.username} ${chatRoleLabels[contact.role] || ''} ${contact.lastMessage || ''}`,
      ).includes(q)
    )
  })
  const chatActiveContact = chatContacts.find((contact) => contact.username === chatActive) || null

  const filteredGroupChats = groupChats.filter((group) => {
    const q = normalizeText(groupChatQuery)
    return !q || normalizeText(`${group.title} ${group.className} ${group.teacher}`).includes(q)
  })
  const groupChatActiveItem = groupChats.find((group) => group.className === groupChatActive) || null

  const filteredStudentHomework = viewHomework.filter((hw) => {
    const q = normalizeText(studentHomeworkQuery)
    const matchQ = !q || normalizeText(`${hw.title} ${hw.subject} ${hw.teacher}`).includes(q)
    const matchStatus = studentHomeworkFilter === 'all' || hw.status === studentHomeworkFilter
    return matchQ && matchStatus
  })

  const filteredStudentMessages = studentMessages.filter((msg) => {
    const q = normalizeText(studentMessagesQuery)
    const matchQ = !q || normalizeText(`${msg.title} ${msg.from} ${msg.body}`).includes(q)
    const matchStatus =
      studentMessagesFilter === 'all' ||
      (studentMessagesFilter === 'read' && msg.read) ||
      (studentMessagesFilter === 'unread' && !msg.read)
    return matchQ && matchStatus
  })

  const filteredTeacherGrades = teacherGrades.filter((g) => {
    const q = normalizeText(teacherGradesQuery)
    return !q || normalizeText(`${g.student} ${g.assessment} ${g.className}`).includes(q)
  })

  const filteredTeacherHomework = teacherHomework.filter((hw) => {
    const q = normalizeText(teacherHomeworkQuery)
    const matchQ = !q || normalizeText(`${hw.title} ${hw.className}`).includes(q)
    const matchStatus = teacherHomeworkFilter === 'all' || hw.status === teacherHomeworkFilter
    return matchQ && matchStatus
  })

  const filteredTeacherMessages = teacherMessages.filter((msg) => {
    const q = normalizeText(teacherMessagesQuery)
    return !q || normalizeText(`${msg.title} ${msg.from} ${msg.body}`).includes(q)
  })

  const filteredAdminStudents = adminStudents.filter((s) => {
    const q = normalizeText(adminStudentsQuery)
    const matchQ = !q || normalizeText(`${s.name} ${s.className} ${s.contact}`).includes(q)
    const matchStatus = adminStudentsFilter === 'all' || s.status === adminStudentsFilter
    return matchQ && matchStatus
  })

  const filteredAdminClasses = adminClasses.filter((c) => {
    const q = normalizeText(adminClassesQuery)
    return !q || normalizeText(`${c.name} ${c.grade} ${c.teacher}`).includes(q)
  })

  const filteredAdminAnnouncements = adminAnnouncements.filter((a) => {
    const q = normalizeText(adminAnnouncementsQuery)
    const matchQ = !q || normalizeText(`${a.title} ${a.audience} ${a.body}`).includes(q)
    const matchStatus = adminAnnouncementsFilter === 'all' || a.status === adminAnnouncementsFilter
    return matchQ && matchStatus
  })

  const filteredAdminReports = adminReports.filter((r) => {
    const q = normalizeText(adminReportsQuery)
    const matchQ = !q || normalizeText(`${r.title} ${r.type} ${r.period} ${r.summary}`).includes(q)
    const matchStatus = adminReportsFilter === 'all' || r.status === adminReportsFilter
    return matchQ && matchStatus
  })

  const filteredAdminUsers = adminUsers.filter((u) => {
    const q = normalizeText(adminUsersQuery)
    const matchQ = !q || normalizeText(`${u.displayName} ${u.username}`).includes(q)
    const matchRole = adminUsersRoleFilter === 'all' || u.role === adminUsersRoleFilter
    const matchStatus =
      adminUsersStatusFilter === 'all' ||
      (adminUsersStatusFilter === 'active' && u.active !== false) ||
      (adminUsersStatusFilter === 'inactive' && u.active === false)
    return matchQ && matchRole && matchStatus
  })

  const adminActiveUsersCount = adminUsers.filter((u) => u.active !== false).length
  const adminActiveClassesCount = adminClasses.filter((c) => c.status === 'active').length
  const adminSentAnnouncementsCount = adminAnnouncements.filter((a) => a.status === 'sent').length
  const todayScheduleItems = (portalSchedule.find((row) => row.day === getTodayFaDayName())?.items || []).filter(
    (item) => item !== 'کلاسی ندارید',
  )
  const todayClassesCount = todayScheduleItems.length
  const studentOpenHomeworkCount = viewHomework.filter((hw) => hw.status !== 'submitted').length
  const studentAttendancePct = viewAttendance.length
    ? Math.round(
        (viewAttendance.filter((a) => a.status === 'present' || a.status === 'late').length /
          viewAttendance.length) *
          100,
      )
    : null
  const cardMeta = isAdmin
    ? {
        'مدیریت دانش‌آموزان': `${toFaDigits(adminActiveStudentsCount)} دانش‌آموز فعال`,
        'مدیریت کلاس‌ها': `${toFaDigits(adminActiveClassesCount)} کلاس فعال`,
        'گزارش‌گیری عملکرد': `${toFaDigits(adminReadyReportsCount)} گزارش آماده`,
        'ارسال اعلان': `${toFaDigits(adminSentAnnouncementsCount)} اعلان ارسال‌شده`,
        'مدیریت کاربران': `${toFaDigits(adminUsers.length)} کاربر`,
      }
    : isTeacher
      ? {
          'برنامه هفتگی': `${toFaDigits(todayClassesCount)} کلاس امروز`,
          'ثبت حضور و غیاب': teacherAttendanceMeta.className || 'کلاس',
          'ثبت نمرات': `${toFaDigits(teacherPendingGradesCount)} مورد در انتظار`,
          'تکالیف و محتوا': `${toFaDigits(teacherActiveHomeworkCount)} تکلیف فعال`,
          'ارتباط با اولیا و مدیر': `${toFaDigits(teacherUnreadMessagesCount)} پیام جدید`,
        }
      : {
          'برنامه هفتگی': `${toFaDigits(todayClassesCount)} کلاس امروز`,
          'تکالیف و پروژه‌ها': `${toFaDigits(studentOpenHomeworkCount)} تکلیف باز`,
          'کارنامه و نمرات': viewGrades.length ? `میانگین: ${toFaDigits(studentAverage)}` : 'بدون نمره',
          'حضور و غیاب': studentAttendancePct === null ? 'بدون رکورد' : `حضور: ${toFaDigits(studentAttendancePct)}٪`,
          'اعلان‌ها و پیام‌ها': `${toFaDigits(unreadMessagesCount)} پیام جدید`,
        }
  const cards = (isAdmin ? adminCards : isTeacher ? teacherCards : isParent ? parentCards : studentCards)
    .filter((card) => isMockMode || !['تقویم آموزشی', 'کنترل نمرات', 'گزارش عملکرد کلاس'].includes(card.title))
    .map((card) => ({
      ...card,
      meta:
        card.title === 'گفتگوی مستقیم'
          ? chatNavUnreadCount > 0
            ? `${toFaDigits(chatNavUnreadCount)} پیام خوانده‌نشده`
            : 'چت آنلاین'
          : cardMeta[card.title] || card.meta,
    }))
  const stats = isAdmin
    ? [
        ['دانش‌آموزان فعال', toFaDigits(adminActiveStudentsCount)],
        ['کلاس‌های فعال', toFaDigits(adminActiveClassesCount)],
        ['اعلان‌های ارسال‌شده', toFaDigits(adminSentAnnouncementsCount)],
        ['کاربران فعال', toFaDigits(adminActiveUsersCount)],
      ]
    : isTeacher
      ? [
          ['کلاس‌های امروز', toFaDigits(todayClassesCount)],
          ['دانش‌آموزان تحت آموزش', toFaDigits(teacherStudents.length)],
          ['تکالیف فعال', toFaDigits(teacherActiveHomeworkCount)],
          ['پیام‌های جدید', toFaDigits(teacherUnreadMessagesCount)],
        ]
      : [
          ['میانگین نمرات', viewGrades.length ? toFaDigits(studentAverage) : '—'],
          ['تکالیف باز', toFaDigits(studentOpenHomeworkCount)],
          ['جلسات امروز', toFaDigits(todayClassesCount)],
          ['پیام‌های جدید', toFaDigits(unreadMessagesCount)],
        ]
  const heroSummary = isAdmin
    ? [
        { label: 'دانش‌آموزان فعال', value: `${toFaDigits(adminActiveStudentsCount)} نفر` },
        { label: 'کلاس‌های فعال', value: `${toFaDigits(adminActiveClassesCount)} کلاس` },
        { label: 'اعلان‌های ارسال‌شده', value: `${toFaDigits(adminSentAnnouncementsCount)} اعلان` },
      ]
    : isTeacher
      ? [
          { label: 'کلاس‌های امروز', value: `${toFaDigits(todayClassesCount)} جلسه` },
          { label: 'تکالیف فعال', value: `${toFaDigits(teacherActiveHomeworkCount)} مورد` },
          { label: 'پیام‌های جدید', value: `${toFaDigits(teacherUnreadMessagesCount)} پیام` },
        ]
      : [
          { label: 'کلاس‌های امروز', value: `${toFaDigits(todayClassesCount)} جلسه` },
          { label: 'تکالیف باز', value: `${toFaDigits(studentOpenHomeworkCount)} مورد` },
          { label: 'اعلان جدید', value: `${toFaDigits(unreadMessagesCount)} پیام` },
        ]

  const notify = (message) => {
    setToast(message)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 3200)
  }

  const scrollToId = (id) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const getModalFields = (item) => {
    if (Array.isArray(item?.fields) && item.fields.length) return item.fields
    if (item?.field) return [{ name: '__single', label: item.field, placeholder: item.field, type: 'text', required: true }]
    return []
  }

  const normalizeFieldValue = (f, raw) => {
    if (typeof raw !== 'string') return raw ?? ''
    return f?.type === 'password' || f?.name === 'password' ? raw : raw.trim()
  }

  const validateModalField = (f, value, allValues) => {
    const v = typeof value === 'string' ? value : value == null ? '' : String(value)
    const isPassword = f?.type === 'password' || f?.name === 'password'
    const isEmpty = isPassword ? v.length === 0 : v.trim() === ''
    if (f.required !== false && isEmpty) return `لطفاً «${f.label}» را وارد کنید.`
    if (typeof f.validate === 'function') {
      const err = f.validate(v, allValues)
      if (err) return err
    }
    return ''
  }

  const openModal = (item) => {
    const fields = getModalFields(item)
    const initial = {}
    fields.forEach((f) => { initial[f.name] = f.initialValue ?? '' })

    let restored = false
    if (item.draftKey) {
      const draft = readDraft(item.draftKey)
      if (draft) {
        fields.forEach((f) => {
          if (f.type === 'password' || f.name === 'password') return
          const saved = draft[f.name]
          if (typeof saved !== 'string' || saved === '') return
          if (f.type === 'select' && Array.isArray(f.options) && !f.options.some((o) => String(o.value) === saved)) return
          initial[f.name] = saved
          restored = true
        })
      }
    }

    lastFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    modalSubmittingRef.current = false
    setModal(item)
    setModalFiles([])
    setInputValue('')
    setFormValues(initial)
    setModalError('')
    setModalTouched({})
    setModalFieldErrors({})
    setModalSubmitting(false)
    setModalDraftAvailable(restored)
    setModalDraftRestored(restored)
  }

  const closeModal = (force = false) => {
    if (modalSubmittingRef.current && !force) return
    modalSubmittingRef.current = false
    setModal(null)
    setModalFiles([])
    setInputValue('')
    setFormValues({})
    setModalError('')
    setModalTouched({})
    setModalFieldErrors({})
    setModalSubmitting(false)
    setModalDraftAvailable(false)
    setModalDraftRestored(false)
    window.setTimeout(() => {
      lastFocusRef.current?.focus?.()
    }, 0)
  }

  const updateModalField = (f, value) => {
    if (!modal) return
    const fields = getModalFields(modal)
    const nextValues = { ...formValues, [f.name]: value }
    setFormValues(nextValues)
    if (modalError) setModalError('')

    if (modalTouched[f.name] || value !== '') {
      const rawValues = {}
      for (const mf of fields) {
        rawValues[mf.name] = normalizeFieldValue(mf, mf.name === f.name ? value : nextValues[mf.name])
      }
      const err = validateModalField(f, rawValues[f.name], rawValues)
      setModalFieldErrors((prev) => ({ ...prev, [f.name]: err }))
    }

    if (modal.draftKey) {
      const draft = {}
      let hasContent = false
      let onlyDefaults = true
      for (const mf of fields) {
        if (mf.name === 'password' || mf.type === 'password') continue
        const val = String(nextValues[mf.name] ?? '')
        draft[mf.name] = val
        if (val.trim() !== '') hasContent = true
        if (val !== String(mf.initialValue ?? '')) onlyDefaults = false
      }
      const shouldSave = hasContent && !onlyDefaults
      writeDraft(modal.draftKey, shouldSave ? draft : null)
      setModalDraftAvailable(shouldSave)
      setModalDraftRestored(false)
    }
  }

  const touchModalField = (f) => {
    if (!modal) return
    const fields = getModalFields(modal)
    setModalTouched((prev) => ({ ...prev, [f.name]: true }))
    const rawValues = {}
    for (const mf of fields) {
      rawValues[mf.name] = normalizeFieldValue(
        mf,
        mf.name === f.name ? (formValues[f.name] ?? '') : formValues[mf.name],
      )
    }
    const err = validateModalField(f, rawValues[f.name], rawValues)
    setModalFieldErrors((prev) => ({ ...prev, [f.name]: err }))
  }

  const clearModalDraft = () => {
    if (!modal?.draftKey) return
    const fields = getModalFields(modal)
    const reset = {}
    fields.forEach((f) => { reset[f.name] = f.initialValue ?? '' })
    clearDraft(modal.draftKey)
    setFormValues(reset)
    setModalTouched({})
    setModalFieldErrors({})
    setModalError('')
    setModalDraftAvailable(false)
    setModalDraftRestored(false)
  }

  const handleModalFilePick = (e) => {
    const picked = Array.from(e.target.files || [])
    e.target.value = ''
    if (!picked.length) return
    const errors = []
    const next = [...modalFiles]
    for (const file of picked) {
      if (next.length >= HOMEWORK_MAX_FILES) {
        errors.push(`حداکثر ${toFaDigits(HOMEWORK_MAX_FILES)} فایل برای هر تکلیف مجاز است.`)
        break
      }
      const mimeOk =
        HOMEWORK_UPLOAD_TYPES.includes(file.type) || /\.(pdf|jpe?g|png|webp)$/i.test(file.name || '')
      if (!mimeOk) {
        errors.push(`فایل «${file.name}» مجاز نیست؛ فقط PDF، JPG، PNG و WebP.`)
        continue
      }
      if (file.size > HOMEWORK_MAX_FILE_SIZE) {
        errors.push(
          `حجم فایل «${file.name}» بیشتر از ${toFaDigits(Math.round(HOMEWORK_MAX_FILE_SIZE / (1024 * 1024)))} مگابایت است.`,
        )
        continue
      }
      const duplicate = next.some(
        (f) => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified,
      )
      if (duplicate) continue
      next.push(file)
    }
    setModalFiles(next)
    setModalError(errors[0] || '')
  }

  const confirmModal = async () => {
    if (!modal || modalSubmittingRef.current) return
    const fields = getModalFields(modal)
    let valuesForConfirm = null

    if (fields.length) {
      const currentValues = {}
      for (const f of fields) {
        const raw = fields.length === 1 && f.name === '__single' ? inputValue : formValues[f.name]
        currentValues[f.name] = normalizeFieldValue(f, raw)
      }

      const errors = {}
      for (const f of fields) {
        const err = validateModalField(f, currentValues[f.name], currentValues)
        if (err) errors[f.name] = err
      }

      setModalTouched(Object.fromEntries(fields.map((f) => [f.name, true])))
      setModalFieldErrors(errors)

      const firstInvalid = fields.find((f) => errors[f.name])
      if (firstInvalid) {
        const el = modalRef.current?.querySelector(`[name="${firstInvalid.name}"]`)
        if (el instanceof HTMLElement) el.focus()
        return
      }

      if (fields.length === 1 && fields[0].name === '__single') {
        valuesForConfirm = currentValues.__single
      } else {
        valuesForConfirm = currentValues
      }
    }

    setModalError('')
    modalSubmittingRef.current = true
    setModalSubmitting(true)
    try {
      if (typeof modal.onConfirm === 'function') {
        const result = await modal.onConfirm(valuesForConfirm, { files: modalFiles })
        if (result?.ok === false) {
          setModalError(result.message || 'عملیات انجام نشد.')
          return
        }
      }
      if (modal.draftKey) clearDraft(modal.draftKey)
      notify(modal.done || 'عملیات با موفقیت انجام شد.')
      closeModal(true)
    } catch {
      setModalError('خطا در انجام عملیات. لطفاً دوباره تلاش کنید.')
    } finally {
      modalSubmittingRef.current = false
      setModalSubmitting(false)
    }
  }

  useEffect(() => {
    if (!modal) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusFirst = () => {
      const root = modalRef.current
      if (!root) return
      const focusable = root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')
      const first = Array.from(focusable).find((el) => !el.disabled && el.getAttribute('aria-hidden') !== 'true')
      first?.focus?.()
    }
    const timer = window.setTimeout(focusFirst, 0)

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        closeModal()
        return
      }
      if (e.key === 'Tab') {
        const root = modalRef.current
        if (!root) return
        const focusable = Array.from(root.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
          .filter((el) => !el.disabled && el.getAttribute('aria-hidden') !== 'true')
        if (!focusable.length) {
          e.preventDefault()
          return
        }
        const first = focusable[0]
        const last = focusable[focusable.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [modal])

  useEffect(() => {
    if (isMockMode) return
    let cancelled = false
    setPortalLoading(true)
    setPortalApiError('')
    setPortalApiReason('')
    getPortalBootstrap()
      .then((res) => {
        if (cancelled) return
        if (!res.ok) {
          setPortalApiError(res.message || 'بارگذاری اطلاعات پنل ناموفق بود.')
          setPortalApiReason(res.reason || '')
          setPortalLoading(false)
          return
        }
        const d = res.data || {}
        if (d.profile) setPortalProfile((prev) => ({ ...prev, ...d.profile }))
        if (d.settings) {
          setPortalSettings({
            notifications: d.settings.notifications !== false,
            summary: d.settings.summary !== false,
          })
        }
        if (Array.isArray(d.schedule)) setPortalSchedule(d.schedule)
        if (Array.isArray(d.chat)) setChatContacts(d.chat)
        if (Array.isArray(d.groupChat)) setGroupChats(d.groupChat)
        if (res.role === 'student') {
          if (Array.isArray(d.homework)) setStudentHomework(d.homework)
          if (Array.isArray(d.grades)) setStudentGrades(d.grades)
          if (Array.isArray(d.messages)) setStudentMessages(d.messages)
          if (Array.isArray(d.attendance)) setStudentAttendance(d.attendance)
        } else if (res.role === 'teacher') {
          if (Array.isArray(d.students)) setTeacherStudents(d.students)
          if (Array.isArray(d.attendance?.classes)) setAttendanceClasses(d.attendance.classes)
          if (Array.isArray(d.attendance?.students)) setTeacherAttendance(d.attendance.students)
          if (d.attendance?.className || d.attendance?.date) {
            setTeacherAttendanceMeta((prev) => ({
              className: d.attendance.className || prev.className,
              date: d.attendance.date || prev.date,
            }))
            if (d.attendance.date) setAttendanceDateDraft(d.attendance.date)
          }
          if (Array.isArray(d.grades)) setTeacherGrades(d.grades)
          if (Array.isArray(d.homework)) setTeacherHomework(d.homework)
          if (Array.isArray(d.messages)) setTeacherMessages(d.messages)
        } else if (res.role === 'admin') {
          if (Array.isArray(d.students)) setAdminStudents(d.students)
          if (Array.isArray(d.classes)) setAdminClasses(d.classes)
          if (Array.isArray(d.announcements)) setAdminAnnouncements(d.announcements)
          if (Array.isArray(d.reports)) setAdminReports(d.reports)
          if (Array.isArray(d.users)) setAdminUsers(d.users)
        } else if (res.role === 'parent') {
          if (Array.isArray(d.children)) {
            setParentChildren(d.children)
            setParentChildUsername((prev) => {
              if (prev && d.children.some((child) => child.username === prev)) return prev
              return d.children[0]?.username || ''
            })
          }
          if (Array.isArray(d.messages)) setStudentMessages(d.messages)
        }
        setPortalLoading(false)
      })
      .catch((err) => {
        if (cancelled) return
        setPortalApiError(
          `بارگذاری اطلاعات پنل ناموفق بود.${import.meta.env.DEV && err?.message ? ` (${err.message})` : ''}`,
        )
        setPortalApiReason('client_error')
        setPortalLoading(false)
      })
    return () => { cancelled = true }
  }, [role, portalReloadKey])

  useEffect(() => {
    setActiveSection('dashboard')
  }, [role])

  useEffect(() => {
    if (!didMountSectionRef.current) {
      didMountSectionRef.current = activeSection
      return
    }
    if (didMountSectionRef.current === activeSection) return
    didMountSectionRef.current = activeSection
    const nav = sectionNavRef.current
    if (nav && typeof nav.scrollIntoView === 'function') {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      nav.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' })
    }
    const heading = portalMainRef.current?.querySelector('.portal-section .section-head h2')
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1
      heading.focus({ preventScroll: true })
    }
  }, [activeSection])

  useEffect(() => {
    const link = activeLinkRef.current
    const nav = sectionNavRef.current
    if (!link || !nav || nav.scrollWidth <= nav.clientWidth + 4) return
    const navRect = nav.getBoundingClientRect()
    const linkRect = link.getBoundingClientRect()
    const delta = linkRect.left + linkRect.width / 2 - (navRect.left + navRect.width / 2)
    if (Math.abs(delta) < 8) return
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    nav.scrollTo({ left: nav.scrollLeft + delta, behavior: reduced ? 'auto' : 'smooth' })
  }, [activeSection, role])

  useEffect(() => {
    const welcomeMessage =
      role === 'admin'
        ? 'خوش آمدید، مدیر عزیز! به پنل مدیریت مدرسه وارد شدید.'
        : role === 'teacher'
          ? 'خوش آمدید، دبیر گرامی! به پنل آموزشی خود وارد شدید.'
          : role === 'parent'
            ? 'خوش آمدید! به پنل والدین وارد شدید.'
            : 'خوش آمدید! به پنل دانش‌آموزی خود وارد شدی.'
    notify(welcomeMessage)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role])

  useEffect(() => {
    setChatContacts(chatContactsSeed[role] || [])
    setMockChatMessages(chatSeedMessages[role] || {})
    setChatActive('')
    setChatMessages([])
    setChatOtherReadSeq(0)
    setChatQuery('')
    setChatDraft('')
    setChatFile(null)
    setChatError('')
    setChatLoading(false)
    setChatSending(false)
    setChatTab('direct')
    setGroupChats(role === 'parent' ? [] : makeMockGroupOverview(role))
    setMockGroupMessages(groupChatSeedMessages)
    setGroupChatActive('')
    setGroupChatMessages([])
    setGroupChatQuery('')
    setGroupChatCategory('normal')
    setGroupChatDraft('')
    setGroupChatFile(null)
    setGroupChatError('')
    setGroupChatLoading(false)
    setGroupChatSending(false)
    setParentChildren(parentChildrenSeed)
    setParentChildUsername(parentChildrenSeed[0]?.username || '')
  }, [role])

  // Keep the unread badges/conversation previews fresh in API mode.
  useEffect(() => {
    if (isMockMode) return
    let cancelled = false
    const load = () => {
      if (document.visibilityState === 'hidden') return
      portalApi.chat
        .overview()
        .then((res) => {
          if (cancelled || !res.ok || !Array.isArray(res.contacts)) return
          setChatContacts(res.contacts)
        })
        .catch(() => {})
    }
    const timer = window.setInterval(load, 8000)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  useEffect(() => {
    if (isMockMode || activeSection !== 'chat' || !chatActive) return
    let cancelled = false
    chatMarkedSeqRef.current = 0
    setChatLoading(true)
    const load = async (initial) => {
      if (!initial && document.visibilityState === 'hidden') return
      const res = await portalApi.chat.messages(chatActive)
      if (cancelled) return
      if (!res.ok) {
        if (initial) {
          setChatError(res.message || 'بارگذاری گفتگو ناموفق بود.')
          setChatLoading(false)
        }
        return
      }
      const nextMessages = Array.isArray(res.messages) ? res.messages : []
      setChatMessages((prev) => {
        const prevLast = prev.length ? prev[prev.length - 1].id : ''
        const nextLast = nextMessages.length ? nextMessages[nextMessages.length - 1].id : ''
        if (prev.length === nextMessages.length && prevLast === nextLast) return prev
        return nextMessages
      })
      setChatOtherReadSeq(Number(res.otherLastReadSeq || 0))
      setChatError('')
      if (initial) setChatLoading(false)
      const last = nextMessages.length ? nextMessages[nextMessages.length - 1] : null
      if (last) {
        setChatContacts((items) =>
          items.map((contact) =>
            contact.username === chatActive
              ? {
                  ...contact,
                  unread: 0,
                  lastMessage: chatMessagePreview(last),
                  lastKind: last.attachment?.kind || '',
                  lastAt: last.createdAt,
                  lastSender: last.sender,
                }
              : contact,
          ),
        )
        if (last.sender === 'them') {
          const alreadyRead = Math.max(Number(res.myLastReadSeq || 0), chatMarkedSeqRef.current)
          if (last.seq > alreadyRead) {
            chatMarkedSeqRef.current = last.seq
            const readRes = await portalApi.chat.markRead(chatActive, last.seq)
            if (!cancelled && readRes.ok) {
              setChatContacts((items) =>
                items.map((contact) => (contact.username === chatActive ? { ...contact, unread: 0 } : contact)),
              )
            }
          }
        }
      }
    }
    void load(true)
    const timer = window.setInterval(() => {
      void load(false)
    }, 4000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activeSection, chatActive])

  useEffect(() => {
    if (!isMockMode || activeSection !== 'chat' || !chatActive) return
    setChatMessages(mockChatMessages[chatActive] || [])
    setChatOtherReadSeq(0)
    setChatLoading(false)
    setChatContacts((items) =>
      items.map((contact) => (contact.username === chatActive ? { ...contact, unread: 0 } : contact)),
    )
  }, [activeSection, chatActive, mockChatMessages])

  useEffect(() => {
    if (activeSection !== 'chat') return
    const el = chatThreadRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [activeSection, chatActive, chatMessages])

  const selectChatContact = (username) => {
    setChatActive(username)
    setChatMessages([])
    setChatOtherReadSeq(0)
    setChatError('')
    setChatDraft('')
    setChatFile(null)
    setChatLoading(!isMockMode)
  }

  const handleChatFilePick = (e) => {
    const picked = e.target.files && e.target.files[0] ? e.target.files[0] : null
    e.target.value = ''
    if (!picked) return
    const fileError = validateChatFile(picked)
    if (fileError) {
      setChatError(fileError)
      return
    }
    setChatFile(picked)
    setChatError('')
  }

  const submitChatMessage = async (e) => {
    if (e?.preventDefault) e.preventDefault()
    const body = chatDraft.trim()
    const file = chatFile
    if ((!body && !file) || !chatActive || chatSending) return
    if (body.length > 2000) {
      setChatError('متن پیام نباید بیشتر از ۲۰۰۰ نویسه باشد.')
      return
    }
    if (file) {
      const fileError = validateChatFile(file)
      if (fileError) {
        setChatError(fileError)
        return
      }
    }
    if (isMockMode) {
      const existing = mockChatMessages[chatActive] || []
      const attachment = file
        ? {
            id: `cma-local-${Date.now()}`,
            name: file.name,
            mime: file.type || (isVideoChatFile(file) ? 'video/mp4' : 'image/jpeg'),
            kind: isVideoChatFile(file) ? 'video' : 'image',
            size: file.size,
            url: typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : '',
          }
        : null
      const item = {
        id: `cm-local-${Date.now()}`,
        seq: (existing.length ? existing[existing.length - 1].seq : 0) + 1,
        sender: 'me',
        body,
        attachment,
        createdAt: new Date().toISOString(),
      }
      setMockChatMessages((prev) => ({ ...prev, [chatActive]: [...(prev[chatActive] || []), item] }))
      setChatDraft('')
      setChatFile(null)
      setChatContacts((items) =>
        items.map((contact) =>
          contact.username === chatActive
            ? {
                ...contact,
                lastMessage: chatMessagePreview(item),
                lastKind: attachment?.kind || '',
                lastAt: item.createdAt,
                lastSender: 'me',
                unread: 0,
              }
            : contact,
        ),
      )
      return
    }
    setChatSending(true)
    setChatError('')
    let payload
    if (file) {
      const form = new FormData()
      if (body) form.append('body', body)
      form.append('file', file, file.name)
      payload = form
    } else {
      payload = { body }
    }
    const res = await portalApi.chat.sendMessage(chatActive, payload)
    setChatSending(false)
    if (!res.ok) {
      setChatError(res.message || 'ارسال پیام ناموفق بود.')
      return
    }
    const item = res.item
    setChatMessages((prev) => [...prev, item])
    setChatDraft('')
    setChatFile(null)
    setChatContacts((items) =>
      items.map((contact) =>
        contact.username === chatActive
          ? {
              ...contact,
              lastMessage: chatMessagePreview(item),
              lastKind: item.attachment?.kind || '',
              lastAt: item.createdAt,
              lastSender: 'me',
              unread: 0,
            }
          : contact,
      ),
    )
  }

  // Keep class group-chat previews and unread badges fresh in API mode.
  useEffect(() => {
    if (isMockMode || isParent) return
    let cancelled = false
    const load = () => {
      if (document.visibilityState === 'hidden') return
      portalApi.groupChat
        .overview()
        .then((res) => {
          if (cancelled || !res.ok || !Array.isArray(res.groups)) return
          setGroupChats(res.groups)
        })
        .catch(() => {})
    }
    load()
    const timer = window.setInterval(load, 8000)
    const onVisibility = () => {
      if (document.visibilityState === 'visible') load()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      cancelled = true
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [isParent])

  useEffect(() => {
    if (isMockMode || isParent || activeSection !== 'chat' || chatTab !== 'group' || !groupChatActive) return
    let cancelled = false
    groupChatMarkedSeqRef.current = 0
    setGroupChatLoading(true)
    const load = async (initial) => {
      if (!initial && document.visibilityState === 'hidden') return
      const res = await portalApi.groupChat.messages(groupChatActive)
      if (cancelled) return
      if (!res.ok) {
        if (initial) {
          setGroupChatError(res.message || 'بارگذاری گفتگوی کلاسی ناموفق بود.')
          setGroupChatLoading(false)
        }
        return
      }
      const nextMessages = Array.isArray(res.messages) ? res.messages : []
      setGroupChatMessages((prev) => {
        const prevLast = prev.length ? prev[prev.length - 1].id : ''
        const nextLast = nextMessages.length ? nextMessages[nextMessages.length - 1].id : ''
        if (prev.length === nextMessages.length && prevLast === nextLast) return prev
        return nextMessages
      })
      setGroupChatError('')
      if (initial) setGroupChatLoading(false)
      const last = nextMessages.length ? nextMessages[nextMessages.length - 1] : null
      if (last) {
        setGroupChats((items) =>
          items.map((group) =>
            group.className === groupChatActive
              ? {
                  ...group,
                  unread: 0,
                  lastMessage: chatMessagePreview(last),
                  lastKind: last.attachment?.kind || '',
                  lastCategory: last.category || '',
                  lastAt: last.createdAt,
                  lastSender: last.sender === 'me' ? 'me' : 'them',
                  lastSenderName: last.senderName || group.lastSenderName || '',
                }
              : group,
          ),
        )
        if (last.sender === 'them') {
          const alreadyRead = Math.max(Number(res.myLastReadSeq || 0), groupChatMarkedSeqRef.current)
          if (last.seq > alreadyRead) {
            groupChatMarkedSeqRef.current = last.seq
            const readRes = await portalApi.groupChat.markRead(groupChatActive, last.seq)
            if (!cancelled && readRes.ok) {
              setGroupChats((items) =>
                items.map((group) => (group.className === groupChatActive ? { ...group, unread: 0 } : group)),
              )
            }
          }
        }
      }
    }
    void load(true)
    const timer = window.setInterval(() => {
      void load(false)
    }, 4000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [activeSection, chatTab, groupChatActive, isParent])

  useEffect(() => {
    if (!isMockMode || activeSection !== 'chat' || chatTab !== 'group' || !groupChatActive) return
    setGroupChatMessages(mockGroupMessages[groupChatActive] || [])
    setGroupChatLoading(false)
    setGroupChats((items) =>
      items.map((group) => (group.className === groupChatActive ? { ...group, unread: 0 } : group)),
    )
  }, [activeSection, chatTab, groupChatActive, mockGroupMessages])

  useEffect(() => {
    if (activeSection !== 'chat' || chatTab !== 'group') return
    const el = groupChatThreadRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [activeSection, chatTab, groupChatActive, groupChatMessages])

  const selectGroupChat = (className) => {
    setGroupChatActive(className)
    setGroupChatMessages([])
    setGroupChatLoading(!isMockMode)
    setGroupChatDraft('')
    setGroupChatFile(null)
    setGroupChatCategory('normal')
    setGroupChatError('')
  }

  const handleGroupChatFilePick = (e) => {
    const picked = e.target.files && e.target.files[0] ? e.target.files[0] : null
    e.target.value = ''
    if (!picked) return
    const fileError = validateChatFile(picked)
    if (fileError) {
      setGroupChatError(fileError)
      return
    }
    setGroupChatFile(picked)
    setGroupChatError('')
  }

  const submitGroupMessage = async (e) => {
    if (e?.preventDefault) e.preventDefault()
    const body = groupChatDraft.trim()
    const file = groupChatFile
    if ((!body && !file) || !groupChatActive || groupChatSending) return
    if (body.length > 2000) {
      setGroupChatError('متن پیام نباید بیشتر از ۲۰۰۰ نویسه باشد.')
      return
    }
    if (file) {
      const fileError = validateChatFile(file)
      if (fileError) {
        setGroupChatError(fileError)
        return
      }
    }
    const canSetCategory = role === 'teacher' || role === 'admin'
    const category = canSetCategory ? groupChatCategory : 'normal'
    if (isMockMode) {
      const existing = mockGroupMessages[groupChatActive] || []
      const attachment = file
        ? {
            id: `gma-local-${Date.now()}`,
            name: file.name,
            mime: file.type || (isVideoChatFile(file) ? 'video/mp4' : 'image/jpeg'),
            kind: isVideoChatFile(file) ? 'video' : 'image',
            size: file.size,
            url: typeof URL !== 'undefined' && URL.createObjectURL ? URL.createObjectURL(file) : '',
          }
        : null
      const item = {
        id: `gm-local-${Date.now()}`,
        seq: (existing.length ? existing[existing.length - 1].seq : 0) + 1,
        sender: 'me',
        senderName: portalProfile.name || portalProfile.username || '',
        senderRole: role,
        category,
        body,
        attachment,
        createdAt: new Date().toISOString(),
      }
      setMockGroupMessages((prev) => ({
        ...prev,
        [groupChatActive]: [...(prev[groupChatActive] || []), item],
      }))
      setGroupChats((items) =>
        items.map((group) =>
          group.className === groupChatActive
            ? {
                ...group,
                unread: 0,
                lastMessage: chatMessagePreview(item),
                lastKind: attachment?.kind || '',
                lastCategory: category,
                lastAt: item.createdAt,
                lastSender: 'me',
                lastSenderName: item.senderName,
              }
            : group,
        ),
      )
      setGroupChatDraft('')
      setGroupChatFile(null)
      setGroupChatCategory('normal')
      setGroupChatError('')
      return
    }
    setGroupChatSending(true)
    setGroupChatError('')
    let payload
    if (file) {
      const form = new FormData()
      if (body) form.append('body', body)
      if (canSetCategory) form.append('category', category)
      form.append('file', file, file.name)
      payload = form
    } else {
      payload = canSetCategory ? { body, category } : { body }
    }
    const res = await portalApi.groupChat.sendMessage(groupChatActive, payload)
    setGroupChatSending(false)
    if (!res.ok) {
      setGroupChatError(res.message || 'ارسال پیام ناموفق بود.')
      return
    }
    const item = res.item
    setGroupChatMessages((prev) => [...prev, item])
    setGroupChatDraft('')
    setGroupChatFile(null)
    setGroupChatCategory('normal')
    setGroupChats((items) =>
      items.map((group) =>
        group.className === groupChatActive
          ? {
              ...group,
              unread: 0,
              lastMessage: chatMessagePreview(item),
              lastKind: item.attachment?.kind || '',
              lastCategory: item.category || 'normal',
              lastAt: item.createdAt,
              lastSender: 'me',
              lastSenderName: item.senderName || portalProfile.name || '',
            }
          : group,
      ),
    )
  }

  return (
    <div className="portal">
      <a href="#portal-main" className="skip-link">پرش به محتوای پنل</a>
      <header className="portal-header site-header">
        <div className="container nav-wrap">
          <button type="button" className="brand portal-brand" onClick={onBack} title="بازگشت به صفحه اصلی">
            <span className="brand-mark" aria-hidden="true"><BrandMark size={40} /></span>
            <span className="brand-text">
              <strong>مدرسه‌یار</strong>
              <small>{headerSmall}</small>
            </span>
          </button>
          <div className="portal-header-actions">
            <span className="eyebrow portal-role-chip">{panelEyebrow}</span>
            <ThemeToggle />
            <button type="button" className="btn btn-secondary portal-logout-btn" onClick={onBack} title="خروج از حساب و بازگشت به صفحه اصلی سایت" aria-label="خروج از حساب و بازگشت به سایت">
              <Icon name="logout" size={17} />
              <span className="portal-logout-text">خروج از حساب</span>
            </button>
          </div>
        </div>
      </header>

      <main id="portal-main" ref={portalMainRef}>
        <HeroSlider key={role} role={role} onNotify={notify} onNavigate={scrollToId} summary={heroSummary} />

        <nav className="portal-section-nav" aria-label="بخش‌های پنل" ref={sectionNavRef}>
          <div className="container">
            <div className="portal-section-nav-inner card">
              {portalSections.map((s) => (
                <button
                  key={s.id}
                  ref={activeSection === s.id ? activeLinkRef : undefined}
                  type="button"
                  className={`portal-section-link ${activeSection === s.id ? 'active' : ''}`}
                  onClick={() => setActiveSection(s.id)}
                  aria-current={activeSection === s.id ? 'page' : undefined}
                  aria-label={
                    s.id === 'chat' && chatNavUnreadCount > 0
                      ? `${s.label} (${toFaDigits(chatNavUnreadCount)} پیام خوانده‌نشده)`
                      : undefined
                  }
                >
                  {s.label}
                  {s.id === 'chat' && chatNavUnreadCount > 0 && (
                    <span className="portal-nav-badge" aria-hidden="true">{toFaDigits(chatNavUnreadCount)}</span>
                  )}
                </button>
              ))}
            </div>
          </div>
        </nav>

        {isParent && (
          <div className="container portal-parent-bar">
            <div className="card portal-parent-child">
              <span className="portal-role-badge parent">ولی</span>
              <div className="portal-parent-child-info">
                <small>دانش‌آموز تحت تکفل</small>
                {parentChildren.length > 1 ? (
                  <select
                    className="portal-select"
                    aria-label="انتخاب فرزند"
                    value={activeChild?.username || ''}
                    onChange={(e) => setParentChildUsername(e.target.value)}
                  >
                    {parentChildren.map((child) => (
                      <option key={child.username} value={child.username}>
                        {child.name} — {child.className}
                      </option>
                    ))}
                  </select>
                ) : parentChildren.length === 1 ? (
                  <strong>{parentChildren[0].name} — {parentChildren[0].className}</strong>
                ) : (
                  <strong>هنوز دانش‌آموزی به حساب شما متصل نشده است</strong>
                )}
              </div>
              {parentChildren.length === 0 && (
                <p className="portal-parent-child-note">برای اتصال فرزند به حساب ولی، با مدیر مدرسه تماس بگیرید.</p>
              )}
            </div>
          </div>
        )}

        {!isMockMode && (portalLoading || portalApiError) && (
          <div className="container" style={{ marginTop: '1rem' }}>
            {portalLoading ? (
              <div className="card portal-skeleton" role="status" aria-live="polite">
                <span className="portal-skeleton-label">در حال بارگذاری اطلاعات پنل از سرور...</span>
                <div className="portal-skeleton-line w-40" aria-hidden="true" />
                <div className="portal-skeleton-grid" aria-hidden="true">
                  <div className="portal-skeleton-card" />
                  <div className="portal-skeleton-card" />
                  <div className="portal-skeleton-card" />
                </div>
                <div className="portal-skeleton-line" aria-hidden="true" />
                <div className="portal-skeleton-line w-70" aria-hidden="true" />
              </div>
            ) : (
              <div className="card portal-empty-state" role="status" style={{ padding: '1rem 1.25rem' }}>
                <strong style={{ display: 'block', marginBottom: '.5rem' }}>بارگذاری اطلاعات پنل ناموفق بود</strong>
                <p style={{ margin: '0 0 .5rem' }}>{portalApiError}</p>
                {portalApiReason && (
                  <p style={{ margin: '0 0 .75rem', fontSize: '.8rem', color: 'var(--muted)' }}>
                    کد خطا: {portalApiReason}
                  </p>
                )}
                <div className="portal-inline-actions">
                  {portalApiReason === 'unauthorized' ? (
                    <button type="button" className="btn btn-primary" onClick={onBack}>
                      بازگشت و ورود مجدد
                    </button>
                  ) : (
                    <button type="button" className="btn btn-primary" onClick={() => setPortalReloadKey((k) => k + 1)}>
                      تلاش دوباره
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {activeSection === 'dashboard' && (
          <>
            <section id="services" className="section portal-section">
              <div className="container">
                <div className="section-head">
                  <span className="eyebrow"><Icon name="sparkles" size={15} />امکانات پنل</span>
                  <h2>{sectionTitle}</h2>
                  <p>{sectionDesc}</p>
                </div>
                <div className="grid portal-cards-grid">
                  {cards.map((card) => (
                    <article key={card.title} className="card portal-info-card">
                      <div className="portal-info-top">
                        <span className="portal-info-icon" aria-hidden="true"><Icon name={cardIcons[card.title] || 'sparkles'} size={20} /></span>
                        <h3>{card.title}</h3>
                        <span className="portal-info-meta">{card.meta}</span>
                      </div>
                      <p>{card.desc}</p>
                      <button
                        type="button"
                        className="portal-card-btn"
                        onClick={() => {
                          if (card.title === 'برنامه هفتگی') {
                            openModal({ ...scheduleModal, schedule: portalSchedule })
                            return
                          }
                          if (card.title === 'گفتگوی مستقیم') {
                            setActiveSection('chat')
                            notify('بخش گفتگو باز شد.')
                            return
                          }
                          if (role === 'student' || role === 'parent') {
                            const studentSections = {
                              'تکالیف و پروژه‌ها': 'homework',
                              'کارنامه و نمرات': 'grades',
                              'حضور و غیاب': 'attendance',
                              'اعلان‌ها و پیام‌ها': 'messages',
                            }
                            const targetSection = studentSections[card.title]
                            if (targetSection) {
                              setActiveSection(targetSection)
                              notify(`بخش «${card.title}» باز شد.`)
                              return
                            }
                          }
                          if (role === 'teacher') {
                            const sectionByTitle = {
                              'ثبت حضور و غیاب': 'attendance',
                              'ثبت نمرات': 'grading',
                              'تکالیف و محتوا': 'teacher-homework',
                              'ارتباط با اولیا و مدیر': 'teacher-messages',
                            }
                            const targetSection = sectionByTitle[card.title]
                            if (targetSection) {
                              setActiveSection(targetSection)
                              notify(`بخش «${card.title}» باز شد.`)
                              return
                            }
                          }
                          if (role === 'admin') {
                            const sectionByTitle = {
                              'مدیریت دانش‌آموزان': 'admin-students',
                              'مدیریت کلاس‌ها': 'admin-classes',
                              'گزارش‌گیری عملکرد': 'admin-reports',
                              'ارسال اعلان': 'admin-announcements',
                              'مدیریت کاربران': 'admin-users',
                            }
                            const targetSection = sectionByTitle[card.title]
                            if (targetSection) {
                              setActiveSection(targetSection)
                              notify(`بخش «${card.title}» باز شد.`)
                              return
                            }
                          }
                          openModal({ title: card.title, desc: card.desc, action: 'بستن', done: `بخش «${card.title}» باز شد.` })
                        }}
                        title={`نمایش جزئیات «${card.title}»`}
                        aria-label={`مشاهده جزئیات ${card.title}`}
                      >
                        مشاهده جزئیات
                      </button>
                    </article>
                  ))}
                </div>
              </div>
            </section>

            <section id="panel" ref={panelRef} className="section alt portal-section">
              <div className="container portal-panel-grid">
                <div className="card portal-panel-main">
                  <div className="section-head" style={{ marginBottom: '1rem' }}>
                    <span className="eyebrow">{panelEyebrow}</span>
                    <h2 style={{ fontSize: '1.5rem' }}>{panelTitle}</h2>
                    <p>{panelDesc}</p>
                  </div>
                  {portalSettings.summary !== false && (
                    <div className="portal-stats-grid">
                      {stats.map(([label, value]) => (
                        <div key={label} className="portal-stat-card">
                          <span>{label}</span>
                          <strong>{value}</strong>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <aside className="card portal-panel-side">
                  <h3>دسترسی سریع</h3>
                  <ul className="portal-quick-list">
                    {actions.map((item) => (
                      <li key={item.title}>
                        <button
                          type="button"
                          className="portal-quick-item"
                          onClick={() => {
                            if (item.targetSection) {
                              setActiveSection(item.targetSection)
                              notify(item.done || `بخش «${item.title}» باز شد.`)
                              return
                            }
                            openModal(item.schedule ? { ...item, schedule: portalSchedule } : item)
                          }}
                          title={`اجرای/نمایش «${item.title}»`}
                          aria-label={item.title}
                        >
                          <span>{item.title}</span>
                          <span className="portal-quick-arrow" aria-hidden="true"><Icon name="chevronLeft" size={17} /></span>
                        </button>
                      </li>
                    ))}
                  </ul>
                  <button className="btn btn-primary" type="button" style={{ width: '100%' }} onClick={() => { scrollToId('portal-contact'); notify('بخش پشتیبانی آماده پاسخ‌گویی است.') }} title="اسکرول به بخش پشتیبانی و نمایش اطلاعات تماس" aria-label="درخواست پشتیبانی - انتقال به بخش پشتیبانی">
                    درخواست پشتیبانی
                  </button>
                </aside>
              </div>
            </section>
          </>
        )}

        {activeSection === 'schedule' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">{role === 'admin' ? 'برنامه‌ریزی آموزشی' : 'برنامه هفتگی'}</span>
                <h2>{role === 'admin' ? 'نمای کلی برنامه آموزشی' : 'برنامه کلاس‌های هفته'}</h2>
                <p>
                  {role === 'admin'
                    ? 'نمای کلی برنامه کلاس‌ها و زنگ‌های مدرسه.'
                    : role === 'teacher'
                      ? 'برنامه تدریس و کلاس‌های هفته.'
                      : role === 'parent'
                        ? 'برنامه هفتگی کلاس‌های فرزند شما به‌صورت روزانه.'
                        : 'برنامه هفتگی کلاس‌های شما به‌صورت روزانه.'}
                </p>
              </div>
              <div className="card portal-schedule-page">
                <div className="portal-schedule-list portal-schedule-list-page" role="table" aria-label="برنامه هفتگی">
                  {portalSchedule.map((row) => (
                    <div key={row.day} className="portal-schedule-col" role="column">
                      <strong className="portal-schedule-day">{row.day}</strong>
                      <div className="portal-schedule-items">
                        {row.items.map((item, i) => (
                          <div
                            key={i}
                            className={`portal-schedule-item ${item === 'کلاسی ندارید' ? 'is-off' : ''}`}
                          >
                            {item}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {activeSection === 'homework' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">تکالیف و پروژه‌ها</span>
                <h2>{isParent ? 'تکالیف فرزند' : 'تکالیف من'}</h2>
                <p>
                  {isParent
                    ? 'وضعیت تکالیف، موعد تحویل و ارسال‌های ثبت‌شده فرزند را از این بخش دنبال کنید.'
                    : 'وضعیت تکالیف، موعد تحویل و امکان ثبت ارسال را از این بخش دنبال کنید.'}
                </p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل تکالیف</span><strong>{viewHomework.length}</strong></div>
                <div className="portal-mini-stat card"><span>در انتظار/گذشته</span><strong>{pendingHomeworkCount}</strong></div>
                <div className="portal-mini-stat card"><span>ارسال شده</span><strong>{viewHomework.length - pendingHomeworkCount}</strong></div>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در تکالیف" placeholder="جستجو در تکالیف (عنوان، درس، استاد)..." value={studentHomeworkQuery} onChange={(e) => setStudentHomeworkQuery(e.target.value)} />
                <select className="portal-select" aria-label="فیلتر وضعیت تکالیف" value={studentHomeworkFilter} onChange={(e) => setStudentHomeworkFilter(e.target.value)}>
                  <option value="all">همه وضعیت‌ها</option>
                  <option value="pending">در انتظار ارسال</option>
                  <option value="submitted">ارسال شده</option>
                  <option value="late">گذشته از موعد</option>
                </select>
              </div>
              {viewHomework.length ? (
                filteredStudentHomework.length ? (
                  <div className="portal-list">
                    {filteredStudentHomework.map((hw) => (
                      <article key={hw.id} className="card portal-list-item">
                        <div className="portal-list-main">
                          <div className="portal-list-head">
                            <h3>{hw.title}</h3>
                            <span className={`portal-status ${hw.status}`}>{homeworkStatusLabel[hw.status]}</span>
                          </div>
                          <p className="portal-item-meta">{hw.subject} • استاد: {hw.teacher} • موعد: {hw.due}</p>
                          <p className="portal-item-note">{hw.note}</p>
                          {Array.isArray(hw.attachments) && hw.attachments.length > 0 && (
                            <div className="portal-file-list">
                              {hw.attachments.map((file) => (
                                <a
                                  key={file.id}
                                  className="portal-file-chip"
                                  href={file.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  title={`مشاهده فایل ${file.name}`}
                                >
                                  <Icon name={fileIconName(file.mime)} size={16} />
                                  <span>{file.name}</span>
                                  <small>{formatBytesFa(file.size)}</small>
                                </a>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="portal-list-actions">
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() =>
                              openModal({
                                title: hw.title,
                                desc: `${hw.subject} • استاد: ${hw.teacher}\nموعد تحویل: ${hw.due}\nوضعیت: ${homeworkStatusLabel[hw.status]}\n\n${hw.note}`,
                                homeworkId: hw.id,
                                action: 'بستن',
                                done: 'جزئیات تکلیف نمایش داده شد.',
                              })
                            }
                          >
                            جزئیات
                          </button>
                          {!isParent && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => submitHomework(hw.id)}
                              title={hw.status === 'submitted' ? 'افزودن فایل یا ارسال مجدد تکلیف' : 'بارگذاری فایل و ثبت ارسال تکلیف'}
                            >
                              {hw.status === 'submitted' ? 'افزودن فایل / ارسال مجدد' : 'ثبت ارسال'}
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این فیلتر پیدا نشد</strong>
                    <p>عبارت جستجو یا فیلتر وضعیت را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => { setStudentHomeworkQuery(''); setStudentHomeworkFilter('all') }}>
                        پاک کردن فیلترها
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>تکلیفی ثبت نشده است</strong>
                  <p>در حال حاضر تکلیف فعالی برای نمایش وجود ندارد.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'grades' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">کارنامه و نمرات</span>
                <h2>{isParent ? 'نمرات و ارزیابی‌های فرزند' : 'نمرات و ارزیابی‌ها'}</h2>
                <p>{isParent ? 'خلاصه نمرات ثبت‌شده و وضعیت عملکرد تحصیلی فرزند.' : 'خلاصه نمرات ثبت‌شده و وضعیت عملکرد تحصیلی.'}</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>میانگین نمرات</span><strong>{viewGrades.length ? studentAverage : '—'}</strong></div>
                <div className="portal-mini-stat card"><span>تعداد ارزیابی‌ها</span><strong>{viewGrades.length}</strong></div>
                <div className="portal-mini-stat card"><span>وضعیت کلی</span><strong>رو به پیشرفت</strong></div>
              </div>
              {viewGrades.length ? (
                <div className="card portal-table-card">
                  <div className="portal-table-wrap">
                    <table className="portal-table">
                      <thead>
                        <tr>
                          <th>درس</th>
                          <th>عنوان ارزیابی</th>
                          <th>تاریخ</th>
                          <th>نمره</th>
                          <th>وضعیت</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewGrades.map((g) => (
                          <tr key={g.id}>
                            <td>{g.subject}</td>
                            <td>{g.assessment}</td>
                            <td>{g.date}</td>
                            <td><strong>{g.score}</strong> از {g.outOf}</td>
                            <td><span className={`portal-badge-status ${g.status === 'عالی' ? 'good' : g.status === 'خوب' ? 'ok' : 'warn'}`}>{g.status}</span></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>نمره‌ای ثبت نشده است</strong>
                  <p>هنوز نمره یا ارزیابی ثبت‌شده‌ای برای نمایش وجود ندارد.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'messages' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">اعلان‌ها و پیام‌ها</span>
                <h2>{isParent ? 'پیام‌ها و اطلاعیه‌های مدرسه' : 'پیام‌ها و اطلاعیه‌ها'}</h2>
                <p>{isParent ? 'اعلان‌های مدرسه و پیام‌های مربوط به اولیا.' : 'اعلان‌های مدرسه و پیام‌های آموزشی مربوط به شما.'}</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل پیام‌ها</span><strong>{studentMessages.length}</strong></div>
                <div className="portal-mini-stat card"><span>خوانده‌نشده</span><strong>{unreadMessagesCount}</strong></div>
                <div className="portal-mini-stat card"><span>خوانده‌شده</span><strong>{studentMessages.length - unreadMessagesCount}</strong></div>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در پیام‌ها" placeholder="جستجو در پیام‌ها..." value={studentMessagesQuery} onChange={(e) => setStudentMessagesQuery(e.target.value)} />
                <select className="portal-select" aria-label="فیلتر پیام‌ها" value={studentMessagesFilter} onChange={(e) => setStudentMessagesFilter(e.target.value)}>
                  <option value="all">همه پیام‌ها</option>
                  <option value="unread">خوانده‌نشده</option>
                  <option value="read">خوانده‌شده</option>
                </select>
              </div>
              {studentMessages.length ? (
                filteredStudentMessages.length ? (
                  <div className="portal-list">
                    {filteredStudentMessages.map((msg) => (
                      <article key={msg.id} className={`card portal-list-item ${!msg.read ? 'is-unread' : ''}`}>
                        <div className="portal-list-main">
                          <div className="portal-list-head">
                            <h3>{msg.title}</h3>
                            <span className={`portal-status ${msg.read ? 'submitted' : 'pending'}`}>{msg.read ? 'خوانده شده' : 'جدید'}</span>
                          </div>
                          <p className="portal-item-meta">{msg.from} • {msg.date}</p>
                          <p className="portal-item-note">{msg.body}</p>
                          {Array.isArray(msg.replies) && msg.replies.length > 0 && (
                            <div className="portal-message-replies">
                              {msg.replies.map((reply) => (
                                <p key={reply.id} className="portal-item-note">
                                  <strong>پاسخ {reply.author}:</strong> {reply.body} <span>({reply.date})</span>
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="portal-list-actions">
                          <button type="button" className="btn btn-secondary" onClick={() => openMessage(msg)}>مشاهده پیام</button>
                          {isParent && (
                            <button type="button" className="btn btn-secondary" onClick={() => replyParentMessage(msg)}>پاسخ</button>
                          )}
                          {!msg.read && (
                            <button type="button" className="btn btn-primary" onClick={() => { markMessageRead(msg.id); notify('پیام به‌عنوان خوانده‌شده علامت‌گذاری شد.'); }}>
                              علامت خوانده‌شده
                            </button>
                          )}
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این فیلتر پیدا نشد</strong>
                    <p>عبارت جستجو یا فیلتر را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => { setStudentMessagesQuery(''); setStudentMessagesFilter('all') }}>
                        پاک کردن فیلترها
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>پیام یا اعلانی وجود ندارد</strong>
                  <p>اعلان‌ها و پیام‌های جدید در این بخش نمایش داده می‌شوند.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'attendance' && !isTeacher && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">حضور و غیاب</span>
                <h2>{isParent ? 'حضور و غیاب فرزند' : 'حضور و غیاب من'}</h2>
                <p>
                  {isParent
                    ? 'رکوردهای حضور، تأخیر و غیبت ثبت‌شده برای فرزند شما.'
                    : 'رکوردهای حضور، تأخیر و غیبت ثبت‌شده برای شما.'}
                </p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>حاضر</span><strong>{viewAttendance.filter((a) => a.status === 'present').length}</strong></div>
                <div className="portal-mini-stat card"><span>تأخیر</span><strong>{viewAttendance.filter((a) => a.status === 'late').length}</strong></div>
                <div className="portal-mini-stat card"><span>غایب</span><strong>{viewAttendance.filter((a) => a.status === 'absent').length}</strong></div>
              </div>
              {viewAttendance.length ? (
                <div className="card portal-table-card">
                  <div className="portal-table-wrap">
                    <table className="portal-table">
                      <thead>
                        <tr>
                          <th>تاریخ</th>
                          <th>کلاس</th>
                          <th>وضعیت</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewAttendance.map((a) => (
                          <tr key={a.id}>
                            <td>{a.date}</td>
                            <td>{a.className}</td>
                            <td>
                              <span className={`portal-badge-status ${a.status === 'present' ? 'good' : a.status === 'late' ? 'warn' : 'danger'}`}>
                                {attendanceStatusLabel[a.status]}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>رکورد حضور و غیابی ثبت نشده است</strong>
                  <p>رکوردهای ثبت‌شده توسط دبیر در این بخش نمایش داده می‌شوند.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'attendance' && isTeacher && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">حضور و غیاب</span>
                <h2>ثبت سریع حضور و غیاب کلاسی</h2>
                <p>
                  کلاس و تاریخ را انتخاب کنید؛ لیست دانش‌آموزان به‌صورت خودکار با وضعیت «حاضر» ساخته می‌شود. کافی است وضعیت
                  دانش‌آموزان غایب یا دارای تأخیر را تغییر دهید؛ هر تغییر فوراً ذخیره می‌شود.
                </p>
              </div>
              <div className="card portal-att-toolbar">
                <label className="portal-att-field">
                  <span>کلاس</span>
                  <select
                    className="portal-select"
                    value={teacherAttendanceMeta.className}
                    onChange={(e) => { void loadTeacherAttendance(e.target.value, teacherAttendanceMeta.date) }}
                    disabled={attendanceBusy}
                    aria-label="انتخاب کلاس"
                  >
                    {attendanceClasses.map((name) => (
                      <option key={name} value={name}>{name}</option>
                    ))}
                  </select>
                </label>
                <form
                  className="portal-att-field"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const nextDate = attendanceDateDraft.trim()
                    if (!nextDate) {
                      notify('تاریخ جلسه را وارد کنید.')
                      return
                    }
                    void loadTeacherAttendance(teacherAttendanceMeta.className, nextDate)
                  }}
                >
                  <span>تاریخ جلسه</span>
                  <div className="portal-att-date-row">
                    <input
                      className="portal-input"
                      type="text"
                      value={attendanceDateDraft}
                      onChange={(e) => setAttendanceDateDraft(e.target.value)}
                      placeholder="مثلاً ۱۴۰۵/۰۹/۰۱"
                      aria-label="تاریخ جلسه"
                    />
                    <button type="submit" className="btn btn-secondary" disabled={attendanceBusy}>نمایش</button>
                  </div>
                </form>
                <button
                  type="button"
                  className="btn btn-primary portal-att-all-btn"
                  onClick={() => { void markAllTeacherPresent() }}
                  disabled={attendanceBusy || !teacherAttendance.length}
                  title="ثبت همه دانش‌آموزان کلاس به‌عنوان حاضر"
                >
                  <Icon name="checkCircle" size={17} />
                  همه حاضر
                </button>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>حاضر</span><strong>{attendanceSummary.present}</strong></div>
                <div className="portal-mini-stat card"><span>تأخیر</span><strong>{attendanceSummary.late}</strong></div>
                <div className="portal-mini-stat card"><span>غایب</span><strong>{attendanceSummary.absent}</strong></div>
              </div>
              <p className="portal-item-meta" style={{ marginBottom: '.75rem' }}>
                کلاس: {teacherAttendanceMeta.className} • تاریخ: {teacherAttendanceMeta.date} • دانش‌آموزان: {toFaDigits(teacherAttendance.length)} نفر
              </p>
              {teacherAttendance.length ? (
                <div className="portal-att-grid">
                  {teacherAttendance.map((student) => {
                    const history = student.history || { present: 0, late: 0, absent: 0, total: 0, recent: [] }
                    return (
                      <article key={student.id} className={`card portal-att-card is-${student.status}`}>
                        <div className="portal-att-card-head">
                          <div>
                            <strong>{student.name}</strong>
                            <small>{student.username ? `@${student.username}` : teacherAttendanceMeta.className}</small>
                          </div>
                          <span className={`portal-badge-status ${student.status === 'present' ? 'good' : student.status === 'late' ? 'warn' : 'danger'}`}>
                            {attendanceStatusLabel[student.status]}
                          </span>
                        </div>
                        <div className="portal-att-actions" role="group" aria-label={`وضعیت حضور ${student.name}`}>
                          {['present', 'late', 'absent'].map((status) => (
                            <button
                              key={status}
                              type="button"
                              className={`portal-att-btn ${status}${student.status === status ? ' active' : ''}`}
                              onClick={() => { void setTeacherStudentStatus(student, status) }}
                              disabled={attendanceBusy}
                              aria-pressed={student.status === status}
                            >
                              <Icon name={status === 'present' ? 'check' : status === 'late' ? 'clock' : 'close'} size={15} />
                              <span>{attendanceStatusLabel[status]}</span>
                            </button>
                          ))}
                        </div>
                        <div className="portal-att-history">
                          <span>
                            سابقه: {toFaDigits(history.present)} حاضر • {toFaDigits(history.late)} تأخیر • {toFaDigits(history.absent)} غایب
                          </span>
                          {Array.isArray(history.recent) && history.recent.length > 0 && (
                            <div className="portal-att-history-dots" aria-label="رکوردهای اخیر">
                              {history.recent.map((item, index) => (
                                <span
                                  key={`${item.date}-${index}`}
                                  className={`portal-att-dot ${item.status}`}
                                  title={`${item.date}: ${attendanceStatusLabel[item.status] || item.status}`}
                                >
                                  {attendanceStatusLabel[item.status] || item.status}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>دانش‌آموزی برای ثبت حضور و غیاب وجود ندارد</strong>
                  <p>پس از انتخاب کلاس یا بارگذاری لیست، وضعیت حضور و غیاب اینجا نمایش داده می‌شود.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'grading' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">ثبت نمره</span>
                <h2>ثبت و مدیریت نمرات</h2>
                <p>نمرات آزمون‌ها و ارزیابی‌های کلاسی را ثبت یا ویرایش کنید.</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل رکوردها</span><strong>{teacherGrades.length}</strong></div>
                <div className="portal-mini-stat card"><span>در انتظار ثبت نمره</span><strong>{teacherPendingGradesCount}</strong></div>
                <div className="portal-mini-stat card"><span>ثبت‌شده</span><strong>{teacherGrades.length - teacherPendingGradesCount}</strong></div>
              </div>
              <div className="portal-section-toolbar">
                <button type="button" className="btn btn-primary" onClick={addTeacherGrade} disabled={!teacherStudents.length}>
                  ثبت نمره جدید
                </button>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در نمرات" placeholder="جستجو (دانش‌آموز، ارزیابی، کلاس)..." value={teacherGradesQuery} onChange={(e) => setTeacherGradesQuery(e.target.value)} />
              </div>
              {teacherGrades.length ? (
                filteredTeacherGrades.length ? (
                  <div className="card portal-table-card">
                    <div className="portal-table-wrap">
                      <table className="portal-table">
                        <thead>
                          <tr>
                            <th>دانش‌آموز</th>
                            <th>کلاس</th>
                            <th>ارزیابی</th>
                            <th>تاریخ</th>
                            <th>نمره</th>
                            <th>عملیات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredTeacherGrades.map((g) => (
                            <tr key={g.id}>
                              <td>{g.student}</td>
                              <td>{g.className}</td>
                              <td>{g.assessment}</td>
                              <td>{g.date}</td>
                              <td><strong>{g.score}</strong>{!['-', '—', ''].includes(String(g.score ?? '')) ? ` / ${g.outOf || 20}` : ''}</td>
                              <td>
                                <button type="button" className="btn btn-secondary" onClick={() => registerTeacherGrade(g.id)}>
                                  {g.score === '—' ? 'ثبت نمره' : 'ویرایش نمره'}
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این جستجو پیدا نشد</strong>
                    <p>عبارت جستجو را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => setTeacherGradesQuery('')}>
                        پاک کردن جستجو
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>رکورد نمره‌ای وجود ندارد</strong>
                  <p>هنوز موردی برای ثبت یا ویرایش نمره ثبت نشده است.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'teacher-homework' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">تکالیف و محتوا</span>
                <h2>مدیریت تکالیف و محتوای آموزشی</h2>
                <p>تکالیف، فایل‌ها و محتوای درسی کلاس‌ها را مدیریت کنید.</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل موارد</span><strong>{teacherHomework.length}</strong></div>
                <div className="portal-mini-stat card"><span>فعال</span><strong>{teacherActiveHomeworkCount}</strong></div>
                <div className="portal-mini-stat card"><span>در حال بررسی/بسته</span><strong>{teacherHomework.length - teacherActiveHomeworkCount}</strong></div>
              </div>
              <div className="portal-section-toolbar">
                <button type="button" className="btn btn-primary" onClick={addTeacherHomework}>افزودن تکلیف/محتوا</button>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در تکالیف و محتوا" placeholder="جستجو در تکالیف/محتوا..." value={teacherHomeworkQuery} onChange={(e) => setTeacherHomeworkQuery(e.target.value)} />
                <select className="portal-select" aria-label="فیلتر وضعیت تکالیف و محتوا" value={teacherHomeworkFilter} onChange={(e) => setTeacherHomeworkFilter(e.target.value)}>
                  <option value="all">همه وضعیت‌ها</option>
                  <option value="active">فعال</option>
                  <option value="review">در حال بررسی</option>
                  <option value="closed">بسته شده</option>
                </select>
              </div>
              {teacherHomework.length ? (
                filteredTeacherHomework.length ? (
                  <div className="portal-list">
                    {filteredTeacherHomework.map((hw) => (
                      <article key={hw.id} className="card portal-list-item">
                        <div className="portal-list-main">
                          <div className="portal-list-head">
                            <h3>{hw.title}</h3>
                            <span className={`portal-status ${hw.status === 'active' ? 'pending' : hw.status === 'review' ? 'late' : 'submitted'}`}>
                              {teacherHomeworkStatusLabel[hw.status]}
                            </span>
                          </div>
                          <p className="portal-item-meta">{hw.className} • موعد: {hw.due} • تحویل‌ها: {hw.submissions}</p>
                          <p className="portal-item-note">مدیریت وضعیت، مشاهده تحویل‌ها و به‌روزرسانی محتوای آموزشی این مورد.</p>
                        </div>
                        <div className="portal-list-actions">
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => { void openTeacherHomeworkDetails(hw) }}
                          >
                            جزئیات و فایل‌ها
                          </button>
                          <button type="button" className="btn btn-primary" onClick={() => toggleTeacherHomeworkStatus(hw.id)}>
                            تغییر وضعیت
                          </button>
                          <button type="button" className="btn btn-secondary portal-danger-btn" onClick={() => deleteTeacherHomework(hw)}>
                            حذف
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این فیلتر پیدا نشد</strong>
                    <p>عبارت جستجو یا فیلتر وضعیت را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => { setTeacherHomeworkQuery(''); setTeacherHomeworkFilter('all') }}>
                        پاک کردن فیلترها
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>تکلیف یا محتوایی ثبت نشده است</strong>
                  <p>برای شروع، یک تکلیف یا محتوای آموزشی جدید اضافه کنید.</p>
                  <div className="portal-empty-actions">
                    <button type="button" className="btn btn-primary" onClick={addTeacherHomework}>افزودن تکلیف/محتوا</button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'teacher-messages' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">پیام‌ها</span>
                <h2>پیام‌ها و ارتباطات آموزشی</h2>
                <p>پیام‌های مدیر، معاون و اولیا را مشاهده و پاسخ دهید.</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل پیام‌ها</span><strong>{teacherMessages.length}</strong></div>
                <div className="portal-mini-stat card"><span>خوانده‌نشده</span><strong>{teacherUnreadMessagesCount}</strong></div>
                <div className="portal-mini-stat card"><span>پاسخ‌داده/خوانده</span><strong>{teacherMessages.length - teacherUnreadMessagesCount}</strong></div>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در پیام‌های دبیر" placeholder="جستجو در پیام‌ها..." value={teacherMessagesQuery} onChange={(e) => setTeacherMessagesQuery(e.target.value)} />
              </div>
              {teacherMessages.length ? (
                filteredTeacherMessages.length ? (
                  <div className="portal-list">
                    {filteredTeacherMessages.map((msg) => (
                      <article key={msg.id} className={`card portal-list-item ${!msg.read ? 'is-unread' : ''}`}>
                        <div className="portal-list-main">
                          <div className="portal-list-head">
                            <h3>{msg.title}</h3>
                            <span className={`portal-status ${msg.read ? 'submitted' : 'pending'}`}>{msg.read ? 'خوانده شده' : 'جدید'}</span>
                          </div>
                          <p className="portal-item-meta">{msg.from} • {msg.date}</p>
                          <p className="portal-item-note">{msg.body}</p>
                          {Array.isArray(msg.replies) && msg.replies.length > 0 && (
                            <div className="portal-message-replies">
                              {msg.replies.map((reply) => (
                                <p key={reply.id} className="portal-item-note">
                                  <strong>پاسخ {reply.author}:</strong> {reply.body} <span>({reply.date})</span>
                                </p>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="portal-list-actions">
                          <button type="button" className="btn btn-secondary" onClick={() => openTeacherMessage(msg)}>مشاهده</button>
                          <button type="button" className="btn btn-primary" onClick={() => replyTeacherMessage(msg)}>پاسخ</button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این جستجو پیدا نشد</strong>
                    <p>عبارت جستجو را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => setTeacherMessagesQuery('')}>
                        پاک کردن جستجو
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>پیامی برای نمایش وجود ندارد</strong>
                  <p>پیام‌ها و ارتباطات جدید در این بخش نمایش داده می‌شوند.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'admin-students' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">مدیریت دانش‌آموزان</span>
                <h2>دانش‌آموزان مدرسه</h2>
                <p>مشاهده، ثبت، ویرایش و حذف اطلاعات پایه دانش‌آموزان.</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل دانش‌آموزان</span><strong>{adminStudents.length}</strong></div>
                <div className="portal-mini-stat card"><span>فعال</span><strong>{adminActiveStudentsCount}</strong></div>
                <div className="portal-mini-stat card"><span>مرخصی/انتقالی</span><strong>{adminStudents.length - adminActiveStudentsCount}</strong></div>
              </div>
              <div className="portal-section-toolbar">
                <button type="button" className="btn btn-primary" onClick={addAdminStudent}>ثبت دانش‌آموز جدید</button>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در دانش‌آموزان" placeholder="جستجو (نام، کلاس، تماس)..." value={adminStudentsQuery} onChange={(e) => setAdminStudentsQuery(e.target.value)} />
                <select className="portal-select" aria-label="فیلتر وضعیت دانش‌آموزان" value={adminStudentsFilter} onChange={(e) => setAdminStudentsFilter(e.target.value)}>
                  <option value="all">همه وضعیت‌ها</option>
                  <option value="active">فعال</option>
                  <option value="leave">مرخصی</option>
                  <option value="transferred">انتقالی</option>
                </select>
              </div>
              {adminStudents.length ? (
                filteredAdminStudents.length ? (
                  <div className="card portal-table-card">
                    <div className="portal-table-wrap">
                      <table className="portal-table">
                        <thead>
                          <tr>
                            <th>نام دانش‌آموز</th>
                            <th>کلاس</th>
                            <th>میانگین</th>
                            <th>تماس</th>
                            <th>وضعیت</th>
                            <th>عملیات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAdminStudents.map((s) => (
                            <tr key={s.id}>
                              <td>{s.name}</td>
                              <td>{s.className}</td>
                              <td><strong>{s.average}</strong></td>
                              <td>{s.contact}</td>
                              <td>
                                <span className={`portal-badge-status ${s.status === 'active' ? 'good' : s.status === 'leave' ? 'warn' : 'danger'}`}>
                                  {adminStudentStatusLabel[s.status]}
                                </span>
                              </td>
                              <td>
                                <div className="portal-inline-actions">
                                  <button
                                    type="button"
                                    className="btn btn-secondary"
                                    onClick={() => openModal({ title: s.name, desc: `کلاس: ${s.className}\nمیانگین: ${s.average}\nتماس: ${s.contact}\nوضعیت: ${adminStudentStatusLabel[s.status]}`, action: 'بستن', done: 'جزئیات دانش‌آموز نمایش داده شد.' })}
                                  >
                                    جزئیات
                                  </button>
                                  <button type="button" className="btn btn-secondary" onClick={() => editAdminStudent(s)}>ویرایش</button>
                                  <button type="button" className="btn btn-secondary portal-danger-btn" onClick={() => deleteAdminStudent(s)}>حذف</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این فیلتر پیدا نشد</strong>
                    <p>عبارت جستجو یا فیلتر وضعیت را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => { setAdminStudentsQuery(''); setAdminStudentsFilter('all') }}>
                        پاک کردن فیلترها
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>هنوز دانش‌آموزی ثبت نشده است</strong>
                  <p>برای شروع، با دکمه «ثبت دانش‌آموز جدید» اطلاعات را وارد کنید.</p>
                  <div className="portal-empty-actions">
                    <button type="button" className="btn btn-primary" onClick={addAdminStudent}>ثبت دانش‌آموز جدید</button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'admin-users' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">مدیریت کاربران</span>
                <h2>حساب‌های کاربری مدرسه</h2>
                <p>ساخت حساب برای دانش‌آموز، دبیر، مدیر یا ولی، تعیین نقش، اتصال ولی به فرزند، بازنشانی رمز عبور و فعال یا غیرفعال کردن دسترسی‌ها.</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل کاربران</span><strong>{adminUsers.length}</strong></div>
                <div className="portal-mini-stat card"><span>فعال</span><strong>{adminActiveUsersCount}</strong></div>
                <div className="portal-mini-stat card"><span>غیرفعال</span><strong>{adminUsers.length - adminActiveUsersCount}</strong></div>
              </div>
              <div className="portal-section-toolbar">
                <button type="button" className="btn btn-primary" onClick={addAdminUser}>ساخت کاربر جدید</button>
              </div>
              <div className="portal-toolbar">
                <input
                  className="portal-input"
                  type="search"
                  aria-label="جستجو در کاربران"
                  placeholder="جستجو (نام نمایشی یا نام کاربری)..."
                  value={adminUsersQuery}
                  onChange={(e) => setAdminUsersQuery(e.target.value)}
                />
                <select
                  className="portal-select"
                  aria-label="فیلتر نقش کاربران"
                  value={adminUsersRoleFilter}
                  onChange={(e) => setAdminUsersRoleFilter(e.target.value)}
                >
                  <option value="all">همه نقش‌ها</option>
                  <option value="admin">مدیر</option>
                  <option value="teacher">دبیر</option>
                  <option value="student">دانش‌آموز</option>
                  <option value="parent">ولی</option>
                </select>
                <select
                  className="portal-select"
                  aria-label="فیلتر وضعیت کاربران"
                  value={adminUsersStatusFilter}
                  onChange={(e) => setAdminUsersStatusFilter(e.target.value)}
                >
                  <option value="all">همه وضعیت‌ها</option>
                  <option value="active">فعال</option>
                  <option value="inactive">غیرفعال</option>
                </select>
              </div>
              {adminUsers.length ? (
                filteredAdminUsers.length ? (
                  <div className="card portal-table-card">
                    <div className="portal-table-wrap">
                      <table className="portal-table portal-users-table">
                        <thead>
                          <tr>
                            <th>کاربر</th>
                            <th>نام کاربری</th>
                            <th>نقش</th>
                            <th>کلاس / فرزند</th>
                            <th>وضعیت</th>
                            <th>تاریخ ایجاد</th>
                            <th>عملیات</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredAdminUsers.map((u) => {
                            const isActive = u.active !== false
                            return (
                              <tr key={u.id}>
                                <td><strong>{u.displayName}</strong></td>
                                <td><span className="portal-ltr">{u.username}</span></td>
                                <td>
                                  <span className={`portal-role-badge ${u.role}`}>
                                    {adminUserRoleLabel[u.role] || u.role}
                                  </span>
                                </td>
                                <td>
                                  {u.role === 'parent'
                                    ? u.childName || u.childUsername
                                      ? `${u.childName || u.childUsername}${u.childUsername ? ` (${u.childUsername})` : ''}`
                                      : '—'
                                    : u.className || '—'}
                                </td>
                                <td>
                                  <span className={`portal-badge-status ${isActive ? 'good' : 'danger'}`}>
                                    {isActive ? 'فعال' : 'غیرفعال'}
                                  </span>
                                </td>
                                <td>{formatUserDate(u.createdAt)}</td>
                                <td>
                                  <div className="portal-inline-actions portal-user-actions">
                                    <button type="button" className="btn btn-secondary" onClick={() => editAdminUser(u)}>ویرایش</button>
                                    <button type="button" className="btn btn-secondary" onClick={() => resetAdminUserPassword(u)}>تغییر رمز</button>
                                    <button type="button" className="btn btn-secondary" onClick={() => toggleAdminUserActive(u)}>
                                      {isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                                    </button>
                                    <button type="button" className="btn btn-secondary portal-danger-btn" onClick={() => deleteAdminUser(u)}>حذف</button>
                                  </div>
                                </td>
                              </tr>
                            )
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>کاربری با این فیلتر پیدا نشد</strong>
                    <p>عبارت جستجو یا فیلتر نقش و وضعیت را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => {
                          setAdminUsersQuery('')
                          setAdminUsersRoleFilter('all')
                          setAdminUsersStatusFilter('all')
                        }}
                      >
                        پاک کردن فیلترها
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>هنوز کاربری ثبت نشده است</strong>
                  <p>برای شروع، با دکمه «ساخت کاربر جدید» اولین حساب را بسازید.</p>
                  <div className="portal-empty-actions">
                    <button type="button" className="btn btn-primary" onClick={addAdminUser}>ساخت کاربر جدید</button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'admin-classes' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">مدیریت کلاس‌ها</span>
                <h2>کلاس‌ها و برنامه‌ریزی</h2>
                <p>مدیریت کلاس‌ها، ظرفیت، معلم مسئول و برنامه کلی.</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل کلاس‌ها</span><strong>{adminClasses.length}</strong></div>
                <div className="portal-mini-stat card"><span>کلاس‌های فعال</span><strong>{adminClasses.filter((c) => c.status === 'active').length}</strong></div>
                <div className="portal-mini-stat card"><span>جمع دانش‌آموزان</span><strong>{adminClasses.reduce((sum, c) => sum + c.students, 0)}</strong></div>
              </div>
              <div className="portal-section-toolbar">
                <button type="button" className="btn btn-primary" onClick={addAdminClass}>افزودن کلاس جدید</button>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در کلاس‌ها" placeholder="جستجو (نام کلاس، پایه، معلم)..." value={adminClassesQuery} onChange={(e) => setAdminClassesQuery(e.target.value)} />
              </div>
              {adminClasses.length ? (
                filteredAdminClasses.length ? (
                  <div className="portal-list">
                    {filteredAdminClasses.map((cls) => (
                      <article key={cls.id} className="card portal-list-item">
                        <div className="portal-list-main">
                          <div className="portal-list-head">
                            <h3>{cls.name}</h3>
                            <span className={`portal-badge-status ${cls.status === 'active' ? 'good' : 'warn'}`}>{cls.status === 'active' ? 'فعال' : 'غیرفعال'}</span>
                          </div>
                          <p className="portal-item-meta">{cls.grade} • معلم مسئول: {cls.teacher} • ظرفیت/اعضا: {cls.students} نفر</p>
                          <p className="portal-item-note">برنامه: {cls.schedule}</p>
                        </div>
                        <div className="portal-list-actions">
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => openModal({ title: cls.name, desc: `${cls.grade}\nمعلم مسئول: ${cls.teacher}\nتعداد دانش‌آموزان: ${cls.students}\nبرنامه: ${cls.schedule}`, action: 'بستن', done: 'جزئیات کلاس نمایش داده شد.' })}
                          >
                            جزئیات
                          </button>
                          <button type="button" className="btn btn-primary" onClick={() => editAdminClass(cls)}>ویرایش</button>
                          <button type="button" className="btn btn-secondary portal-danger-btn" onClick={() => deleteAdminClass(cls)}>حذف</button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این جستجو پیدا نشد</strong>
                    <p>عبارت جستجو را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => setAdminClassesQuery('')}>
                        پاک کردن جستجو
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>هنوز کلاسی ثبت نشده است</strong>
                  <p>برای ایجاد کلاس جدید از دکمه «افزودن کلاس جدید» استفاده کنید.</p>
                  <div className="portal-empty-actions">
                    <button type="button" className="btn btn-primary" onClick={addAdminClass}>افزودن کلاس جدید</button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'admin-announcements' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">اعلان‌ها</span>
                <h2>مدیریت اعلان‌ها و اطلاع‌رسانی</h2>
                <p>ایجاد، بررسی و ارسال اعلان‌های مدرسه.</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل اعلان‌ها</span><strong>{adminAnnouncements.length}</strong></div>
                <div className="portal-mini-stat card"><span>ارسال‌شده</span><strong>{adminAnnouncements.length - adminDraftAnnouncementsCount}</strong></div>
                <div className="portal-mini-stat card"><span>پیش‌نویس</span><strong>{adminDraftAnnouncementsCount}</strong></div>
              </div>
              <div className="portal-section-toolbar">
                <button type="button" className="btn btn-primary" onClick={addAdminAnnouncement}>ایجاد اعلان جدید</button>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در اعلان‌ها" placeholder="جستجو در اعلان‌ها..." value={adminAnnouncementsQuery} onChange={(e) => setAdminAnnouncementsQuery(e.target.value)} />
                <select className="portal-select" aria-label="فیلتر وضعیت اعلان‌ها" value={adminAnnouncementsFilter} onChange={(e) => setAdminAnnouncementsFilter(e.target.value)}>
                  <option value="all">همه وضعیت‌ها</option>
                  <option value="sent">ارسال شده</option>
                  <option value="draft">پیش‌نویس</option>
                </select>
              </div>
              {adminAnnouncements.length ? (
                filteredAdminAnnouncements.length ? (
                  <div className="portal-list">
                    {filteredAdminAnnouncements.map((a) => (
                      <article key={a.id} className={`card portal-list-item ${a.status === 'draft' ? 'is-unread' : ''}`}>
                        <div className="portal-list-main">
                          <div className="portal-list-head">
                            <h3>{a.title}</h3>
                            <span className={`portal-status ${a.status === 'sent' ? 'submitted' : 'pending'}`}>{adminAnnouncementStatusLabel[a.status]}</span>
                          </div>
                          <p className="portal-item-meta">مخاطب: {a.audience} • تاریخ: {a.date}</p>
                          <p className="portal-item-note">{a.body}</p>
                        </div>
                        <div className="portal-list-actions">
                          <button type="button" className="btn btn-secondary" onClick={() => openAdminAnnouncement(a)}>مشاهده</button>
                          {a.status === 'draft' ? (
                            <button type="button" className="btn btn-primary" onClick={() => sendAdminAnnouncement(a.id)}>ارسال اعلان</button>
                          ) : (
                            <button type="button" className="btn btn-primary" disabled>ارسال شده</button>
                          )}
                          <button type="button" className="btn btn-secondary portal-danger-btn" onClick={() => deleteAdminAnnouncement(a)}>حذف</button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این فیلتر پیدا نشد</strong>
                    <p>عبارت جستجو یا فیلتر وضعیت را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => { setAdminAnnouncementsQuery(''); setAdminAnnouncementsFilter('all') }}>
                        پاک کردن فیلترها
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>اعلانی ثبت نشده است</strong>
                  <p>برای اطلاع‌رسانی، یک اعلان جدید ایجاد کنید.</p>
                  <div className="portal-empty-actions">
                    <button type="button" className="btn btn-primary" onClick={addAdminAnnouncement}>ایجاد اعلان جدید</button>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'admin-reports' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">گزارش‌ها</span>
                <h2>گزارش‌گیری و بررسی عملکرد</h2>
                <p>گزارش‌های مدیریتی، آموزشی و حضور و غیاب را مشاهده کنید.</p>
              </div>
              <div className="portal-mini-stats">
                <div className="portal-mini-stat card"><span>کل گزارش‌ها</span><strong>{adminReports.length}</strong></div>
                <div className="portal-mini-stat card"><span>آماده</span><strong>{adminReadyReportsCount}</strong></div>
                <div className="portal-mini-stat card"><span>در حال تهیه</span><strong>{adminReports.length - adminReadyReportsCount}</strong></div>
              </div>
              <div className="portal-toolbar">
                <input className="portal-input" type="search" aria-label="جستجو در گزارش‌ها" placeholder="جستجو در گزارش‌ها..." value={adminReportsQuery} onChange={(e) => setAdminReportsQuery(e.target.value)} />
                <select className="portal-select" aria-label="فیلتر وضعیت گزارش‌ها" value={adminReportsFilter} onChange={(e) => setAdminReportsFilter(e.target.value)}>
                  <option value="all">همه وضعیت‌ها</option>
                  <option value="ready">آماده</option>
                  <option value="in-progress">در حال تهیه</option>
                </select>
              </div>
              {adminReports.length ? (
                filteredAdminReports.length ? (
                  <div className="portal-list">
                    {filteredAdminReports.map((r) => (
                      <article key={r.id} className="card portal-list-item">
                        <div className="portal-list-main">
                          <div className="portal-list-head">
                            <h3>{r.title}</h3>
                            <span className={`portal-badge-status ${r.status === 'ready' ? 'good' : 'warn'}`}>{adminReportStatusLabel[r.status]}</span>
                          </div>
                          <p className="portal-item-meta">نوع: {r.type} • بازه: {r.period}</p>
                          <p className="portal-item-note">{r.summary}</p>
                        </div>
                        <div className="portal-list-actions">
                          <button type="button" className="btn btn-secondary" onClick={() => refreshAdminReport(r)}>
                            به‌روزرسانی
                          </button>
                          <button type="button" className="btn btn-primary" onClick={() => openAdminReport(r)}>
                            مشاهده گزارش
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                ) : (
                  <div className="card portal-empty-state" role="status">
                    <strong>موردی با این فیلتر پیدا نشد</strong>
                    <p>عبارت جستجو یا فیلتر وضعیت را تغییر دهید.</p>
                    <div className="portal-empty-actions">
                      <button type="button" className="btn btn-secondary" onClick={() => { setAdminReportsQuery(''); setAdminReportsFilter('all') }}>
                        پاک کردن فیلترها
                      </button>
                    </div>
                  </div>
                )
              ) : (
                <div className="card portal-empty-state" role="status">
                  <strong>گزارشی برای نمایش وجود ندارد</strong>
                  <p>پس از تهیه گزارش‌ها، در این بخش قابل مشاهده خواهند بود.</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'chat' && (
          <section className="section portal-section portal-chat-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow"><Icon name="message" size={15} />{chatTab === 'group' ? 'گروه کلاسی' : 'گفتگوی مستقیم'}</span>
                <h2>گفتگوها</h2>
                <p>
                  {chatTab === 'group'
                    ? 'گروه کلاسی هر کلاس؛ تکالیف، اطلاعیه‌ها و گفتگوی جمعی با دبیر و هم‌کلاسی‌ها.'
                    : role === 'student'
                      ? 'گفتگوی مستقیم با دبیران، مدیر مدرسه و سایر دانش‌آموزان؛ متن، عکس و فیلم.'
                      : 'گفتگوی مستقیم با کاربران مدرسه؛ متن، عکس و فیلم.'}
                </p>
              </div>
              <div className="portal-chat-tabs" role="tablist" aria-label="نوع گفتگو">
                <button
                  type="button"
                  role="tab"
                  aria-selected={chatTab === 'direct'}
                  className={`portal-chat-tab ${chatTab === 'direct' ? 'active' : ''}`}
                  onClick={() => setChatTab('direct')}
                >
                  <Icon name="message" size={16} />
                  گفتگوی مستقیم
                  {chatUnreadCount > 0 && <span className="portal-nav-badge">{toFaDigits(chatUnreadCount)}</span>}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={chatTab === 'group'}
                  className={`portal-chat-tab ${chatTab === 'group' ? 'active' : ''}`}
                  onClick={() => setChatTab('group')}
                >
                  <Icon name="users" size={16} />
                  گروه کلاسی
                  {groupChatUnreadCount > 0 && <span className="portal-nav-badge">{toFaDigits(groupChatUnreadCount)}</span>}
                </button>
              </div>
              {chatTab === 'group' ? (
                <div className={`portal-chat ${groupChatActive ? 'has-active' : ''}`}>
                  <aside className="card portal-chat-list" aria-label="لیست گروه‌های کلاسی">
                    <div className="portal-chat-list-head">
                      <strong>گروه‌های کلاسی</strong>
                      {groupChatUnreadCount > 0 && (
                        <span className="portal-nav-badge">{toFaDigits(groupChatUnreadCount)} پیام جدید</span>
                      )}
                    </div>
                    <input
                      className="portal-input"
                      type="search"
                      aria-label="جستجو در گروه‌های کلاسی"
                      placeholder="جستجوی کلاس..."
                      value={groupChatQuery}
                      onChange={(e) => setGroupChatQuery(e.target.value)}
                    />
                    {filteredGroupChats.length ? (
                      <ul className="portal-chat-contacts">
                        {filteredGroupChats.map((group) => (
                          <li key={group.className}>
                            <button
                              type="button"
                              className={`portal-chat-contact ${groupChatActive === group.className ? 'active' : ''}`}
                              onClick={() => selectGroupChat(group.className)}
                              aria-pressed={groupChatActive === group.className}
                            >
                              <span className="portal-chat-avatar" aria-hidden="true">
                                <Icon name="users" size={18} />
                              </span>
                              <span className="portal-chat-contact-body">
                                <span className="portal-chat-contact-top">
                                  <strong>{group.title || `گروه کلاسی ${group.className}`}</strong>
                                  {group.lastAt && <small>{formatChatTime(group.lastAt)}</small>}
                                </span>
                                <span className="portal-chat-contact-bottom">
                                  <span className="portal-chat-role">
                                    {group.members ? `${toFaDigits(group.members)} عضو` : 'گروه کلاسی'}
                                  </span>
                                  {group.lastCategory && group.lastCategory !== 'normal' && (
                                    <span className={`portal-group-cat ${group.lastCategory}`}>
                                      {groupCategoryLabels[group.lastCategory]}
                                    </span>
                                  )}
                                  <span className="portal-chat-preview">
                                    {group.lastMessage
                                      ? `${group.lastSender === 'me' ? 'شما: ' : group.lastSenderName ? `${group.lastSenderName}: ` : ''}${group.lastMessage}`
                                      : 'شروع گفتگو'}
                                  </span>
                                  {group.lastKind === 'video' && (
                                    <Icon name="video" size={13} className="portal-chat-preview-icon" />
                                  )}
                                  {group.lastKind === 'image' && (
                                    <Icon name="image" size={13} className="portal-chat-preview-icon" />
                                  )}
                                  {Number(group.unread) > 0 && (
                                    <span className="portal-chat-unread">{toFaDigits(group.unread)}</span>
                                  )}
                                </span>
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="portal-chat-empty">
                        {groupChats.length ? 'گروهی با این جستجو پیدا نشد.' : 'گروه کلاسی برای شما تعریف نشده است.'}
                      </p>
                    )}
                  </aside>

                  <div className="card portal-chat-thread">
                    {groupChatActiveItem ? (
                      <>
                        <header className="portal-chat-thread-head">
                          <button
                            type="button"
                            className="portal-chat-back"
                            onClick={() => selectGroupChat('')}
                            aria-label="بازگشت به لیست گروه‌ها"
                            title="بازگشت به لیست گروه‌ها"
                          >
                            <Icon name="arrowRight" size={18} />
                          </button>
                          <span className="portal-chat-avatar" aria-hidden="true">
                            <Icon name="users" size={18} />
                          </span>
                          <div>
                            <strong>{groupChatActiveItem.title || `گروه کلاسی ${groupChatActiveItem.className}`}</strong>
                            <small>
                              {groupChatActiveItem.className}
                              {groupChatActiveItem.teacher ? ` • دبیر: ${groupChatActiveItem.teacher}` : ''}
                              {groupChatActiveItem.members ? ` • ${toFaDigits(groupChatActiveItem.members)} عضو` : ''}
                            </small>
                          </div>
                        </header>
                        <div
                          className="portal-chat-messages"
                          ref={groupChatThreadRef}
                          role="log"
                          aria-live="polite"
                          aria-label={`پیام‌های ${groupChatActiveItem.title || groupChatActiveItem.className}`}
                        >
                          {groupChatLoading ? (
                            <p className="portal-chat-empty">در حال بارگذاری پیام‌ها...</p>
                          ) : groupChatMessages.length ? (
                            groupChatMessages.map((message) => {
                              const attachment = message.attachment || null
                              const category = message.category || 'normal'
                              return (
                                <div
                                  key={message.id}
                                  className={`portal-chat-msg ${message.sender === 'me' ? 'out' : 'in'}${attachment ? ' has-media' : ''} cat-${category}`}
                                >
                                  {message.sender !== 'me' && (
                                    <span className="portal-group-sender">
                                      {message.senderName || chatRoleLabels[message.senderRole] || 'کاربر'}
                                      {message.senderRole ? ` • ${chatRoleLabels[message.senderRole] || message.senderRole}` : ''}
                                    </span>
                                  )}
                                  {category !== 'normal' && (
                                    <span className={`portal-group-cat ${category}`}>{groupCategoryLabels[category]}</span>
                                  )}
                                  {attachment && attachment.kind === 'video' && (
                                    <video
                                      className="portal-chat-media"
                                      src={attachment.url}
                                      controls
                                      preload="metadata"
                                      playsInline
                                      aria-label={`فیلم ارسالی: ${attachment.name}`}
                                    >
                                      مرورگر شما امکان پخش این فیلم را ندارد.
                                    </video>
                                  )}
                                  {attachment && attachment.kind !== 'video' && (
                                    <a
                                      className="portal-chat-media-link"
                                      href={attachment.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      title={`مشاهده ${attachment.name}`}
                                    >
                                      <img
                                        className="portal-chat-media"
                                        src={attachment.url}
                                        alt={attachment.name}
                                        loading="lazy"
                                      />
                                    </a>
                                  )}
                                  {message.body ? <p>{message.body}</p> : null}
                                  <small>{formatChatTime(message.createdAt)}</small>
                                </div>
                              )
                            })
                          ) : (
                            <p className="portal-chat-empty">هنوز پیامی در این گروه ارسال نشده است. اولین پیام را بفرستید.</p>
                          )}
                        </div>
                        {groupChatError && <p className="portal-chat-error" role="alert">{groupChatError}</p>}
                        <form className={`portal-chat-form${groupChatFile ? ' has-file' : ''}`} onSubmit={submitGroupMessage}>
                          {(role === 'teacher' || role === 'admin') && (
                            <div className="portal-group-cats" role="group" aria-label="نوع پیام">
                              {['normal', 'homework', 'announcement'].map((cat) => (
                                <button
                                  key={cat}
                                  type="button"
                                  className={`portal-group-cat-btn ${cat}${groupChatCategory === cat ? ' active' : ''}`}
                                  onClick={() => setGroupChatCategory(cat)}
                                  aria-pressed={groupChatCategory === cat}
                                >
                                  {groupCategoryLabels[cat]}
                                </button>
                              ))}
                            </div>
                          )}
                          {groupChatFile && (
                            <div className="portal-chat-file-chip">
                              <Icon name={isVideoChatFile(groupChatFile) ? 'video' : 'image'} size={16} />
                              <span>{groupChatFile.name}</span>
                              <small>{formatBytesFa(groupChatFile.size)}</small>
                              <button
                                type="button"
                                className="portal-file-remove"
                                onClick={() => setGroupChatFile(null)}
                                aria-label={`حذف ${groupChatFile.name} از پیام`}
                                title="حذف فایل"
                              >
                                <Icon name="close" size={14} />
                              </button>
                            </div>
                          )}
                          <div className="portal-chat-form-row">
                            <input
                              id="portal-group-file"
                              className="portal-chat-file-input"
                              type="file"
                              accept={CHAT_MEDIA_ACCEPT}
                              onChange={handleGroupChatFilePick}
                            />
                            <label
                              htmlFor="portal-group-file"
                              className="portal-chat-attach-btn"
                              title="ارسال عکس یا فیلم"
                              aria-label="انتخاب عکس یا فیلم"
                            >
                              <Icon name="paperclip" size={18} />
                            </label>
                            <textarea
                              value={groupChatDraft}
                              onChange={(e) => {
                                setGroupChatDraft(e.target.value)
                                if (groupChatError) setGroupChatError('')
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                  e.preventDefault()
                                  void submitGroupMessage()
                                }
                              }}
                              rows={1}
                              maxLength={2000}
                              placeholder={
                                groupChatFile
                                  ? 'توضیح برای عکس یا فیلم (اختیاری)...'
                                  : role === 'teacher' || role === 'admin'
                                    ? 'پیام، تکلیف یا اطلاعیه گروه را بنویسید...'
                                    : 'پیام خود را برای کلاس بنویسید...'
                              }
                              aria-label="متن پیام گروه"
                            />
                            <button
                              type="submit"
                              className="btn btn-primary"
                              disabled={groupChatSending || (!groupChatDraft.trim() && !groupChatFile)}
                              aria-label="ارسال پیام به گروه"
                              title="ارسال پیام به گروه"
                            >
                              {groupChatSending ? <span className="spinner" aria-hidden="true" /> : <Icon name="send" size={18} />}
                            </button>
                          </div>
                        </form>
                      </>
                    ) : (
                      <div className="portal-chat-placeholder">
                        <span className="portal-chat-placeholder-icon" aria-hidden="true">
                          <Icon name="users" size={28} />
                        </span>
                        <strong>یک گروه کلاسی را انتخاب کنید</strong>
                        <p>برای مشاهده تکالیف، اطلاعیه‌ها و گفتگو، از لیست کنار یک گروه را انتخاب کنید.</p>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
              <div className={`portal-chat ${chatActive ? 'has-active' : ''}`}>
                <aside className="card portal-chat-list" aria-label="لیست گفتگوها">
                  <div className="portal-chat-list-head">
                    <strong>گفتگوها</strong>
                    {chatUnreadCount > 0 && (
                      <span className="portal-nav-badge">{toFaDigits(chatUnreadCount)} پیام جدید</span>
                    )}
                  </div>
                  <input
                    className="portal-input"
                    type="search"
                    aria-label="جستجو در گفتگوها"
                    placeholder="جستجوی نام کاربر..."
                    value={chatQuery}
                    onChange={(e) => setChatQuery(e.target.value)}
                  />
                  {filteredChatContacts.length ? (
                    <ul className="portal-chat-contacts">
                      {filteredChatContacts.map((contact) => (
                        <li key={contact.username}>
                          <button
                            type="button"
                            className={`portal-chat-contact ${chatActive === contact.username ? 'active' : ''}`}
                            onClick={() => selectChatContact(contact.username)}
                            aria-pressed={chatActive === contact.username}
                          >
                            <span className="portal-chat-avatar" aria-hidden="true">
                              {(contact.displayName || contact.username || '?').trim().charAt(0)}
                            </span>
                            <span className="portal-chat-contact-body">
                              <span className="portal-chat-contact-top">
                                <strong>{contact.displayName}</strong>
                                {contact.lastAt && <small>{formatChatTime(contact.lastAt)}</small>}
                              </span>
                              <span className="portal-chat-contact-bottom">
                                <span className="portal-chat-role">{chatRoleLabels[contact.role] || contact.role}</span>
                                <span className="portal-chat-preview">
                                  {contact.lastMessage
                                    ? `${contact.lastSender === 'me' ? 'شما: ' : ''}${contact.lastMessage}`
                                    : 'شروع گفتگو'}
                                </span>
                                {contact.lastKind === 'video' && (
                                  <Icon name="video" size={13} className="portal-chat-preview-icon" />
                                )}
                                {contact.lastKind === 'image' && (
                                  <Icon name="image" size={13} className="portal-chat-preview-icon" />
                                )}
                                {Number(contact.unread) > 0 && (
                                  <span className="portal-chat-unread">{toFaDigits(contact.unread)}</span>
                                )}
                              </span>
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="portal-chat-empty">مخاطبی برای گفتگو پیدا نشد.</p>
                  )}
                </aside>

                <div className="card portal-chat-thread">
                  {chatActiveContact ? (
                    <>
                      <header className="portal-chat-thread-head">
                        <button
                          type="button"
                          className="portal-chat-back"
                          onClick={() => setChatActive('')}
                          aria-label="بازگشت به لیست گفتگوها"
                          title="بازگشت به لیست گفتگوها"
                        >
                          <Icon name="arrowRight" size={18} />
                        </button>
                        <span className="portal-chat-avatar" aria-hidden="true">
                          {(chatActiveContact.displayName || chatActiveContact.username || '?').trim().charAt(0)}
                        </span>
                        <div>
                          <strong>{chatActiveContact.displayName}</strong>
                          <small>
                            {chatRoleLabels[chatActiveContact.role] || chatActiveContact.role}
                            {chatActiveContact.className ? ` • ${chatActiveContact.className}` : ''}
                          </small>
                        </div>
                      </header>
                      <div
                        className="portal-chat-messages"
                        ref={chatThreadRef}
                        role="log"
                        aria-live="polite"
                        aria-label={`پیام‌های گفتگو با ${chatActiveContact.displayName}`}
                      >
                        {chatLoading ? (
                          <p className="portal-chat-empty">در حال بارگذاری پیام‌ها...</p>
                        ) : chatMessages.length ? (
                          chatMessages.map((message, index) => {
                            const isLastMine = message.sender === 'me' && index === chatMessages.length - 1
                            const attachment = message.attachment || null
                            return (
                              <div
                                key={message.id}
                                className={`portal-chat-msg ${message.sender === 'me' ? 'out' : 'in'}${attachment ? ' has-media' : ''}`}
                              >
                                {attachment && attachment.kind === 'video' && (
                                  <video
                                    className="portal-chat-media"
                                    src={attachment.url}
                                    controls
                                    preload="metadata"
                                    playsInline
                                    aria-label={`فیلم ارسالی: ${attachment.name}`}
                                  >
                                    مرورگر شما امکان پخش این فیلم را ندارد.
                                  </video>
                                )}
                                {attachment && attachment.kind !== 'video' && (
                                  <a
                                    className="portal-chat-media-link"
                                    href={attachment.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    title={`مشاهده ${attachment.name}`}
                                  >
                                    <img
                                      className="portal-chat-media"
                                      src={attachment.url}
                                      alt={attachment.name}
                                      loading="lazy"
                                    />
                                  </a>
                                )}
                                {message.body ? <p>{message.body}</p> : null}
                                <small>
                                  {formatChatTime(message.createdAt)}
                                  {isLastMine && message.seq <= chatOtherReadSeq ? ' • خوانده شد' : ''}
                                </small>
                              </div>
                            )
                          })
                        ) : (
                          <p className="portal-chat-empty">هنوز پیامی رد و بدل نشده است. اولین پیام را بفرستید.</p>
                        )}
                      </div>
                      {chatError && <p className="portal-chat-error" role="alert">{chatError}</p>}
                      <form className={`portal-chat-form${chatFile ? ' has-file' : ''}`} onSubmit={submitChatMessage}>
                        {chatFile && (
                          <div className="portal-chat-file-chip">
                            <Icon name={isVideoChatFile(chatFile) ? 'video' : 'image'} size={16} />
                            <span>{chatFile.name}</span>
                            <small>{formatBytesFa(chatFile.size)}</small>
                            <button
                              type="button"
                              className="portal-file-remove"
                              onClick={() => setChatFile(null)}
                              aria-label={`حذف ${chatFile.name} از پیام`}
                              title="حذف فایل"
                            >
                              <Icon name="close" size={14} />
                            </button>
                          </div>
                        )}
                        <div className="portal-chat-form-row">
                          <input
                            id="portal-chat-file"
                            className="portal-chat-file-input"
                            type="file"
                            accept={CHAT_MEDIA_ACCEPT}
                            onChange={handleChatFilePick}
                          />
                          <label
                            htmlFor="portal-chat-file"
                            className="portal-chat-attach-btn"
                            title="ارسال عکس یا فیلم"
                            aria-label="انتخاب عکس یا فیلم"
                          >
                            <Icon name="paperclip" size={18} />
                          </label>
                          <textarea
                            value={chatDraft}
                            onChange={(e) => {
                              setChatDraft(e.target.value)
                              if (chatError) setChatError('')
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' && !e.shiftKey) {
                                e.preventDefault()
                                void submitChatMessage()
                              }
                            }}
                            rows={1}
                            maxLength={2000}
                            placeholder={chatFile ? 'توضیح برای عکس یا فیلم (اختیاری)...' : 'پیام خود را بنویسید...'}
                            aria-label="متن پیام"
                          />
                          <button
                            type="submit"
                            className="btn btn-primary"
                            disabled={chatSending || (!chatDraft.trim() && !chatFile)}
                            aria-label="ارسال پیام"
                            title="ارسال پیام"
                          >
                            {chatSending ? <span className="spinner" aria-hidden="true" /> : <Icon name="send" size={18} />}
                          </button>
                        </div>
                      </form>
                    </>
                  ) : (
                    <div className="portal-chat-placeholder">
                      <span className="portal-chat-placeholder-icon" aria-hidden="true">
                        <Icon name="message" size={28} />
                      </span>
                      <strong>یک گفتگو را انتخاب کنید</strong>
                      <p>برای شروع، از لیست کنار یکی از مخاطبان را انتخاب کنید.</p>
                    </div>
                  )}
                </div>
              </div>
              )}
            </div>
          </section>
        )}

        {activeSection === 'profile' && (
          <section className="section portal-section">
            <div className="container">
              <div className="section-head">
                <span className="eyebrow">پروفایل و تنظیمات</span>
                <h2>اطلاعات حساب و تنظیمات</h2>
                <p>مدیریت اطلاعات نمایشی حساب و تنظیمات پایه پنل.</p>
              </div>
              <div className="portal-profile-grid">
                <div className="card portal-profile-card">
                  <h3>اطلاعات حساب</h3>
                  <div className="portal-profile-list">
                    <div className="portal-profile-row"><span>نام نمایشی</span><strong>{portalProfile.name || '—'}</strong></div>
                    <div className="portal-profile-row"><span>نقش</span><strong>{portalProfile.roleTitle || '—'}</strong></div>
                    <div className="portal-profile-row"><span>نام کاربری</span><strong>{portalProfile.username || '—'}</strong></div>
                    <div className="portal-profile-row"><span>شماره تماس</span><strong>{portalProfile.phone || '—'}</strong></div>
                    <div className="portal-profile-row"><span>بخش/واحد</span><strong>{portalProfile.org || portalProfile.className || '—'}</strong></div>
                  </div>
                </div>
                <div className="card portal-profile-card">
                  <h3>تنظیمات پنل</h3>
                  <div className="portal-settings-list">
                    <div className="portal-setting-item">
                      <div><span>اعلان‌های مهم</span><small>دریافت اعلان‌های مربوط به فعالیت‌های پنل</small></div>
                      <button
                        type="button"
                        className="portal-setting-badge"
                        aria-pressed={portalSettings.notifications !== false}
                        onClick={() => setPortalSettings((prev) => ({ ...prev, notifications: prev.notifications === false }))}
                      >
                        {portalSettings.notifications !== false ? 'فعال' : 'غیرفعال'}
                      </button>
                    </div>
                    <div className="portal-setting-item">
                      <div><span>نمایش خلاصه وضعیت</span><small>نمایش کارت‌های خلاصه در داشبورد</small></div>
                      <button
                        type="button"
                        className="portal-setting-badge"
                        aria-pressed={portalSettings.summary !== false}
                        onClick={() => setPortalSettings((prev) => ({ ...prev, summary: prev.summary === false }))}
                      >
                        {portalSettings.summary !== false ? 'فعال' : 'غیرفعال'}
                      </button>
                    </div>
                  </div>
                  <div style={{ marginTop: '.9rem', display: 'flex', gap: '.5rem', flexWrap: 'wrap' }}>
                    <button type="button" className="btn btn-primary" onClick={editPortalProfile}>ویرایش پروفایل</button>
                    <button type="button" className="btn btn-secondary" onClick={savePortalSettings}>ذخیره تنظیمات</button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        <section id="portal-contact" className="section portal-section">
          <div className="container">
            <div className="section-head">
              <span className="eyebrow">بخش پشتیبانی</span>
              <h2>پشتیبانی سامانه</h2>
              <p>برای راهنمایی، گزارش مشکل یا دریافت پشتیبانی می‌توانید از راه‌های زیر در تماس باشید.</p>
            </div>
            <div className="portal-support-card">
              <div className="portal-support-profile">
                <div className="portal-support-avatar" aria-hidden="true">ا</div>
                <div>
                  <span className="portal-support-label">مسئول پشتیبانی</span>
                  <h3>امیر علی زمانی</h3>
                  <p>پاسخ‌گویی به سوالات و پیگیری امور مربوط به سامانه مدیریت مدرسه</p>
                </div>
              </div>
              <div className="portal-contact-actions">
                <a className="portal-contact-pill" href="mailto:amiralizamani596@gmail.com">ایمیل: amiralizamani596@gmail.com</a>
                <a className="portal-contact-pill" href="tel:09399080218">پشتیبانی: ۰۹۳۹۹۰۸۰۲۱۸</a>
              </div>
            </div>
          </div>
        </section>
      </main>

      <div className="portal-toast-region" role="status" aria-live="polite" aria-atomic="true">
        {toast && <div className="portal-toast">{toast}</div>}
      </div>

      {modal && (
        <div className="portal-modal-backdrop" onClick={() => closeModal()} role="presentation">
          <div
            ref={modalRef}
            className={`portal-modal ${modal.schedule ? 'portal-modal-schedule' : ''}${modal.wide ? 'portal-modal-wide' : ''}${modal.danger ? ' is-danger' : ''}`}
            role="dialog"
            aria-modal="true"
            aria-labelledby="portal-modal-title"
            aria-describedby={modalError ? 'portal-modal-error' : undefined}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="portal-modal-title">{modal.title}</h3>
            {modal.desc && <p className="portal-modal-desc">{modal.desc}</p>}
            {modal.content}
            {modal.schedule && (
              <div className="portal-schedule-list" role="table" aria-label="برنامه هفتگی">
                {modal.schedule.map((row) => (
                  <div key={row.day} className="portal-schedule-col" role="column">
                    <strong className="portal-schedule-day">{row.day}</strong>
                    <div className="portal-schedule-items">
                      {row.items.map((item, i) => (
                        <div
                          key={i}
                          className={`portal-schedule-item ${item === 'کلاسی ندارید' ? 'is-off' : ''}`}
                        >
                          {item}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {modal.draftKey && modalDraftRestored && (
              <div className="portal-draft-note" role="status">
                <span>پیش‌نویس ذخیره‌شده بازیابی شد. می‌توانید ادامه دهید یا آن را پاک کنید.</span>
                <button type="button" className="portal-draft-clear" onClick={clearModalDraft}>پاک کردن پیش‌نویس</button>
              </div>
            )}
            {modal.draftKey && modalDraftAvailable && !modalDraftRestored && (
              <div className="portal-draft-note is-saved" role="status">
                پیش‌نویس به‌صورت خودکار ذخیره شد.
              </div>
            )}
            {Array.isArray(modal.fields) && modal.fields.length > 0 ? (
              <div className="portal-modal-fields">
                {modal.fields.map((f) => {
                  const fieldId = `portal-field-${f.name}`
                  const errId = `${fieldId}-error`
                  const hintId = `${fieldId}-hint`
                  const error = modalFieldErrors[f.name]
                  const describedBy = [error ? errId : '', f.hint ? hintId : '', modalError ? 'portal-modal-error' : '']
                    .filter(Boolean)
                    .join(' ') || undefined
                  return (
                    <label key={f.name} className={`portal-modal-field${error ? ' has-error' : ''}`}>
                      <span>{f.label}{f.required !== false ? ' *' : ''}</span>
                      {f.type === 'textarea' ? (
                        <textarea
                          id={fieldId}
                          name={f.name}
                          value={formValues[f.name] ?? ''}
                          onChange={(e) => updateModalField(f, e.target.value)}
                          onBlur={() => touchModalField(f)}
                          placeholder={f.placeholder || f.label}
                          rows={f.rows || 4}
                          aria-invalid={error ? 'true' : 'false'}
                          aria-describedby={describedBy}
                        />
                      ) : f.type === 'select' ? (
                        <select
                          id={fieldId}
                          name={f.name}
                          value={formValues[f.name] ?? ''}
                          onChange={(e) => updateModalField(f, e.target.value)}
                          onBlur={() => touchModalField(f)}
                          aria-invalid={error ? 'true' : 'false'}
                          aria-describedby={describedBy}
                        >
                          {(f.options || []).map((opt) => (
                            <option key={String(opt.value)} value={String(opt.value)}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <input
                          id={fieldId}
                          name={f.name}
                          type={f.type || 'text'}
                          value={formValues[f.name] ?? ''}
                          onChange={(e) => updateModalField(f, e.target.value)}
                          onBlur={() => touchModalField(f)}
                          placeholder={f.placeholder || f.label}
                          autoComplete={f.type === 'password' ? 'new-password' : undefined}
                          aria-invalid={error ? 'true' : 'false'}
                          aria-describedby={describedBy}
                        />
                      )}
                      {f.hint && !error && (
                        <small id={hintId} className="portal-field-hint">{f.hint}</small>
                      )}
                      {error && (
                        <small id={errId} className="portal-field-error" role="alert">{error}</small>
                      )}
                    </label>
                  )
                })}
              </div>
            ) : modal.field ? (
              <label className="portal-modal-field">
                <span>{modal.field}</span>
                <input
                  type="text"
                  name="__single"
                  value={inputValue}
                  onChange={(e) => { setInputValue(e.target.value); if (modalError) setModalError('') }}
                  placeholder={modal.field}
                  aria-invalid={!!modalError}
                  aria-describedby={modalError ? 'portal-modal-error' : undefined}
                />
              </label>
            ) : null}
            {modal.homeworkId && (() => {
              const hw = studentHomework.find((item) => item.id === modal.homeworkId)
              const attachments = Array.isArray(hw?.attachments) ? hw.attachments : []
              if (!attachments.length && !modal.files) return null
              return (
                <div className="portal-upload-box">
                  {attachments.length > 0 && (
                    <div className="portal-upload-existing">
                      <span className="portal-upload-label">فایل‌های بارگذاری‌شده</span>
                      <div className="portal-file-list">
                        {attachments.map((file) => (
                          <div key={file.id} className="portal-file-chip is-existing">
                            <a href={file.url} target="_blank" rel="noreferrer" title={`مشاهده ${file.name}`}>
                              <Icon name={fileIconName(file.mime)} size={16} />
                              <span>{file.name}</span>
                              <small>{formatBytesFa(file.size)}</small>
                            </a>
                            {modal.files && modal.onRemoveAttachment && (
                              <button
                                type="button"
                                className="portal-file-remove"
                                onClick={() => { void modal.onRemoveAttachment(file) }}
                                aria-label={`حذف فایل ${file.name}`}
                                title="حذف فایل"
                              >
                                <Icon name="trash" size={15} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {modal.files && (
                    <div className="portal-upload-picker">
                      <label htmlFor="portal-homework-files" className="portal-upload-label">افزودن فایل (PDF یا تصویر)</label>
                      <input
                        id="portal-homework-files"
                        type="file"
                        multiple
                        accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                        onChange={handleModalFilePick}
                      />
                      <small className="portal-field-hint">حداکثر ۵ فایل؛ هر فایل تا ۱۰ مگابایت • فرمت‌های مجاز: PDF، JPG، PNG، WebP</small>
                      {modalFiles.length > 0 && (
                        <ul className="portal-upload-selected">
                          {modalFiles.map((file, index) => (
                            <li key={`${file.name}-${file.lastModified}-${index}`}>
                              <Icon name={fileIconName(file.type)} size={16} />
                              <span>{file.name}</span>
                              <small>{formatBytesFa(file.size)}</small>
                              <button
                                type="button"
                                className="portal-file-remove"
                                onClick={() => setModalFiles((prev) => prev.filter((_, i) => i !== index))}
                                aria-label={`حذف فایل ${file.name} از انتخاب`}
                                title="حذف از انتخاب"
                              >
                                <Icon name="close" size={14} />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              )
            })()}
            {modalError && <p id="portal-modal-error" className="portal-modal-error" role="alert">{modalError}</p>}
            <div className="portal-modal-actions">
              <button
                type="button"
                className={`btn ${modal.danger ? 'btn-danger' : 'btn-primary'}`}
                onClick={confirmModal}
                disabled={modalSubmitting}
                aria-busy={modalSubmitting ? 'true' : undefined}
                title={modal.actionTitle || modal.action}
              >
                {modalSubmitting ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    در حال انجام...
                  </>
                ) : (
                  modal.action || 'تأیید'
                )}
              </button>
              <button type="button" className="btn btn-secondary" onClick={() => closeModal()} disabled={modalSubmitting} title={modal.cancelAction || 'انصراف'}>{modal.cancelAction || 'انصراف'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
