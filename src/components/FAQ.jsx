import { useState } from 'react'
import Icon from './Icon'

const faqs = [
  { q: 'برای شروع چه چیزهایی لازم است؟', a: 'برای شروع، اطلاعات پایه مدرسه و نقش‌ها (مدیر، دبیر، دانش‌آموز و خانواده‌ها) تعریف می‌شود. بعد از راه‌اندازی اولیه، هر کاربر بر اساس دسترسی خودش از سامانه استفاده می‌کند.' },
  { q: 'سامانه برای چه نقش‌هایی طراحی شده؟', a: 'مدرسه‌یار برای مدیر، دبیر، دانش‌آموز و خانواده‌ها ساخته شده و هر نقش نمای اختصاصی خودش را با دسترسی مناسب می‌بیند.' },
  { q: 'اطلاعات مدرسه چطور نگهداری می‌شود؟', a: 'داده‌ها با رعایت امنیت و تفکیک دسترسی نگهداری می‌شوند و هر نقش فقط اطلاعات مرتبط با خودش را می‌بیند. پشتیبان‌گیری خودکار روزانه و پایش مستمر هم برای پایداری پیش‌بینی شده است.' },
  { q: 'اگر وسط سال تحصیلی شروع کنیم مشکلی پیش می‌آید؟', a: 'نه. در هر زمان از سال تحصیلی می‌توانید شروع کنید؛ اطلاعات فعلی را وارد کنید و ادامه کار را دیجیتال پیش ببرید.' },
  { q: 'گزارش‌گیری و پیگیری وضعیت ممکن است؟', a: 'بله. حضور و غیاب، نمرات، روند تحصیلی و وضعیت کلاس‌ها به‌صورت قابل پیگیری و گزارش‌پذیر در دسترس است.' },
  { q: 'پشتیبانی چطور انجام می‌شود؟', a: 'پشتیبانی مستقیم و توسط انسان انجام می‌شود. در ساعات کاری از طریق تلفن یا ایمیل با ما در تماس باشید.' },
]

export default function FAQ() {
  const [open, setOpen] = useState(0)

  return (
    <section id="faq" className="section">
      <div className="container faq-grid">
        <div data-reveal>
          <div className="section-head">
            <span className="eyebrow"><Icon name="message" size={15} />پرسش‌های پرتکرار</span>
            <h2>پاسخ پرسش‌های رایج</h2>
            <p>اگر جواب سؤالتان را پیدا نکردید، می‌توانید مستقیم با ما تماس بگیرید.</p>
          </div>
          <div className="faq-contact card">
            <span className="faq-contact-icon" aria-hidden="true"><Icon name="headset" size={22} /></span>
            <h3>جوابتان را نگرفتید؟</h3>
            <p>در ساعات کاری پاسخ‌گوی شما هستیم؛ آماده گفت‌وگو و راهنمایی.</p>
            <a href="tel:09399080218" className="faq-link"><Icon name="phone" size={17} />۰۹۳۹۹۰۸۰۲۱۸</a>
            <a href="mailto:amiralizamani596@gmail.com" className="faq-link"><Icon name="mail" size={17} />amiralizamani596@gmail.com</a>
            <span className="faq-hours"><Icon name="clock" size={16} />شنبه تا چهارشنبه، ۹ تا ۱۷</span>
          </div>
        </div>

        <div className="faq-list" data-reveal>
          {faqs.map((f, i) => {
            const isOpen = open === i
            return (
              <div key={f.q} className={`faq-item card ${isOpen ? 'open' : ''}`}>
                <button
                  type="button"
                  className="faq-q"
                  onClick={() => setOpen(isOpen ? -1 : i)}
                  aria-expanded={isOpen}
                  aria-controls={`faq-answer-${i}`}
                  id={`faq-question-${i}`}
                >
                  <span>{f.q}</span>
                  <span className="faq-icon" aria-hidden="true"><Icon name="chevronDown" size={18} strokeWidth={2.2} /></span>
                </button>
                {isOpen && (
                  <div className="faq-a" id={`faq-answer-${i}`} role="region" aria-labelledby={`faq-question-${i}`}>
                    <p>{f.a}</p>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
