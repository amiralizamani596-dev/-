import { useState } from 'react'
import { signIn, signUp } from '../services/session'
import { isMockMode } from '../config/app'
import ThemeToggle from './ThemeToggle'
import BrandMark from './BrandMark'
import Icon from './Icon'

function getPasswordStrength(password) {
  if (!password) return { score: 0, label: '' }
  let score = 1
  if (password.length >= 8) score += 1
  if (/\p{L}/u.test(password) && /\p{N}/u.test(password)) score += 1
  return { score, label: score === 1 ? 'ضعیف' : score === 2 ? 'متوسط' : 'قوی' }
}

function validateSignupPassword(password, username = '') {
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

export default function LoginPage({
  onSuccess,
  onBack,
  role = 'student',
  eyebrow = 'حساب کاربری دانش‌آموز',
  title = 'ورود به پنل دانش‌آموز',
  description = 'برای دیدن برنامه کلاسی، تکالیف، نمرات و اعلان‌ها وارد حساب خود شوید.',
  submitLabel = 'ورود به حساب',
  sideBadge = 'دسترسی سریع و امن',
  sideTitle = 'همه امکانات دانش‌آموز در یک پنل',
  sideItems = [
    'مشاهده برنامه هفتگی و کلاس‌ها',
    'پیگیری تکالیف و وضعیت تحویل',
    'دسترسی به نمرات و کارنامه',
    'دریافت اعلان‌ها و پیام‌های مدرسه',
  ],
  sideStats = [
    { value: '۷/۲۴', label: 'دسترسی آنلاین' },
    { value: 'یکپارچه', label: 'اطلاعات تحصیلی' },
  ],
  footnote = 'در صورت فراموشی اطلاعات ورود، با مسئول مدرسه یا پشتیبانی تماس بگیرید.',
  backLabel = 'بازگشت به سایت',
}) {
  const [mode, setMode] = useState('signin') // 'signin' | 'signup'
  const [username, setUsername] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [touched, setTouched] = useState({})
  const [fieldErrors, setFieldErrors] = useState({})

  const isSignup = mode === 'signup'
  // Public self-registration is only available for student accounts.
  const canSignup = !isMockMode && role === 'student'
  const passwordStrength = getPasswordStrength(password)

  const validateField = (name, value, signup = isSignup) => {
    if (name === 'username') {
      const u = typeof value === 'string' ? value.trim() : ''
      if (!u) return 'نام کاربری را وارد کنید.'
      if (signup) {
        if ([...u].length < 3) return 'نام کاربری باید حداقل ۳ نویسه باشد.'
        if ([...u].length > 32) return 'نام کاربری نباید بیشتر از ۳۲ نویسه باشد.'
        if (/\s/.test(u)) return 'نام کاربری نباید فاصله داشته باشد.'
        if (!/^[\p{L}\p{N}._-]+$/u.test(u)) {
          return 'نام کاربری فقط می‌تواند شامل حرف، عدد و نویسه‌های . _ - باشد.'
        }
      }
      return ''
    }
    if (name === 'password') {
      const p = typeof value === 'string' ? value : ''
      if (!p) return 'رمز عبور را وارد کنید.'
      if (signup) return validateSignupPassword(p, username)
      return ''
    }
    return ''
  }

  const switchMode = (next) => {
    if (next === mode) return
    setMode(next)
    setError('')
    setPassword('')
    setTouched({})
    setFieldErrors({})
    setShowPassword(false)
  }

  const handleChange = (name, value) => {
    if (name === 'username') setUsername(value)
    else setPassword(value)
    if (error) setError('')
    if (touched[name]) {
      setFieldErrors((prev) => ({ ...prev, [name]: validateField(name, value) }))
    } else if (fieldErrors[name] && !validateField(name, value)) {
      setFieldErrors((prev) => ({ ...prev, [name]: '' }))
    }
  }

  const handleBlur = (name) => {
    setTouched((prev) => ({ ...prev, [name]: true }))
    const value = name === 'username' ? username : password
    setFieldErrors((prev) => ({ ...prev, [name]: validateField(name, value) }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    const errors = {
      username: validateField('username', username),
      password: validateField('password', password),
    }
    setTouched({ username: true, password: true })
    setFieldErrors(errors)

    if (errors.username || errors.password) {
      const form = e.currentTarget
      if (errors.username) form.elements.namedItem('username')?.focus()
      else if (errors.password) form.elements.namedItem('password')?.focus()
      return
    }

    const u = username.trim()
    const p = password

    setSubmitting(true)
    try {
      const result = isSignup
        ? await signUp(role, u, p, displayName.trim())
        : await signIn(role, u, p)

      if (result?.ok) {
        onSuccess?.(result)
      } else if (result?.reason === 'invalid_credentials') {
        setError('نام کاربری یا رمز عبور نادرست است.')
      } else if (result?.reason === 'too_many_attempts') {
        setError(result.message || 'تعداد تلاش‌های ناموفق بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.')
      } else if (result?.reason === 'account_disabled') {
        setError(result.message || 'حساب کاربری شما غیرفعال شده است. با مدیر مدرسه تماس بگیرید.')
      } else if (result?.reason === 'username_taken') {
        setError('این نام کاربری قبلاً ثبت شده است. نام دیگری انتخاب کنید.')
      } else if (result?.reason === 'username_too_short' || result?.reason === 'username_too_long') {
        const msg = result.message || 'نام کاربری نامعتبر است.'
        setFieldErrors((prev) => ({ ...prev, username: msg }))
        setError(msg)
      } else if (result?.reason === 'password_too_short') {
        const msg = result.message || 'رمز عبور باید حداقل ۸ نویسه باشد.'
        setFieldErrors((prev) => ({ ...prev, password: msg }))
        setError(msg)
      } else if (result?.reason === 'password_weak' || result?.reason === 'password_too_long') {
        const msg = result.message || 'رمز عبور نامعتبر است.'
        setFieldErrors((prev) => ({ ...prev, password: msg }))
        setError(msg)
      } else if (result?.reason === 'invalid_username') {
        const msg = result.message || 'نام کاربری نامعتبر است.'
        setFieldErrors((prev) => ({ ...prev, username: msg }))
        setError(msg)
      } else if (result?.message) {
        setError(result.message)
      } else {
        setError(isSignup ? 'ثبت‌نام انجام نشد. لطفاً دوباره تلاش کنید.' : 'ورود انجام نشد. لطفاً دوباره تلاش کنید.')
      }
    } catch {
      setError(isSignup ? 'خطا در ثبت‌نام. لطفاً دوباره تلاش کنید.' : 'خطا در ورود. لطفاً دوباره تلاش کنید.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="login-page">
      <a href="#login-main" className="skip-link">پرش به فرم ورود</a>

      <header className="login-topbar">
        <div className="container login-topbar-inner">
          <button type="button" className="brand login-brand" onClick={onBack} title="بازگشت به صفحه اصلی">
            <span className="brand-mark" aria-hidden="true"><BrandMark size={42} /></span>
            <span className="brand-text">
              <strong>مدرسه‌یار</strong>
              <small>سامانه هوشمند مدیریت مدرسه</small>
            </span>
          </button>
          <div className="login-topbar-actions">
            <ThemeToggle />
            <button type="button" className="btn btn-secondary login-back-btn" onClick={onBack} aria-label={backLabel} title={backLabel}>
              <Icon name="arrowLeft" size={17} />
              <span className="login-back-text">{backLabel}</span>
            </button>
          </div>
        </div>
      </header>

      <main id="login-main" className="login-main">
        <div className="container login-layout">
          <section className="login-card card" aria-labelledby="login-title">
            <div className="login-card-head">
              <span className="eyebrow">{eyebrow}</span>
              <h1 id="login-title">{title}</h1>
              <p>{description}</p>
            </div>

            <form className="login-form" onSubmit={handleSubmit} noValidate aria-busy={submitting ? 'true' : undefined}>
              {canSignup && (
                <div className="login-tabs" role="tablist" aria-label="ورود یا ثبت‌نام">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!isSignup}
                    className={`login-tab${!isSignup ? ' is-active' : ''}`}
                    onClick={() => switchMode('signin')}
                  >
                    ورود
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={isSignup}
                    className={`login-tab${isSignup ? ' is-active' : ''}`}
                    onClick={() => switchMode('signup')}
                  >
                    ثبت‌نام
                  </button>
                </div>
              )}

              {isSignup && (
                <label className="login-field">
                  <span>نام نمایشی (اختیاری)</span>
                  <input
                    type="text"
                    name="displayName"
                    autoComplete="name"
                    inputMode="text"
                    placeholder="مثلاً علی رضایی"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                  />
                </label>
              )}

              <label className="login-field">
                <span>نام کاربری</span>
                <input
                  type="text"
                  name="username"
                  autoComplete="username"
                  inputMode="text"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck="false"
                  placeholder="نام کاربری خود را وارد کنید"
                  value={username}
                  onChange={(e) => handleChange('username', e.target.value)}
                  onBlur={() => handleBlur('username')}
                  autoFocus
                  aria-invalid={fieldErrors.username ? 'true' : 'false'}
                  aria-describedby={fieldErrors.username ? 'login-username-error' : undefined}
                />
                {fieldErrors.username && (
                  <small id="login-username-error" className="login-field-error">{fieldErrors.username}</small>
                )}
              </label>

              <label className="login-field">
                <span>رمز عبور</span>
                <div className="login-password-wrap">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    name="password"
                    autoComplete={isSignup ? 'new-password' : 'current-password'}
                    placeholder={isSignup ? 'یک رمز بسازید (حداقل ۸ نویسه شامل حرف و عدد)' : 'رمز عبور خود را وارد کنید'}
                    value={password}
                    onChange={(e) => handleChange('password', e.target.value)}
                    onBlur={() => handleBlur('password')}
                    aria-invalid={fieldErrors.password ? 'true' : 'false'}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                  />
                  <button
                    type="button"
                    className="login-toggle-pass"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                    aria-pressed={showPassword}
                    title={showPassword ? 'پنهان کردن رمز عبور' : 'نمایش رمز عبور'}
                  >
                    <Icon name={showPassword ? 'eyeOff' : 'eye'} size={18} />
                  </button>
                </div>
                {fieldErrors.password && (
                  <small id="login-password-error" className="login-field-error">{fieldErrors.password}</small>
                )}
                {isSignup && (
                  <div className="login-strength">
                    <div className="login-strength-bars" aria-hidden="true">
                      {[1, 2, 3].map((n) => (
                        <span key={n} className={n <= passwordStrength.score ? `is-on s${passwordStrength.score}` : ''} />
                      ))}
                    </div>
                    <small>{password ? `قدرت رمز: ${passwordStrength.label}` : 'حداقل ۸ نویسه، شامل حرف و عدد.'}</small>
                  </div>
                )}
              </label>

              {error && (
                <div className="login-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary login-submit"
                disabled={submitting}
                aria-busy={submitting ? 'true' : undefined}
              >
                {submitting ? (
                  <>
                    <span className="spinner" aria-hidden="true" />
                    {isSignup ? 'در حال ساخت حساب...' : 'در حال بررسی...'}
                  </>
                ) : (
                  <>
                    <span>{isSignup ? 'ساخت حساب' : submitLabel}</span>
                    <Icon name="arrowLeft" size={18} />
                  </>
                )}
              </button>
            </form>

            <div className="login-card-foot">
              <p className="muted">
                {isSignup
                  ? 'با ساخت حساب، رمز عبور شما به‌صورت امن (هش bcrypt) در سرور ذخیره می‌شود.'
                  : footnote}
              </p>
            </div>
          </section>

          <aside className="login-side" aria-hidden="true">
            <div className="login-side-card">
              <div className="login-side-brand">
                <BrandMark size={34} />
                <span>مدرسه‌یار</span>
              </div>
              <div className="login-side-badge">{sideBadge}</div>
              <h2>{sideTitle}</h2>
              <ul className="login-side-list">
                {sideItems.map((item) => (
                  <li key={item}><span className="login-side-check"><Icon name="check" size={14} strokeWidth={2.6} /></span><span>{item}</span></li>
                ))}
              </ul>
              <div className="login-side-stats">
                {sideStats.map((s) => (
                  <div key={s.label}>
                    <strong>{s.value}</strong>
                    <span>{s.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
    </div>
  )
}
