import Icon from './Icon'

const features = [
  { title: 'حضور و غیاب آنلاین', desc: 'ثبت سریع حضور، غیبت و تأخیر توسط دبیر و اطلاع لحظه‌ای به خانواده‌ها، بدون کاغذبازی.', icon: 'checkCircle' },
  { title: 'کارنامه و روند نمرات', desc: 'ثبت نمره‌ها، محاسبه خودکار معدل و نمایش مسیر پیشرفت هر دانش‌آموز در طول سال.', icon: 'chart' },
  { title: 'اطلاع‌رسانی به خانواده', desc: 'غیبت، نمره و اطلاعیه‌ها در همان لحظه از طریق پنل و اعلان به دست اولیا می‌رسد.', icon: 'bell' },
  { title: 'برنامه هفتگی و آزمون‌ها', desc: 'برنامه کلاسی، تقویم آزمون‌ها و رویدادهای مدرسه در نمایی منظم و همیشه در دسترس.', icon: 'calendar' },
  { title: 'مدیریت پرونده‌ها', desc: 'پرونده دانش‌آموز، دبیر و کلاس؛ ثبت‌نام، جابه‌جایی و بایگانی فقط با چند کلیک.', icon: 'folder' },
  { title: 'دسترسی بر اساس نقش', desc: 'هر نقش تنها اطلاعات مرتبط با خودش را می‌بیند؛ مرزها شفاف و تحت کنترل است.', icon: 'shield' },
]

export default function Features() {
  return (
    <section id="features" className="section">
      <div className="container">
        <div className="section-head" data-reveal>
          <span className="eyebrow"><Icon name="sparkles" size={15} />امکانات سامانه</span>
          <h2>آنچه یک مدرسه برای اداره روزمره لازم دارد</h2>
          <p>امکانات مدرسه‌یار از نیازهای واقعی مدرسه شکل گرفته‌اند؛ نه از فهرست ویژگی‌های یک نرم‌افزار اداری.</p>
        </div>
        <div className="grid features-grid">
          {features.map((f, i) => (
            <article key={f.title} className="card feature-card" data-reveal>
              <div className="feature-top">
                <span className="feature-icon" aria-hidden="true"><Icon name={f.icon} size={24} /></span>
                <span className="feature-num">{String(i + 1).padStart(2, '0')}</span>
              </div>
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
