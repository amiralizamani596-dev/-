import { useId } from 'react'

/**
 * Custom brand emblem for madreseyar:
 * an open book inside a deep-teal tile with an amber spark (knowledge + growth).
 */
export default function BrandMark({ size = 42, className = '' }) {
  const gradientId = useId().replace(/:/g, '')

  return (
    <svg
      className={`brand-mark-svg ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={gradientId} x1="4" y1="2" x2="44" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#14b8a6" />
          <stop offset="0.55" stopColor="#0f766e" />
          <stop offset="1" stopColor="#0b4f4a" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="14" fill={`url(#${gradientId})`} />
      <path d="M0 15C10 6.5 25 4 48 0v9C30 11 15 17 0 28Z" fill="#fff" fillOpacity="0.1" />
      <path
        d="M24 16.2c-3.5-2.1-7.8-2.6-12.2-2-.7.1-1.2.7-1.2 1.4v14.6c0 .8.7 1.4 1.5 1.3 3.9-.5 7.8.1 10.9 2 .6.4 1.4.4 2 0 3.1-1.9 7-2.5 10.9-2 .8.1 1.5-.5 1.5-1.3V15.6c0-.7-.5-1.3-1.2-1.4-4.4-.6-8.7-.1-12.2 2Z"
        fill="#fff"
      />
      <path d="M24 16.4v17" stroke="#0f766e" strokeWidth="1.5" strokeLinecap="round" strokeOpacity="0.5" />
      <path
        d="M14.8 21.3c2-.1 3.9.2 5.6.8M14.8 25.2c2-.1 3.9.2 5.6.8M27.6 22.1c1.7-.6 3.6-.9 5.6-.8M27.6 26c1.7-.6 3.6-.9 5.6-.8"
        stroke="#0f766e"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />
      <circle cx="37.6" cy="11" r="5.6" fill="#fbbf24" />
      <path
        d="M37.6 7.4l1 2.4 2.4 1-2.4 1-1 2.4-1-2.4-2.4-1 2.4-1Z"
        fill="#fff"
        fillOpacity="0.96"
      />
    </svg>
  )
}
