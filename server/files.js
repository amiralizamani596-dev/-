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

// Direct chat media: photos and short videos.
export const MAX_CHAT_IMAGE_SIZE = 10 * 1024 * 1024 // 10 MB per image
export const MAX_CHAT_MEDIA_SIZE = 50 * 1024 * 1024 // 50 MB per video
export const ALLOWED_CHAT_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
export const ALLOWED_CHAT_VIDEO_MIMES = ['video/mp4', 'video/webm', 'video/quicktime']

const MIME_EXT = {
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
  'video/mp4': '.mp4',
  'video/webm': '.webm',
  'video/quicktime': '.mov',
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

const chatMulter = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_CHAT_MEDIA_SIZE,
    files: 1,
    fields: 5,
    fieldSize: 20 * 1024,
  },
}).single('file')

// Wrapper adds upload context so the shared error handler can show a chat-specific
// message (one file per message, 50 MB video limit) instead of homework wording.
export function chatUpload(req, res, next) {
  chatMulter(req, res, (err) => {
    if (err && typeof err === 'object') err.uploadContext = 'chat'
    next(err)
  })
}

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

const MP4_BRANDS = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'dash',
  'f4v ',
  'mmp4',
  'MSNV',
  'NDAS',
])

// Allowed chat media: images (JPEG/PNG/WebP/GIF) and videos (MP4/WebM/MOV).
// The real type is detected from magic bytes; PDFs and other files are rejected.
export function detectChatMediaMime(buffer) {
  if (!buffer || !buffer.length) return null
  if (buffer.length >= 6) {
    const head = buffer.subarray(0, 6).toString('latin1')
    if (head === 'GIF87a' || head === 'GIF89a') return 'image/gif'
  }
  const imageMime = detectAllowedMime(buffer)
  if (imageMime && imageMime !== 'application/pdf') return imageMime

  // ISO Base Media File Format (MP4 / MOV): 'ftyp' box at bytes 4..8.
  if (buffer.length >= 12 && buffer.subarray(4, 8).toString('latin1') === 'ftyp') {
    const brand = buffer.subarray(8, 12).toString('latin1')
    if (brand === 'qt  ') return 'video/quicktime'
    if (MP4_BRANDS.has(brand)) return 'video/mp4'
    // Some encoders advertise the real brand only in the compatible-brands list.
    if (buffer.length >= 16) {
      const compat = buffer.subarray(12, Math.min(buffer.length, 44)).toString('latin1')
      if (compat.includes('qt  ')) return 'video/quicktime'
      for (const candidate of MP4_BRANDS) {
        if (compat.includes(candidate)) return 'video/mp4'
      }
    }
    return null
  }

  // WebM / Matroska EBML header.
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return 'video/webm'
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

function saveBufferToUploads(buffer, mime) {
  const ext = MIME_EXT[mime]
  if (!ext) throw new Error('unsupported_file_type')
  const storedName = `${crypto.randomBytes(16).toString('hex')}${ext}`
  fs.writeFileSync(path.join(UPLOAD_DIR, storedName), buffer)
  return { storedName, size: buffer.length }
}

export function saveHomeworkBuffer(buffer, mime) {
  return saveBufferToUploads(buffer, mime)
}

export function saveChatBuffer(buffer, mime) {
  return saveBufferToUploads(buffer, mime)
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
  const isChat = err.uploadContext === 'chat'
  if (err.code === 'LIMIT_FILE_SIZE') {
    const limitMb = isChat ? MAX_CHAT_MEDIA_SIZE : MAX_HOMEWORK_FILE_SIZE
    return `حجم فایل نباید بیشتر از ${Math.round(limitMb / (1024 * 1024))} مگابایت باشد.`
  }
  if (isChat) return 'ارسال فایل نامعتبر است؛ در هر پیام حداکثر یک عکس یا فیلم می‌توانید بفرستید.'
  if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
    return `حداکثر ${MAX_HOMEWORK_FILES} فایل برای هر تکلیف مجاز است.`
  }
  return 'بارگذاری فایل نامعتبر است.'
}
