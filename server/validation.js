// Shared input validation rules for auth, admin and portal mutations.
// Keep these rules in sync with the frontend forms (LoginPage / StudentPortal).

export const PASSWORD_MIN_LENGTH = 8
export const PASSWORD_MAX_BYTES = 72 // bcrypt only uses the first 72 bytes
export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 32

const USERNAME_PATTERN = /^[\p{L}\p{N}._-]+$/u
const PHONE_PATTERN = /^[0-9۰-۹٠-٩+\-() ]{7,20}$/

function hasControlChars(text) {
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    if (code < 32 && code !== 9 && code !== 10 && code !== 13) return true
    if (code === 127) return true
  }
  return false
}

// Very common/leaked passwords that would be tried first by bots.
const COMMON_PASSWORDS = new Set([
  '12345678',
  '123456789',
  '1234567890',
  'password',
  'password1',
  'password123',
  'passw0rd',
  'qwerty123',
  'qwertyui',
  'abc12345',
  'abcd1234',
  'admin123',
  'admin1234',
  'iloveyou',
  'welcome1',
  'letmein1',
  'changeme',
  '11111111',
  '00000000',
  '12341234',
  'a1234567',
  '1q2w3e4r',
])

function faNum(value) {
  return String(value).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)])
}

export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

export function validateUsername(username) {
  if (typeof username !== 'string') {
    return { ok: false, reason: 'invalid_payload', message: 'نام کاربری نامعتبر است.' }
  }
  const value = username.trim()
  if (!value) {
    return { ok: false, reason: 'invalid_payload', message: 'نام کاربری الزامی است.' }
  }
  const length = [...value].length
  if (length < USERNAME_MIN_LENGTH) {
    return {
      ok: false,
      reason: 'username_too_short',
      message: `نام کاربری باید حداقل ${faNum(USERNAME_MIN_LENGTH)} نویسه باشد.`,
    }
  }
  if (length > USERNAME_MAX_LENGTH) {
    return {
      ok: false,
      reason: 'username_too_long',
      message: `نام کاربری نباید بیشتر از ${faNum(USERNAME_MAX_LENGTH)} نویسه باشد.`,
    }
  }
  if (/\s/.test(value)) {
    return { ok: false, reason: 'invalid_username', message: 'نام کاربری نباید فاصله داشته باشد.' }
  }
  if (!USERNAME_PATTERN.test(value)) {
    return {
      ok: false,
      reason: 'invalid_username',
      message: 'نام کاربری فقط می‌تواند شامل حرف، عدد و نویسه‌های . _ - باشد.',
    }
  }
  return { ok: true, value }
}

export function validatePassword(password, { username = '' } = {}) {
  if (typeof password !== 'string' || !password) {
    return { ok: false, reason: 'password_too_short', message: 'رمز عبور را وارد کنید.' }
  }
  if (password.length < PASSWORD_MIN_LENGTH) {
    return {
      ok: false,
      reason: 'password_too_short',
      message: `رمز عبور باید حداقل ${faNum(PASSWORD_MIN_LENGTH)} نویسه باشد.`,
    }
  }
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    return { ok: false, reason: 'password_too_long', message: 'رمز عبور بیش از حد طولانی است.' }
  }
  if (!/\p{L}/u.test(password) || !/\p{N}/u.test(password)) {
    return {
      ok: false,
      reason: 'password_weak',
      message: 'رمز عبور باید حداقل یک حرف و یک عدد داشته باشد.',
    }
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return {
      ok: false,
      reason: 'password_weak',
      message: 'این رمز عبور خیلی رایج و ساده است؛ رمز دیگری انتخاب کنید.',
    }
  }
  if (username && password.toLowerCase() === String(username).trim().toLowerCase()) {
    return {
      ok: false,
      reason: 'password_weak',
      message: 'رمز عبور نباید با نام کاربری یکسان باشد.',
    }
  }
  return { ok: true }
}

export function validateText(value, { label = 'مقدار', min = 1, max = 255, required = true } = {}) {
  if (value === undefined || value === null) {
    if (!required) return { ok: true, value: '' }
    return { ok: false, reason: 'invalid_payload', message: `${label} الزامی است.` }
  }
  if (typeof value !== 'string') {
    return { ok: false, reason: 'invalid_payload', message: `${label} نامعتبر است.` }
  }
  const text = value.trim()
  if (!text) {
    if (!required) return { ok: true, value: '' }
    return { ok: false, reason: 'invalid_payload', message: `${label} الزامی است.` }
  }
  if (hasControlChars(text)) {
    return { ok: false, reason: 'invalid_payload', message: `${label} شامل نویسه‌های نامعتبر است.` }
  }
  const length = [...text].length
  if (length < min) {
    return {
      ok: false,
      reason: 'invalid_payload',
      message: `${label} باید حداقل ${faNum(min)} نویسه باشد.`,
    }
  }
  if (length > max) {
    return {
      ok: false,
      reason: 'invalid_payload',
      message: `${label} نباید بیشتر از ${faNum(max)} نویسه باشد.`,
    }
  }
  return { ok: true, value: text }
}

// Phone/contact is optional. Empty values and the legacy '—' placeholder mean "not set".
export function validatePhone(value, { label = 'شماره تماس', required = false } = {}) {
  if (value === undefined || value === null) {
    if (!required) return { ok: true, value: '' }
    return { ok: false, reason: 'invalid_payload', message: `${label} الزامی است.` }
  }
  if (typeof value !== 'string') {
    return { ok: false, reason: 'invalid_payload', message: `${label} نامعتبر است.` }
  }
  const text = value.trim()
  if (!text || text === '—' || text === '-') {
    if (!required) return { ok: true, value: '' }
    return { ok: false, reason: 'invalid_payload', message: `${label} الزامی است.` }
  }
  if (!PHONE_PATTERN.test(text)) {
    return {
      ok: false,
      reason: 'invalid_payload',
      message: `${label} نامعتبر است؛ فقط عدد و نشانه‌های + - ( ) مجاز است.`,
    }
  }
  return { ok: true, value: text }
}

export function validateBoolean(value, { label = 'مقدار' } = {}) {
  if (typeof value !== 'boolean') {
    return { ok: false, reason: 'invalid_payload', message: `${label} نامعتبر است.` }
  }
  return { ok: true, value }
}
