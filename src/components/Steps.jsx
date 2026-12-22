import Icon from './Icon'

const steps = [
  { num: '۱', icon: 'userPlus', title: 'ثبت‌نام مدیر', desc: 'کافی است حساب مدیر مدرسه ساخته شود تا پرونده مدرسه در چند دقیقه آماده شود.' },
  { num: '۲', icon: 'layers', title: 'تعریف مدرسه', desc: 'کلاس‌ها، دبیران و دانش‌آموزان را وارد می‌کنید؛ معمولاً کمتر از یک بعدازظهر.' },
  { num: '۳', icon: 'rocket', title: 'شروع سال تحصیلی', desc: 'دبیرها و دانش‌آموزان وارد سامانه می‌شوند و مدرسه رسماً کار خود را شروع می‌کند.' },
]

export default function Steps() {
  return (
    <section id="steps" className="section">
      <div className="container">
        <div className="section-head center" data-reveal>
          <span className="eyebrow"><Icon name="rocket" size={15} />مسیر راه‌اندازی</span>
          <h2>از ثبت‌نام تا اولین زنگ، در سه گام</h2>
          <p>نیازی به آموزش خاص یا خرید سیستم پیچیده نیست؛ یک بعدازظهر زمان کافی است.</p>
        </div>
        <div className="steps-grid">
          {steps.map((s) => (
            <article key={s.num} className="card step-card" data-reveal>
              <span className="step-icon" aria-hidden="true"><Icon name={s.icon} size={22} /></span>
              <span className="step-num">{s.num}</span>
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
            </article>
          ))}
        </div>
        <div className="steps-note" data-reveal>
          <Icon name="shield" size={17} />
          <span>راه‌اندازی رایگان است؛ هزینه تنها بابت اشتراک ماهانه یا سالانه دریافت می‌شود.</span>
        </div>
      </div>
    </section>
  )
}
