const stats = [
  { value: '۲۰,۱۷۵+', label: 'دانش‌آموز فعال', sub: 'در پرونده‌های جاری' },
  { value: '۲,۴۷۰+', label: 'معلم در حال تدریس', sub: 'ثبت روزانه در سامانه' },
  { value: '۲۰+', label: 'مدرسه همراه', sub: 'در شهرهای مختلف' },
  { value: '۹۸٪', label: 'رضایت مدیران', sub: 'بر اساس نظرسنجی‌ها' },
]

export default function Stats() {
  return (
    <section className="stats-strip" aria-label="آمار سامانه">
      <div className="container">
        <div className="stats-grid">
          {stats.map((s) => (
            <div key={s.label} className="stat-item">
              <strong>{s.value}</strong>
              <span>{s.label}</span>
              <small>{s.sub}</small>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
