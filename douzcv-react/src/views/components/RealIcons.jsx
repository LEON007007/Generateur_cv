import React from 'react'

/** Vraies icônes de la page Paramètres : les logos officiels (Gmail, Google, WhatsApp), et des objets dessinés comme dans la vie. */
const draw = (viewBox, children) => function RealIcon({ size = 20 }) {
  return <svg className="real-icon" width={size} height={size} viewBox={viewBox} fill="none" aria-hidden="true">{children}</svg>
}
const shade = (id, colors, across = false) => (
  <linearGradient id={`real-${id}`} x1="0" y1="0" x2={across ? 1 : 0} y2={across ? 0 : 1}>
    {colors.map((color, index) => <stop key={color + index} offset={index / (colors.length - 1)} stopColor={color} />)}
  </linearGradient>
)

export const GmailIcon = draw('52 31 88 88', (
  <>
    <path fill="#4285F4" d="M58 108h14V74L52 59v43c0 3.32 2.69 6 6 6" />
    <path fill="#34A853" d="M120 108h14c3.32 0 6-2.69 6-6V59l-20 15" />
    <path fill="#FBBC04" d="M120 48v26l20-15v-8c0-7.42-8.47-11.65-14.4-7.2" />
    <path fill="#EA4335" d="M72 74V48l24 18 24-18v26L96 92" />
    <path fill="#C5221F" d="M52 51v8l20 15V48l-5.6-4.2c-5.94-4.45-14.4-.22-14.4 7.2" />
  </>
))

export const GoogleIcon = draw('0 0 24 24', (
  <>
    <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
    <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
    <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
    <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
  </>
))

export const WhatsAppIcon = draw('0 0 24 24', (
  <path fill="currentColor" d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
))

/** L'icône de douzCv, celle qui se pose sur l'écran d'accueil. */
export const AppIcon = ({ size = 42 }) => <img className="real-icon" src="/icons/icon-192.png" width={size} height={size} alt="" />

export const FlagsIcon = draw('0 0 48 48', (
  <>
    <svg x="2" y="7" width="31" height="21" viewBox="0 0 3 2" preserveAspectRatio="none">
      <path fill="#0055A4" d="M0 0h1v2H0z" /><path fill="#fff" d="M1 0h1v2H1z" /><path fill="#EF4135" d="M2 0h1v2H2z" />
    </svg>
    <rect x="14" y="20" width="33" height="22" rx="1.5" fill="#fff" />
    <svg x="15" y="21" width="31" height="20" viewBox="7 0 46 30">
      <path fill="#012169" d="M0 0h60v30H0z" />
      <path stroke="#fff" strokeWidth="6" d="M0 0l60 30M60 0L0 30" /><path stroke="#C8102E" strokeWidth="2.4" d="M0 0l60 30M60 0L0 30" />
      <path stroke="#fff" strokeWidth="10" d="M30 0v30M0 15h60" /><path stroke="#C8102E" strokeWidth="6" d="M30 0v30M0 15h60" />
    </svg>
    <path stroke="#0B1320" strokeOpacity=".25" strokeWidth=".8" d="M14 28H2V7h31v13M15 21h31v20H15z" />
  </>
))

export const BellIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('gold', ['#9A6200', '#F6B91A', '#FFEFA8', '#F2AE0C', '#8F5900'], true)}</defs>
    <circle cx="24" cy="6.5" r="3.4" stroke="#A86D00" strokeWidth="2.6" />
    <circle cx="24" cy="41" r="4.6" fill="#8F5900" />
    <path d="M24 8C15.5 8 11.5 14.5 11.5 22c0 7-1.5 10.5-5 13.5h35c-3.5-3-5-6.5-5-13.5C36.5 14.5 32.5 8 24 8z" fill="url(#real-gold)" stroke="#7A4C00" strokeWidth="1.2" strokeLinejoin="round" />
    <rect x="4.5" y="33.5" width="39" height="5.5" rx="2.75" fill="url(#real-gold)" stroke="#7A4C00" strokeWidth="1.2" />
  </>
))

export const PadlockIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('brass', ['#B87A06', '#F7C948', '#FFF0B3', '#EDB021', '#A66B00'], true)}{shade('steel', ['#6B7685', '#E8ECF1', '#9AA5B3', '#5B6573'], true)}</defs>
    <path d="M14.5 24v-8.5a9.5 9.5 0 0 1 19 0V24" stroke="#475160" strokeWidth="6.6" />
    <path d="M14.5 24v-8.5a9.5 9.5 0 0 1 19 0V24" stroke="url(#real-steel)" strokeWidth="4.8" />
    <rect x="7.5" y="21" width="33" height="24" rx="4.5" fill="url(#real-brass)" stroke="#7A4C00" strokeWidth="1.2" />
    <path d="M8 27h32M8 39.5h32" stroke="#7A4C00" strokeOpacity=".35" />
    <path d="M24 28.5a3.3 3.3 0 0 1 1.7 6.1L26.7 39.5h-5.4l1-4.9a3.3 3.3 0 0 1 1.7-6.1z" fill="#3A2600" />
  </>
))

export const KeyIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('key', ['#FFE48A', '#EDB021', '#A66B00'])}</defs>
    <g transform="rotate(-45 24 24)" fill="url(#real-key)" stroke="#7A4C00" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M20 21h27v6h-3v5.5h-4.5V27h-3v4h-4.5v-4H20z" />
      <path fillRule="evenodd" d="M11 13a11 11 0 1 0 0 22 11 11 0 0 0 0-22zm-2.5 7.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7z" />
    </g>
  </>
))

export const LifebuoyIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('red', ['#FF6A57', '#D92D20', '#A31B10'])}</defs>
    <circle cx="24" cy="24" r="14.5" stroke="#8B95A3" strokeWidth="14.5" />
    <circle cx="24" cy="24" r="14.5" stroke="#fff" strokeWidth="13" />
    <circle cx="24" cy="24" r="14.5" stroke="url(#real-red)" strokeWidth="13" strokeDasharray="11.388" transform="rotate(22.5 24 24)" />
    <path d="M10.5 15.5A16 16 0 0 1 24 7.5" stroke="#fff" strokeOpacity=".6" strokeWidth="2.2" strokeLinecap="round" />
  </>
))

export const DangerIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('danger', ['#F04438', '#C5190D'])}</defs>
    <path d="M24 7.5 43 40H5z" fill="#fff" stroke="#8E130A" strokeWidth="8.4" strokeLinejoin="round" />
    <path d="M24 7.5 43 40H5z" fill="#fff" stroke="url(#real-danger)" strokeWidth="6.8" strokeLinejoin="round" />
    <path d="M21.8 18.5h4.4l-.8 11.5h-2.8z" fill="#0B1320" /><circle cx="24" cy="34" r="2.3" fill="#0B1320" />
  </>
))

export const CameraIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('body', ['#5B6573', '#2B333F', '#151B24'])}<radialGradient id="real-lens" cx=".35" cy=".3" r=".8"><stop stopColor="#9BD1FF" /><stop offset=".45" stopColor="#2466B8" /><stop offset="1" stopColor="#071A38" /></radialGradient></defs>
    <path d="M15 13l3-5.5h12l3 5.5z" fill="#3B4552" />
    <rect x="3" y="12" width="42" height="29" rx="5" fill="url(#real-body)" />
    <path d="M3 19.5h42" stroke="#C9D0DA" strokeWidth="2.4" />
    <circle cx="24" cy="27" r="11.5" fill="#C9D0DA" /><circle cx="24" cy="27" r="9.6" fill="#1B222C" /><circle cx="24" cy="27" r="7.4" fill="url(#real-lens)" />
    <circle cx="21.3" cy="24.3" r="1.9" fill="#fff" fillOpacity=".85" /><circle cx="39.5" cy="16" r="1.6" fill="#F04438" />
  </>
))

export const TrashIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('can', ['#7C8795', '#F1F4F7', '#AEB8C4', '#6B7685'], true)}</defs>
    <path d="M19 8V5.5A2.5 2.5 0 0 1 21.5 3h5A2.5 2.5 0 0 1 29 5.5V8" stroke="#56606E" strokeWidth="2.6" />
    <path d="M9.5 14h29l-2.3 28a3.5 3.5 0 0 1-3.5 3.2H15.3a3.5 3.5 0 0 1-3.5-3.2z" fill="url(#real-can)" stroke="#475160" strokeWidth="1.3" />
    <path d="M17.5 19.5l1 20M24 19.5v20M30.5 19.5l-1 20" stroke="#475160" strokeWidth="2.2" strokeLinecap="round" />
    <rect x="6" y="8" width="36" height="6" rx="2.5" fill="url(#real-can)" stroke="#475160" strokeWidth="1.3" />
  </>
))

export const DoorIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('wood', ['#C98A4B', '#A8662F', '#7E4819'], true)}</defs>
    <path d="M5 4h26v40H5z" fill="#E9DCC8" stroke="#6B3E16" strokeWidth="1.3" />
    <path d="M8 6.5l17 3.2v36.8L8 43z" fill="url(#real-wood)" stroke="#6B3E16" strokeWidth="1.3" strokeLinejoin="round" />
    <path d="M11.5 12l10 1.7v10l-10-1zM11.5 27l10 .7v11.5l-10-1.7z" fill="#6B3E16" fillOpacity=".35" />
    <circle cx="22.3" cy="27" r="1.7" fill="#FFD95A" />
    <path d="M29 20.5h8v-6L47 24l-10 9.5v-6h-8z" fill="#D92D20" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />
  </>
))

export const DownloadIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('arrow', ['#5AB2FF', '#1570EF', '#0B4AA8'])}</defs>
    <path d="M6 30h6l2.5 6h19l2.5-6h6v11a3.5 3.5 0 0 1-3.5 3.5h-29A3.5 3.5 0 0 1 6 41z" fill="#E8ECF1" stroke="#475160" strokeWidth="1.5" strokeLinejoin="round" />
    <path d="M18.5 3.5h11V17H38L24 32 10 17h8.5z" fill="url(#real-arrow)" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" />
  </>
))

export const DoneIcon = draw('0 0 48 48', (
  <>
    <defs>{shade('done', ['#4ADE80', '#16A34A', '#0F7A36'])}</defs>
    <circle cx="24" cy="24" r="21.5" fill="url(#real-done)" stroke="#0B6B2E" />
    <path d="M14 24.5l7 7 13.5-14.5" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
  </>
))
