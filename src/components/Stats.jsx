import Icon from './Icon'

const stats = [
  { value: '۲۰,۱۷۵+', label: 'دانش‌آموز فعال', sub: 'در پرونده‌های جاری', icon: 'graduationCap' },
  { value: '۲,۴۷۰+', label: 'دبیر در حال تدریس', sub: 'ثبت روزانه در سامانه', icon: 'presentation' },
  { value: '۲۰+', label: 'مدرسه همراه', sub: 'در شهرهای مختلف', icon: 'building' },
  { value: '۹۸٪', label: 'رضایت مدیران', sub: 'بر اساس نظرسنجی‌ها', icon: 'target' },
]

export default function Stats() {
  return (
    <section className="stats-strip" aria-label="آمار سامانه">
      <div className="container">
        <div className="stats-grid" data-reveal>
          {stats.map((s) => (
            <div key={s.label} className="stat-item">
              <span className="stat-icon" aria-hidden="true"><Icon name={s.icon} size={22} /></span>
              <div className="stat-body">
                <strong>{s.value}</strong>
                <span>{s.label}</span>
                <small>{s.sub}</small>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
