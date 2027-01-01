import { useEffect, useRef } from 'react'
import ThemeToggle from './ThemeToggle'
import BrandMark from './BrandMark'
import Icon from './Icon'

export default function StaffAccess({ onAdminSelect, onTeacherSelect, onParentSelect, onBack }) {
  const adminBtnRef = useRef(null)
  const teacherBtnRef = useRef(null)

  useEffect(() => {
    adminBtnRef.current?.focus()
  }, [])

  const onOptionKeyDown = (e, current) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const next = current === 'admin' ? teacherBtnRef.current : adminBtnRef.current
      next?.focus()
      return
    }
    // Enter/Space on focused button works natively; no extra handling needed.
  }

  return (
    <div className="login-page staff-access-page">
      <a href="#staff-access-main" className="skip-link">پرش به انتخاب نوع ورود</a>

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
            <button type="button" className="btn btn-secondary login-back-btn" onClick={onBack} aria-label="بازگشت به سایت" title="بازگشت به سایت">
              <Icon name="arrowLeft" size={17} />
              <span className="login-back-text">بازگشت به سایت</span>
            </button>
          </div>
        </div>
      </header>

      <main id="staff-access-main" className="login-main">
        <div className="container staff-access-layout">
          <div className="section-head staff-access-head">
            <span className="eyebrow"><Icon name="users" size={15} />ورود کارکنان مدرسه</span>
            <h1>ورود مدیر یا دبیر</h1>
            <p>نقش خود را انتخاب کنید تا وارد پنل مربوطه شوید. هر نقش دسترسی‌ها و امکانات اختصاصی خود را دارد.</p>
          </div>

          <div className="staff-access-grid" role="group" aria-label="انتخاب نقش ورود">
            <article className="card staff-access-card staff-access-card--admin">
              <div className="staff-access-top">
                <div className="staff-access-icon" aria-hidden="true"><Icon name="settings" size={26} /></div>
                <span className="staff-access-tag">مدیریت</span>
              </div>
              <div className="staff-access-body">
                <h2>ورود مدیر</h2>
                <p>مدیریت دانش‌آموزان، کلاس‌ها، گزارش‌ها، اعلان‌ها و تنظیمات سامانه از یک پنل متمرکز.</p>
                <ul className="staff-access-list">
                  <li>مدیریت کاربران و نقش‌ها</li>
                  <li>کنترل کلاس‌ها و گزارش‌ها</li>
                  <li>ارسال اعلان و نظارت بر سامانه</li>
                </ul>
              </div>
              <button
                ref={adminBtnRef}
                type="button"
                className="btn btn-primary staff-access-btn"
                onClick={onAdminSelect}
                onKeyDown={(e) => onOptionKeyDown(e, 'admin')}
              >
                <span>ادامه به عنوان مدیر</span>
                <Icon name="arrowLeft" size={18} />
              </button>
            </article>

            <article className="card staff-access-card staff-access-card--teacher">
              <div className="staff-access-top">
                <div className="staff-access-icon teacher" aria-hidden="true"><Icon name="presentation" size={26} /></div>
                <span className="staff-access-tag">آموزش</span>
              </div>
              <div className="staff-access-body">
                <h2>ورود دبیر</h2>
                <p>ثبت حضور و غیاب، نمرات، تکالیف و ارتباط آموزشی با دانش‌آموزان و مدیر مدرسه.</p>
                <ul className="staff-access-list">
                  <li>ثبت حضور و غیاب و نمرات</li>
                  <li>مدیریت تکالیف و محتوای درسی</li>
                  <li>پیگیری کلاس‌ها و گزارش عملکرد</li>
                </ul>
              </div>
              <button
                ref={teacherBtnRef}
                type="button"
                className="btn btn-primary staff-access-btn"
                onClick={onTeacherSelect}
                onKeyDown={(e) => onOptionKeyDown(e, 'teacher')}
              >
                <span>ادامه به عنوان دبیر</span>
                <Icon name="arrowLeft" size={18} />
              </button>
            </article>
          </div>

          <div className="staff-access-note card staff-access-note-row">
            <span className="staff-access-note-icon" aria-hidden="true"><Icon name="graduationCap" size={19} /></span>
            <span><strong>دانش‌آموز هستید؟</strong> از صفحه اصلی گزینه «ورود به حساب دانش‌آموز» را انتخاب کنید.</span>
            {onParentSelect && (
              <button type="button" className="btn btn-secondary staff-access-parent-btn" onClick={onParentSelect}>
                <Icon name="user" size={17} />
                <span>ورود اولیا</span>
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}
