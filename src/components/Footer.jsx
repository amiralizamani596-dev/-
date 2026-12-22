import BrandMark from './BrandMark'
import Icon from './Icon'

const year = new Intl.DateTimeFormat('fa-IR', { year: 'numeric' }).format(new Date())

export default function Footer() {
  const go = (e, id) => {
    e.preventDefault()
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' })
  }

  return (
    <footer id="contact" className="site-footer">
      <div className="container footer-cta card" data-reveal>
        <div className="footer-cta-copy">
          <span className="eyebrow">با ما در تماس باشید</span>
          <h2>مدرسه‌تان را همین امروز هوشمندتر کنید</h2>
          <p>برای آشنایی بیشتر، گرفتن مشاوره یا راه‌اندازی سامانه با ما تماس بگیرید.</p>
          <span className="footer-cta-hours"><Icon name="clock" size={16} />پاسخ‌گویی شنبه تا چهارشنبه، ۹ تا ۱۷</span>
        </div>
        <div className="footer-cta-actions">
          <a href="tel:09399080218" className="btn btn-cta-primary"><Icon name="phone" size={18} /><span>تماس: ۰۹۳۹۹۰۸۰۲۱۸</span></a>
          <a href="mailto:amiralizamani596@gmail.com" className="btn btn-ghost"><Icon name="mail" size={18} /><span>amiralizamani596@gmail.com</span></a>
        </div>
      </div>

      <div className="container footer-main">
        <div className="footer-brand">
          <div className="brand footer-brand-mark">
            <span className="brand-mark" aria-hidden="true"><BrandMark size={42} /></span>
            <span className="brand-text"><strong>مدرسه‌یار</strong><small>سامانه هوشمند مدیریت مدرسه</small></span>
          </div>
          <p>سامانه مدیریت مدرسه و اطلاع‌رسانی به خانواده‌ها؛ حضور و غیاب، نمرات، کارنامه و ارتباط با اولیا در یک بستر یکپارچه و امن.</p>
          <span className="footer-badge"><Icon name="shield" size={15} />طراحی‌شده برای مدرسه‌های ایران</span>
        </div>

        <div className="footer-cols">
          <div className="footer-col">
            <h3>بخش‌ها</h3>
            <a href="#features" onClick={(e) => go(e, 'features')}>امکانات</a>
            <a href="#roles" onClick={(e) => go(e, 'roles')}>نقش‌ها</a>
            <a href="#steps" onClick={(e) => go(e, 'steps')}>راه‌اندازی</a>
            <a href="#security" onClick={(e) => go(e, 'security')}>امنیت</a>
          </div>
          <div className="footer-col">
            <h3>دسترسی</h3>
            <a href="#faq" onClick={(e) => go(e, 'faq')}>پرسش‌های پرتکرار</a>
            <a href="#guides" onClick={(e) => go(e, 'guides')}>راهنما</a>
            <a href="#home" onClick={(e) => go(e, 'home')} title="اسکرول به ابتدای صفحه">بازگشت به بالا</a>
          </div>
          <div className="footer-col">
            <h3>تماس</h3>
            <a href="tel:09399080218"><Icon name="phone" size={15} />۰۹۳۹۹۰۸۰۲۱۸</a>
            <a href="mailto:amiralizamani596@gmail.com"><Icon name="mail" size={15} />amiralizamani596@gmail.com</a>
            <span className="footer-col-note">شنبه تا چهارشنبه، ۹ تا ۱۷</span>
          </div>
        </div>
      </div>

      <div className="container footer-bottom">
        <p>© {year} مدرسه‌یار — تمامی حقوق محفوظ است.</p>
        <button type="button" className="footer-top-btn" onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>
          <Icon name="arrowUp" size={16} />
          <span>بازگشت به بالا</span>
        </button>
      </div>
    </footer>
  )
}
