/** Icons. Stroke/fill follow currentColor so every colour comes from the tokens. */

export type IconName =
  | 'robot'
  | 'home'
  | 'stop'
  | 'drive'
  | 'signal'
  | 'battery'
  | 'thermal'
  | 'radar'
  | 'mapping'
  | 'following'
  | 'warning'
  | 'back'
  | 'stairs'
  | 'floors'

export function Icon({
  name,
  size = 28,
  title,
}: {
  name: IconName
  size?: number
  title?: string
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': title ? undefined : true,
    role: title ? 'img' : undefined,
    focusable: false,
  } as const

  return (
    <svg {...common}>
      {title ? <title>{title}</title> : null}
      {paths[name]}
    </svg>
  )
}

const stroke = {
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
}

const paths: Record<IconName, React.ReactNode> = {
  robot: (
    <>
      <circle cx="12" cy="12" r="9" {...stroke} />
      <path d="M10 8.5l5 3.5-5 3.5z" fill="currentColor" />
    </>
  ),
  home: (
    <>
      <path d="M4 11l8-6.5 8 6.5" {...stroke} />
      <path d="M6.5 10v9h11v-9" {...stroke} />
      <path d="M10 19v-4.5h4V19" {...stroke} />
    </>
  ),
  stop: (
    <>
      <path
        d="M8.2 3.5h7.6L21 8.2v7.6L15.8 20.5H8.2L3 15.8V8.2z"
        {...stroke}
        strokeWidth={2.4}
      />
    </>
  ),
  drive: (
    <>
      <circle cx="12" cy="12" r="8.5" {...stroke} />
      <circle cx="12" cy="12" r="3" fill="currentColor" />
      <path d="M12 1.5v3M12 19.5v3M1.5 12h3M19.5 12h3" {...stroke} />
    </>
  ),
  signal: (
    <>
      <path d="M4 18v-3M9.3 18v-6M14.7 18V9M20 18V5" {...stroke} strokeWidth={2.6} />
    </>
  ),
  battery: (
    <>
      <rect x="2" y="7" width="17" height="10" rx="3" {...stroke} />
      <path d="M21.5 10.5v3" {...stroke} strokeWidth={2.6} />
      <rect x="4.5" y="9.5" width="7" height="5" rx="1.2" fill="currentColor" />
    </>
  ),
  thermal: (
    <>
      <path d="M10 13.6V5a2 2 0 114 0v8.6a4.5 4.5 0 11-4 0z" {...stroke} />
      <path d="M12 9v5.6" {...stroke} />
    </>
  ),
  radar: (
    <>
      <circle cx="12" cy="19" r="1.9" fill="currentColor" />
      <path d="M7.4 14.2a6.6 6.6 0 019.2 0" {...stroke} />
      <path d="M3.8 10.4a11.8 11.8 0 0116.4 0" {...stroke} />
      <path d="M12 5.2v.1" {...stroke} strokeWidth={2.6} />
    </>
  ),
  mapping: (
    <>
      <circle cx="12" cy="12" r="3.2" {...stroke} />
      <circle cx="12" cy="12" r="8.5" {...stroke} strokeDasharray="3 3" />
      <path d="M12 1.8v2.6M12 19.6v2.6M1.8 12h2.6M19.6 12h2.6" {...stroke} />
    </>
  ),
  following: (
    <>
      <path d="M12 3l1.9 4.9L19 9.8l-4.2 3.3L15.4 18 12 15.3 8.6 18l.6-4.9L5 9.8l5.1-.9z" {...stroke} />
    </>
  ),
  warning: (
    <>
      <path d="M12 3.8L21.2 20H2.8z" {...stroke} />
      <path d="M12 9.6v4.6" {...stroke} />
      <circle cx="12" cy="17" r="1.2" fill="currentColor" />
    </>
  ),
  back: (
    <>
      <path d="M14.5 5.5L8 12l6.5 6.5" {...stroke} strokeWidth={2.6} />
    </>
  ),
  stairs: (
    <>
      <path d="M3 20h5v-4h5v-4h5V8h3" {...stroke} />
    </>
  ),
  floors: (
    <>
      <path d="M4 8.5L12 4l8 4.5-8 4.5z" {...stroke} />
      <path d="M4 15l8 4.5 8-4.5" {...stroke} />
    </>
  ),
}
