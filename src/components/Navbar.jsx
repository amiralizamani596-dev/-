import { useEffect, useState } from 'react'
import ThemeToggle from './ThemeToggle'
import BrandMark from './BrandMark'
import Icon from './Icon'

const links = [
  { id: 'features', href: '#features', label: 'امکانات' },
  { id: 'roles', href: '#roles', label: 'نقش‌ها' },
  { id: 'steps', href: '#steps', label: 'راه‌اندازی' },
  { id: 'security', href: '#security', label: 'امنیت' },
  { id: 'faq', href: '#faq', label: 'پرسش‌ها' },
]

export default function Navbar({ onStudentLogin, onParentLogin, onStaffLogin }) {
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [activeId, setActiveId] = useState('')

  const go = (e, href) => {
    e.preventDefault()
    setOpen(false)
    const el = document.querySelector(href)
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined
    const sections = links
      .map((l) => document.getElementById(l.id))
      .filter(Boolean)
    if (!sections.length) return undefined
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((en) => en.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0]
        if (visible?.target?.id) setActiveId(visible.target.id)
      },
      { rootMargin: '-38% 0px -52% 0px', threshold: [0, 0.2, 0.5, 1] },
    )
    sections.forEach((s) => observer.observe(s))
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open])

  return (
    <header className={`site-header${scrolled ? ' is-scrolled' : ''}`}>
      <div className="container nav-wrap">
        <a href="#home" className="brand" onClick={(e) => go(e, '#home')} title="مدرسه‌یار، صفحه اصلی">
          <span className="brand-mark" aria-hidden="true"><BrandMark size={42} /></span>
          <span className="brand-text">
            <strong>مدرسه‌یار</strong>
            <small>سامانه هوشمند مدیریت مدرسه</small>
          </span>
        </a>

        <div className="nav-tools">
          <ThemeToggle />
          <button
            type="button"
            className={`menu-btn${open ? ' is-open' : ''}`}
            aria-expanded={open}
            aria-controls="site-nav"
            aria-label={open ? 'بستن منو' : 'باز کردن منو'}
            onClick={() => setOpen((v) => !v)}
          >
            <span />
            <span />
            <span />
          </button>
        </div>

        <nav id="site-nav" className={`site-nav ${open ? 'open' : ''}`} aria-label="ناوبری اصلی">
          <div className="site-nav-links">
            {links.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className={activeId === l.id ? 'is-active' : undefined}
                aria-current={activeId === l.id ? 'location' : undefined}
                onClick={(e) => go(e, l.href)}
              >
                {l.label}
              </a>
            ))}
          </div>
          <div className="nav-actions">
            <button type="button" className="btn btn-secondary" onClick={() => { setOpen(false); onStaffLogin?.() }} title="انتخاب ورود مدیر یا دبیر" aria-label="ورود مدیر یا دبیر - انتخاب نقش و ورود">
              <Icon name="users" size={18} />
              <span>ورود مدیر یا دبیر</span>
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => { setOpen(false); onParentLogin?.() }} title="ورود به پنل والدین" aria-label="ورود اولیا - باز کردن پنل والدین">
              <Icon name="user" size={18} />
              <span>ورود اولیا</span>
            </button>
            <button type="button" className="btn btn-primary" onClick={() => { setOpen(false); onStudentLogin?.() }} title="باز کردن حساب کاربری دانش‌آموز" aria-label="ورود به حساب دانش‌آموز - باز کردن پنل دانش‌آموز">
              <Icon name="graduationCap" size={18} />
              <span>ورود به حساب دانش‌آموز</span>
            </button>
          </div>
        </nav>
      </div>
    </header>
  )
}
