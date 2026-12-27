import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import multer from 'multer'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Uploaded homework files live next to the SQLite database by default so the
// existing backup/ops workflow (and .gitignore rules for server/data) covers them.
export const UPLOAD_DIR = process.env.UPLOAD_DIR
  ? path.resolve(process.env.UPLOAD_DIR)
  : path.join(__dirname, 'data', 'uploads')

fs.mkdirSync(UPLOAD_DIR, { recursive: true })

export const MAX_HOMEWORK_FILES = 5
export const MAX_HOMEWORK_FILE_SIZE = 10 * 1024 * 1024 // 10 MB per file

export const ALLOWED_HOMEWORK_MIMES = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']

const MIME_EXT = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
}

// Multer keeps uploaded files in memory; the store validates the real bytes and
// only then writes them to disk, so rejected uploads never leave stray files.
export const homeworkUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_HOMEWORK_FILE_SIZE,
    files: MAX_HOMEWORK_FILES,
    fields: 10,
    fieldSize: 20 * 1024,
  },
}).array('files', MAX_HOMEWORK_FILES)

// Detect the real file type from its magic bytes instead of trusting the
// browser-provided MIME type or extension.
export function detectAllowedMime(buffer) {
  if (!buffer || !buffer.length) return null
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-') {
    return 'application/pdf'
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'image/png'
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'image/jpeg'
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
    buffer.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp'
  }
  return null
}

// Busboy decodes multipart filenames as latin1; browsers send UTF-8 bytes.
// Convert back so Persian file names stay readable in the UI.
export function decodeOriginalName(name) {
  const raw = String(name || '').trim()
  if (!raw) return 'file'
  let result = raw
  if (/[\u0080-\u00ff]/.test(raw) && !/[\u0600-\u06ff]/.test(raw)) {
    try {
      const decoded = Buffer.from(raw, 'latin1').toString('utf8')
      if (!decoded.includes('\ufffd')) result = decoded
    } catch {
      result = raw
    }
  }
  result = [...result]
    .filter((ch) => {
      const code = ch.charCodeAt(0)
      return code >= 32 && code !== 127
    })
    .join('')
    .replace(/[\\/]/g, '-')
    .trim()
  if (!result) result = 'file'
  const chars = [...result]
  if (chars.length > 160) {
    const extIndex = result.lastIndexOf('.')
    const ext = extIndex > 0 && result.length - extIndex <= 10 ? result.slice(extIndex) : ''
    result = `${chars.slice(0, 160 - ext.length).join('')}${ext}`
  }
  return result
}

export function saveHomeworkBuffer(buffer, mime) {
  const ext = MIME_EXT[mime]
  if (!ext) throw new Error('unsupported_file_type')
  const storedName = `${crypto.randomBytes(16).toString('hex')}${ext}`
  fs.writeFileSync(path.join(UPLOAD_DIR, storedName), buffer)
  return { storedName, size: buffer.length }
}

export function deleteStoredFile(storedName) {
  const safe = path.basename(String(storedName || ''))
  if (!safe || safe === '.' || safe === '..') return
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, safe))
  } catch {
    // Missing/already deleted files are fine.
  }
}

export function isUploadError(err) {
  return Boolean(err && typeof err.code === 'string' && err.code.startsWith('LIMIT_'))
}

export function uploadErrorMessage(err) {
  if (!err) return 'بارگذاری فایل ناموفق بود.'
  if (err.code === 'LIMIT_FILE_SIZE') {
    return `حجم هر فایل نباید بیشتر از ${Math.round(MAX_HOMEWORK_FILE_SIZE / (1024 * 1024))} مگابایت باشد.`
  }
  if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
    return `حداکثر ${MAX_HOMEWORK_FILES} فایل برای هر تکلیف مجاز است.`
  }
  return 'بارگذاری فایل نامعتبر است.'
}
