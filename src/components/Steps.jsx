const steps = [
  { num: '۱', title: 'ثبت‌نام مدیر', desc: 'کافی است با شماره همراه ثبت‌نام کنید تا پرونده مدرسه در چند دقیقه آماده شود.' },
  { num: '۲', title: 'تعریف مدرسه', desc: 'کلاس‌ها، معلمان و دانش‌آموزان را وارد می‌کنید؛ معمولاً کمتر از یک بعدازظهر.' },
  { num: '۳', title: 'شروع سال تحصیلی', desc: 'معلم‌ها و اولیا وارد سامانه می‌شوند و مدرسه رسماً کار خود را شروع می‌کند.' },
]

export default function Steps() {
  return (
    <section id="steps" className="section">
      <div className="container">
        <div className="section-head center">
          <span className="eyebrow">مسیر راه‌اندازی</span>
          <h2>از ثبت‌نام تا اولین زنگ، در سه گام</h2>
          <p>نیازی به آموزش خاص یا خرید سیستم پیچیده نیست؛ یک بعدازظهر زمان کافی است.</p>
        </div>
        <div className="steps-grid">
          {steps.map((s) => (
            <article key={s.num} className="card step-card">
              <span className="step-num">{s.num}</span>
              <h3>{s.title}</h3>
              <p>{s.desc}</p>
            </article>
          ))}
        </div>
        <div className="steps-note">راه‌اندازی رایگان است؛ هزینه تنها بابت اشتراک ماهانه یا سالانه دریافت می‌شود.</div>
      </div>
    </section>
  )
}
