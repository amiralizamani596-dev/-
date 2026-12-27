const ICONS = {
  sparkles: (
    <>
      <path d="M12 3.5l1.7 4.1 4.1 1.7-4.1 1.7L12 15.1l-1.7-4.1L6.2 9.3l4.1-1.7Z" />
      <path d="M18.5 14.5l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8Z" />
    </>
  ),
  arrowLeft: <path d="M19 12H5m6-6-6 6 6 6" />,
  arrowRight: <path d="M5 12h14m-6-6 6 6-6 6" />,
  paperclip: <path d="M20 11.5 11.6 19.9a4.5 4.5 0 0 1-6.4-6.4l8.8-8.8a3 3 0 0 1 4.3 4.3l-8.7 8.7a1.5 1.5 0 0 1-2.2-2.1l7.9-7.9" />,
  fileText: (
    <>
      <path d="M6.5 3.5h7l4 4V19a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 5.5 19V5a1.5 1.5 0 0 1 1-1.5Z" />
      <path d="M13.5 3.5v4h4M9 12.5h6M9 16h6M9 9h2.5" />
    </>
  ),
  image: (
    <>
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <circle cx="8.7" cy="9.4" r="1.4" />
      <path d="m5.5 17.5 4.4-4.4 3 3 2.4-2.4 3.7 3.8" />
    </>
  ),
  video: (
    <>
      <rect x="3" y="5.5" width="13" height="13" rx="3" />
      <path d="m16 10.5 4.5-2.6v8.2L16 13.5" />
      <path d="m8.5 9.4 3.6 2.6-3.6 2.6Z" />
    </>
  ),
  send: <path d="M21 3 10.5 13.5M21 3l-6.5 18-4-8-8-4L21 3Z" />,
  download: <path d="M12 4v11m-4-4 4 4 4-4M5 19.5h14" />,
  trash: <path d="M4.5 7h15M9.5 7V5.2c0-.7.6-1.2 1.2-1.2h2.6c.7 0 1.2.5 1.2 1.2V7M7 7l.9 12.2c.1.9.8 1.6 1.7 1.6h4.8c.9 0 1.6-.7 1.7-1.6L17 7M10.2 11v5.5M13.8 11v5.5" />,
  arrowUp: <path d="M12 19V5m-6 6 6-6 6 6" />,
  chevronLeft: <path d="M14.5 6 8.5 12l6 6" />,
  chevronDown: <path d="M6 9.5l6 6 6-6" />,
  check: <path d="M5 12.5l4.2 4.2L19 7" />,
  checkCircle: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M8.4 12.2l2.4 2.4 4.8-4.8" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 9.5h17M8 3v4M16 3v4M8 13.5h2.5M13.5 13.5H16M8 17h2.5" />
    </>
  ),
  clipboard: (
    <>
      <rect x="5" y="4.5" width="14" height="16.5" rx="3" />
      <path d="M9 4.5V3.8A1.3 1.3 0 0 1 10.3 2.5h3.4A1.3 1.3 0 0 1 15 3.8v.7M9 10h6M9 14h6M9 18h3.5" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20V4M4 20h16" />
      <path d="M8 16v-4M12.5 16V8M17 16v-6.5" />
    </>
  ),
  bell: (
    <>
      <path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.6 1.9H4.4L6 16.5Z" />
      <path d="M10 20.5a2.2 2.2 0 0 0 4 0" />
    </>
  ),
  folder: <path d="M3.5 7.5A2 2 0 0 1 5.5 5.5h4l2 2.2h7A2 2 0 0 1 20.5 9.7v7.8a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2V7.5Z" />,
  users: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3.2 19.2c.4-3 2.8-4.8 5.8-4.8s5.4 1.8 5.8 4.8" />
      <path d="M15.5 5.6a3 3 0 0 1 0 5.8M17.4 14.7c1.8.6 3 2.1 3.3 4.3" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="3.6" />
      <path d="M4.8 20c.5-3.6 3.3-5.6 7.2-5.6s6.7 2 7.2 5.6" />
    </>
  ),
  userPlus: (
    <>
      <circle cx="10" cy="8.5" r="3.4" />
      <path d="M3.6 19.5c.5-3.2 3-5.1 6.4-5.1 1 0 2 .2 2.8.5M18.5 14.5v5M16 17h5" />
    </>
  ),
  shield: (
    <>
      <path d="M12 3.2l7.4 2.8v5.2c0 4.5-2.9 7.9-7.4 9.6-4.5-1.7-7.4-5.1-7.4-9.6V6L12 3.2Z" />
      <path d="M8.7 12.2l2.3 2.3 4.3-4.4" />
    </>
  ),
  lock: (
    <>
      <rect x="4.5" y="10.5" width="15" height="10" rx="3" />
      <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.5v2.5" />
    </>
  ),
  server: (
    <>
      <rect x="4" y="4" width="16" height="7" rx="2.2" />
      <rect x="4" y="13" width="16" height="7" rx="2.2" />
      <path d="M8 7.5h.01M8 16.5h.01M12 7.5h4M12 16.5h4" />
    </>
  ),
  database: (
    <>
      <ellipse cx="12" cy="5.5" rx="7" ry="2.8" />
      <path d="M5 5.5v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6M5 11.5v6c0 1.5 3.1 2.8 7 2.8s7-1.3 7-2.8v-6" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 1.8" />
    </>
  ),
  activity: <path d="M3 12.5h4l2.2-6 4.2 11 2.4-5h5.2" />,
  message: <path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 3.6V16H6.5A2.5 2.5 0 0 1 4 13.5v-7Z" />,
  headset: (
    <>
      <path d="M4.5 13v-1a7.5 7.5 0 0 1 15 0v1" />
      <rect x="3.5" y="12.5" width="4" height="6" rx="2" />
      <rect x="16.5" y="12.5" width="4" height="6" rx="2" />
      <path d="M18.5 18.5c0 1.4-1.8 2.3-4.5 2.3" />
    </>
  ),
  layers: (
    <>
      <path d="M12 3.8 3.8 8.2 12 12.6l8.2-4.4L12 3.8Z" />
      <path d="M3.8 12.2 12 16.6l8.2-4.4M3.8 16.2 12 20.6l8.2-4.4" />
    </>
  ),
  bookOpen: (
    <>
      <path d="M12 6.8C10 5.4 7.4 5 4.2 5.4v13.2c3.2-.4 5.8 0 7.8 1.4 2-1.4 4.6-1.8 7.8-1.4V5.4C16.6 5 14 5.4 12 6.8Z" />
      <path d="M12 6.8v13.2" />
    </>
  ),
  graduationCap: (
    <>
      <path d="M2.8 9.3 12 5l9.2 4.3L12 13.6 2.8 9.3Z" />
      <path d="M6.5 11.3v4.3c0 1.4 2.5 2.6 5.5 2.6s5.5-1.2 5.5-2.6v-4.3M21.2 9.3v5" />
    </>
  ),
  presentation: (
    <>
      <rect x="3.5" y="4.5" width="17" height="11" rx="2.2" />
      <path d="M12 15.5v4M8 20l4-4.5 4 4.5M8 11.5l2.5-2 2.2 1.6 3.3-3" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 13.5a7.6 7.6 0 0 0 0-3l1.7-1.3-1.9-3.3-2 .8a7.5 7.5 0 0 0-2.6-1.5L14.2 3h-4.4l-.4 2.2a7.5 7.5 0 0 0-2.6 1.5l-2-.8-1.9 3.3 1.7 1.3a7.6 7.6 0 0 0 0 3l-1.7 1.3 1.9 3.3 2-.8a7.5 7.5 0 0 0 2.6 1.5l.4 2.2h4.4l.4-2.2a7.5 7.5 0 0 0 2.6-1.5l2 .8 1.9-3.3-1.7-1.3Z" />
    </>
  ),
  building: (
    <>
      <path d="M4 20.5h16M5.5 20.5V6.2L12 3.5l6.5 2.7v14.3" />
      <path d="M9 9.5h1.5M13.5 9.5H15M9 13h1.5M13.5 13H15M10 20.5v-3.8h4v3.8" />
    </>
  ),
  eye: (
    <>
      <path d="M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  eyeOff: (
    <>
      <path d="M4 4l16 16M9.6 6.2c.8-.3 1.6-.4 2.4-.4 6 0 9.2 6.2 9.2 6.2a16.6 16.6 0 0 1-2.9 3.7M6.3 8A15.7 15.7 0 0 0 2.8 12S6 18.2 12 18.2c1.4 0 2.7-.3 3.9-.8" />
    </>
  ),
  logout: (
    <>
      <path d="M9.5 4.5H6.8a2.3 2.3 0 0 0-2.3 2.3v10.4a2.3 2.3 0 0 0 2.3 2.3h2.7M15 8l4 4-4 4M19 12H9.5" />
    </>
  ),
  phone: <path d="M6.2 3.8h2.7l1.5 4-2 1.4a11.5 11.5 0 0 0 6.4 6.4l1.4-2 4 1.5v2.7a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.2 6a2 2 0 0 1 2-2.2Z" />,
  mail: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="3" />
      <path d="m4.5 7.5 7.5 5.8 7.5-5.8" />
    </>
  ),
  rocket: (
    <>
      <path d="M12.5 15.5c4.8-1.7 7-5.7 7-11.5-5.8 0-9.8 2.2-11.5 7" />
      <path d="M8 11 4 12.2l2.5 2.6M12.5 15.5 11.2 19.5l-2.6-2.5M9 15l-1.6-1.6" />
      <circle cx="14.3" cy="9.7" r="1.6" />
      <path d="M5.2 18.8c.8-1.3 1.7-2.2 3-3" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.4" />
      <circle cx="12" cy="12" r="4.6" />
      <circle cx="12" cy="12" r="1" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
}

export default function Icon({ name, size = 20, className = '', strokeWidth = 1.8 }) {
  const content = ICONS[name] || ICONS.sparkles
  return (
    <svg
      className={`ui-icon ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {content}
    </svg>
  )
}
