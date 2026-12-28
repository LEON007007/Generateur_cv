import React from 'react'
import { BrandStamp } from './BrandLogo'
import '../styles/loading.css'

// Lettres du logo (police Anton) dessinées en tracés : visibles tout de suite, même avant le chargement des polices.
const LETTERS = [
  { key: 'd', x: 8, w: 34.4, path: 'M2.7 60V0H19.2Q25.6 0 28.9 3.6Q32.2 7.2 32.2 14.1V42.2Q32.2 50.7 29.2 55.4Q26.2 60 18.8 60ZM14.7 49.4H16.8Q20.1 49.4 20.1 46.2V15.2Q20.1 12.2 19.3 11.4Q18.5 10.5 16.1 10.5H14.7Z' },
  { key: 'o', x: 44, w: 34, path: 'M17 60.5Q9.8 60.5 6 56.2Q2.2 51.9 2.2 43.6V15.1Q2.2 7.4 5.9 3.4Q9.7 -0.5 17 -0.5Q24.2 -0.5 28 3.4Q31.8 7.4 31.8 15.1V43.6Q31.8 51.9 28 56.2Q24.2 60.5 17 60.5ZM17.1 49.5Q19.8 49.5 19.8 44.2V14.9Q19.8 10.5 17.1 10.5Q14.1 10.5 14.1 15V44.3Q14.1 47.1 14.8 48.3Q15.5 49.5 17.1 49.5Z' },
  { key: 'u', x: 79.5, w: 33.1, path: 'M16.5 60.5Q9 60.5 5.5 56.3Q1.9 52.1 1.9 43.9V0H13.6V43.5Q13.6 45 13.8 46.3Q13.9 47.7 14.6 48.6Q15.2 49.5 16.5 49.5Q17.9 49.5 18.5 48.6Q19.2 47.8 19.3 46.4Q19.5 45 19.5 43.5V0H31.1V43.9Q31.1 52.1 27.6 56.3Q24 60.5 16.5 60.5Z' },
  { key: 'z', x: 114, w: 28.6, path: 'M1.1 60V49.1L14.8 11H2.4V0H27.5V10.5L13.5 49H26.9V60Z' }
]

/** Chargement : le tampon douzCv saute et imprime le logo, lettre par lettre. Même dessin et même taille sur tous les écrans. */
export default function LogoLoader({ label, light = false }) {
  return (
    <div className={`logo-load${light ? ' is-light' : ''}`}>
      <div className="logo-load-stage" aria-hidden="true">
        <span className="logo-load-halo" />
        {LETTERS.map(({ key, x, w, path }) => (
          <svg key={key} className={`logo-load-letter is-${key}`} style={{ left: x }} width={w} height="61" viewBox={`0 -0.5 ${w} 61`}><path d={path} fill="currentColor" /></svg>
        ))}
        <svg className="logo-load-letter is-cv" style={{ left: 150 }} width="84" height="66" viewBox="0 0 84 66">
          <g transform="rotate(-6 42 33)">
            <rect x="4" y="6" width="76" height="54" rx="8" fill="#FFE14D" stroke="#0B1320" strokeWidth="4" />
            <path transform="translate(14.5 12) scale(.7)" fill="#0B1320" d="M16.6 60.5Q10.1 60.5 6.2 56.5Q2.2 52.4 2.2 45.1V17.5Q2.2 8.7 5.6 4.1Q9.1 -0.5 16.9 -0.5Q21.2 -0.5 24.5 1Q27.8 2.6 29.7 5.7Q31.6 8.8 31.6 13.6V23.9H19.7V15.1Q19.7 12.4 19 11.4Q18.3 10.5 16.9 10.5Q15.2 10.5 14.7 11.7Q14.1 12.9 14.1 14.9V45Q14.1 47.5 14.8 48.5Q15.5 49.5 16.9 49.5Q18.4 49.5 19.1 48.2Q19.7 47 19.7 45V34.2H31.8V45.5Q31.8 53.4 27.8 57Q23.8 60.5 16.6 60.5Z" />
            <path transform="translate(39 12) scale(.7)" fill="#0B1320" d="M8.2 60 0.8 0H12.2L16.6 40.8L20.5 0H31.9L24.5 60Z" />
          </g>
        </svg>
        <span className="logo-load-x"><span className="logo-load-y"><BrandStamp size={58} /></span></span>
        {[[34, 40], [120, 26], [128, 74]].map(([left, top]) => (
          <svg key={left} className="logo-load-star" style={{ left, top }} width="18" height="18" viewBox="0 0 24 24"><path d="M12 0c1.2 7.4 4.6 10.8 12 12-7.4 1.2-10.8 4.6-12 12-1.2-7.4-4.6-10.8-12-12 7.4-1.2 10.8-4.6 12-12Z" fill="#FFE14D" stroke="#0B1320" strokeWidth="1.6" /></svg>
        ))}
      </div>
      <p className="logo-load-label">{label.replace(/…$/, '')}<span className="logo-load-dots" aria-hidden="true"><span>.</span><span>.</span><span>.</span></span></p>
    </div>
  )
}
