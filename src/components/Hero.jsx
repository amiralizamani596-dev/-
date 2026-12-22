import Icon from './Icon'

const roster = [
  { initial: 'ع', name: 'علی رضایی', status: 'حاضر', tone: 'ok', score: '۱۹' },
  { initial: 'س', name: 'سارا محمدی', status: 'حاضر', tone: 'ok', score: '۲۰' },
  { initial: 'س', name: 'سینا احمدی', status: 'غایب', tone: 'no', score: '—' },
  { initial: 'ن', name: 'نگار حسینی', status: 'حاضر', tone: 'ok', score: '۱۷.۵' },
]

export default function Hero() {
  const go = (id) => {
    const el = document.getElementById(id)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <section id="home" className="hero">
      <div className="container hero-grid">
        <div className="hero-copy" data-reveal>
          <span className="eyebrow hero-eyebrow">
            <Icon name="sparkles" size={15} />
            سامانه یکپارچه مدیریت مدرسه
          </span>
          <h1>
            مدرسه را ساده‌تر اداره کنید؛
            <span className="hero-highlight"> همه‌چیز در یک پیشخوان.</span>
          </h1>
          <p>
            مدرسه‌یار کاغذبازی‌های مدرسه را کنار می‌گذارد و به‌جایش بستری یکپارچه می‌سازد تا مدیر، دبیر،
            دانش‌آموز و خانواده هر کدام اطلاعات مربوط به خود را همان لحظه‌ای که اتفاق می‌افتد ببینند.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={() => go('contact')} title="اسکرول به بخش تماس برای ثبت درخواست مشاوره" aria-label="درخواست مشاوره رایگان - انتقال به بخش تماس">
              <span>دریافت مشاوره رایگان</span>
              <Icon name="arrowLeft" size={18} />
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => go('features')} title="اسکرول به بخش امکانات سامانه" aria-label="آشنایی با امکانات - انتقال به بخش امکانات">
              <Icon name="layers" size={18} />
              <span>مرور امکانات سامانه</span>
            </button>
          </div>
          <ul className="hero-points" aria-label="مزایا">
            <li>یک پیشخوان برای همه نقش‌ها</li>
            <li>گزارش‌گیری و اطلاع‌رسانی سریع</li>
            <li>راه‌اندازی ساده همراه با پشتیبانی</li>
          </ul>
          <div className="hero-trust">
            <div className="hero-avatars" aria-hidden="true">
              <span>م</span><span>د</span><span>د</span><span>خ</span>
            </div>
            <p>ساخته‌شده برای مدرسه‌های ایران؛ از دفتر مدیریت تا کلاس درس.</p>
          </div>
        </div>

        <div className="hero-visual" aria-hidden="true" data-reveal>
          <div className="hero-app">
            <div className="hero-app-bar">
              <span className="hero-app-dots"><i /><i /><i /></span>
              <span className="hero-app-title">دفتر کلاس — هشتم پویش</span>
              <span className="hero-live"><i />ثبت زنده</span>
            </div>

            <div className="hero-kpis">
              <div className="hero-kpi">
                <span>حضور امروز</span>
                <strong>۹۶٪</strong>
                <div className="hero-bar"><i style={{ width: '96%' }} /></div>
              </div>
              <div className="hero-kpi">
                <span>میانگین کلاس</span>
                <strong>۱۸.۶</strong>
                <small>از ۲۰</small>
              </div>
              <div className="hero-kpi">
                <span>تکالیف فعال</span>
                <strong>۱۲</strong>
                <small>مورد</small>
              </div>
            </div>

            <div className="hero-table">
              <div className="hero-row head"><span>دانش‌آموز</span><span>وضعیت</span><span>نمره</span></div>
              {roster.map((s) => (
                <div key={s.name} className="hero-row">
                  <span className="hero-student"><i className="hero-avatar">{s.initial}</i>{s.name}</span>
                  <span className={`hero-status ${s.tone}`}>{s.tone === 'ok' ? '✓' : '✕'} {s.status}</span>
                  <span className="hero-score">{s.score}</span>
                </div>
              ))}
            </div>

            <div className="hero-app-note">
              <Icon name="bell" size={16} />
              <span>غیبت سینا احمدی در همان لحظه به خانواده اطلاع داده شد.</span>
            </div>
          </div>

          <div className="hero-float">
            <span className="hero-float-icon"><Icon name="message" size={18} /></span>
            <div>
              <strong>پیام به خانواده‌ها</strong>
              <p>سینا احمدی امروز غایب بود.</p>
              <small>ارسال‌شده — ۸:۱۲ صبح</small>
            </div>
          </div>

          <div className="hero-float alt">
            <span className="hero-float-icon amber"><Icon name="chart" size={18} /></span>
            <div>
              <strong>گزارش هفتگی</strong>
              <p>آماده ارسال به مدیر مدرسه</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
