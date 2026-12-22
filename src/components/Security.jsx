import Icon from './Icon'

const items = [
  { icon: 'server', title: 'میزبانی در ایران', desc: 'سرورها داخل کشور قرار دارند؛ بدون وابستگی به سرویس‌های خارجی و با پایداری بیشتر.' },
  { icon: 'database', title: 'پشتیبان‌گیری روزانه', desc: 'از همه داده‌های مدرسه به‌صورت خودکار و روزانه نسخه پشتیبان تهیه و سلامت آن بررسی می‌شود.' },
  { icon: 'lock', title: 'رمزنگاری داده‌ها', desc: 'ارتباط امن SSL و نگهداری محافظت‌شده گذرواژه‌ها مطابق استانداردهای روز.' },
  { icon: 'shield', title: 'تفکیک اطلاعات', desc: 'هر نقش تنها به اطلاعات مجاز خود دسترسی دارد و مرز دسترسی‌ها شفاف کنترل می‌شود.' },
  { icon: 'activity', title: 'دسترس‌پذیری بالا', desc: 'پایش مستمر سرویس و رفع سریع اختلال‌های احتمالی.' },
  { icon: 'headset', title: 'پشتیبانی انسانی', desc: 'پاسخ‌گویی مستقیم و واقعی، بدون ربات و انتظار طولانی.' },
]

export default function Security() {
  return (
    <section id="security" className="section alt">
      <div className="container">
        <div className="section-head" data-reveal>
          <span className="eyebrow"><Icon name="shield" size={15} />امنیت و زیرساخت</span>
          <h2>امنیت اطلاعات مدرسه، اولویت اول</h2>
          <p>زیرساخت و فرایندها طوری چیده شده‌اند که اعتماد مدیر، دبیر و خانواده‌ها حفظ شود.</p>
        </div>
        <div className="grid security-grid">
          {items.map((it) => (
            <article key={it.title} className="card security-card" data-reveal>
              <span className="security-icon" aria-hidden="true"><Icon name={it.icon} size={22} /></span>
              <div>
                <h3>{it.title}</h3>
                <p>{it.desc}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
