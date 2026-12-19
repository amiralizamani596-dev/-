const items = [
  { title: 'میزبانی در ایران', desc: 'سرورها داخل کشور قرار دارند؛ بدون وابستگی به سرویس‌های خارجی و با پایداری بیشتر.' },
  { title: 'پشتیبان‌گیری روزانه', desc: 'از همه داده‌های مدرسه به‌صورت خودکار و روزانه نسخه پشتیبان تهیه می‌شود.' },
  { title: 'رمزنگاری داده‌ها', desc: 'ارتباط امن SSL و نگهداری محافظت‌شده گذرواژه‌ها مطابق استانداردهای روز.' },
  { title: 'تفکیک اطلاعات', desc: 'داده‌های هر مدرسه جدا از سایر مدارس نگهداری و مدیریت می‌شود.' },
  { title: 'دسترس‌پذیری بالا', desc: 'پایش مستمر سرویس و رفع سریع اختلال‌های احتمالی.' },
  { title: 'پشتیبانی انسانی', desc: 'پاسخ‌گویی مستقیم و واقعی، بدون ربات و انتظار طولانی.' },
]

export default function Security() {
  return (
    <section id="security" className="section alt">
      <div className="container">
        <div className="section-head">
          <span className="eyebrow">امنیت و زیرساخت</span>
          <h2>امنیت اطلاعات مدرسه، اولویت اول</h2>
          <p>زیرساخت و فرایندها طوری چیده شده‌اند که اعتماد مدیر، معلم و خانواده‌ها حفظ شود.</p>
        </div>
        <div className="grid security-grid">
          {items.map((it) => (
            <article key={it.title} className="card security-card">
              <h3>{it.title}</h3>
              <p>{it.desc}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
