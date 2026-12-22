import { useEffect, useRef, useState } from 'react'
import Icon from './Icon'

const guides = [
  {
    tag: 'ویژه دبیران',
    icon: 'presentation',
    title: 'ثبت حضور و نمره بعد از هر جلسه',
    desc: 'راهنمای کاربردی برای ثبت منظم حضور و غیاب، نمره‌ها و یادداشت‌های کلاسی تا پرونده هر دانش‌آموز همیشه به‌روز بماند.',
    steps: [
      'وارد پنل کاربری خود شوید و کلاس/درس مربوطه را از برنامه هفتگی انتخاب کنید.',
      'در همان روز، حضور، غیبت و تأخیر دانش‌آموزان را ثبت کنید تا گزارش‌ها دقیق بماند.',
      'نمرات فعالیت کلاسی یا آزمون را همراه با تاریخ و عنوان کوتاه وارد کنید.',
      'در صورت نیاز، یادداشت آموزشی یا مورد انضباطی مهم را در پرونده دانش‌آموز ثبت کنید.',
      'پیش از پایان هفته، موارد ناقص (غیبت بدون توضیح یا نمره ثبت‌نشده) را بررسی و تکمیل کنید.',
    ],
  },
  {
    tag: 'ویژه دانش‌آموزان',
    icon: 'graduationCap',
    title: 'پیگیری برنامه، تکالیف و وضعیت درسی',
    desc: 'با مرور روزانه برنامه و تکالیف، می‌توانید وضعیت تحصیلی خود را بدون عجله و فراموشی بهتر مدیریت کنید.',
    steps: [
      'از صفحه اصلی روی «ورود به حساب دانش‌آموز» کلیک کنید و وارد پنل خود شوید.',
      'برنامه هفتگی را بررسی کنید تا زمان کلاس‌ها، امتحانات و تکالیف پیشِ رو را بدانید.',
      'بخش تکالیف را به‌صورت منظم چک کنید و موعد تحویل هر مورد را یادداشت کنید.',
      'کارنامه و نمرات ثبت‌شده را مرور کنید تا نقاط قوت و درس‌های نیازمند تمرین را بشناسید.',
      'اعلان‌ها و پیام‌های مدرسه را روزانه بررسی کنید تا از تغییرات برنامه یا اطلاعیه‌ها جا نمانید.',
    ],
  },
  {
    tag: 'ویژه مدیران',
    icon: 'settings',
    title: 'راه‌اندازی مدرسه در یک روز',
    desc: 'ساختار مدرسه را تعریف کنید، کلاس‌ها و کاربران را اضافه کنید، دسترسی‌ها را تنظیم کنید و برای سال تحصیلی آماده شوید.',
    steps: [
      'از صفحه اصلی روی «ورود مدیر یا دبیر» کلیک کنید و نقش مدیر را انتخاب کنید.',
      'اطلاعات پایه مدرسه، پایه‌ها و کلاس‌ها را تعریف کنید.',
      'حساب دبیران و دانش‌آموزان را ایجاد و به کلاس‌ها اختصاص دهید.',
      'نقش‌ها و سطح دسترسی‌ها را بررسی و تنظیم کنید.',
      'برنامه کلاسی و اطلاعیه آغاز سال را ثبت و برای کاربران اعلام کنید.',
    ],
  },
]

export default function Guides() {
  const [active, setActive] = useState(null)
  const dialogRef = useRef(null)
  const lastTriggerRef = useRef(null)

  useEffect(() => {
    if (!active) return undefined
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setActive(null)
    }
    window.addEventListener('keydown', onKeyDown)
    dialogRef.current?.focus()
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKeyDown)
      lastTriggerRef.current?.focus?.()
    }
  }, [active])

  const openGuide = (guide, e) => {
    lastTriggerRef.current = e?.currentTarget || null
    setActive(guide)
  }

  return (
    <section id="guides" className="section alt">
      <div className="container">
        <div className="section-head center" data-reveal>
          <span className="eyebrow"><Icon name="bookOpen" size={15} />راهنما</span>
          <h2>راهنمای شروع و استفاده</h2>
          <p>راهنماهای گام‌به‌گام برای هر نقش، تا سریع و بدون سردرگمی شروع کنید.</p>
        </div>
        <div className="grid guides-grid">
          {guides.map((g) => (
            <article key={g.title} className="card guide-card" data-reveal>
              <span className="guide-head">
                <span className="guide-icon" aria-hidden="true"><Icon name={g.icon} size={20} /></span>
                <span className="guide-tag">{g.tag}</span>
              </span>
              <h3>{g.title}</h3>
              <p>{g.desc}</p>
              <button
                type="button"
                className="guide-link guide-btn"
                onClick={(e) => openGuide(g, e)}
                title={`نمایش مراحل راهنمای ${g.tag}`}
              >
                <span>مشاهده راهنمای گام‌به‌گام</span>
                <Icon name="arrowLeft" size={16} />
              </button>
            </article>
          ))}
        </div>
      </div>

      {active && (
        <div className="guide-modal-backdrop" onClick={() => setActive(null)} role="presentation">
          <div
            ref={dialogRef}
            className="guide-modal card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="guide-modal-title"
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="guide-modal-head">
              <span className="guide-head">
                <span className="guide-icon" aria-hidden="true"><Icon name={active.icon} size={20} /></span>
                <span className="guide-tag">{active.tag}</span>
              </span>
              <button type="button" className="guide-modal-close" onClick={() => setActive(null)} aria-label="بستن راهنما">
                <Icon name="close" size={18} strokeWidth={2.2} />
              </button>
            </div>
            <h3 id="guide-modal-title">{active.title}</h3>
            <p className="muted" style={{ margin: '0 0 .75rem' }}>{active.desc}</p>
            <ol className="guide-steps">
              {active.steps.map((s, i) => (
                <li key={i}><span>{s}</span></li>
              ))}
            </ol>
            <div className="guide-modal-actions">
              <button type="button" className="btn btn-primary" onClick={() => setActive(null)}>متوجه شدم و بستن</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
