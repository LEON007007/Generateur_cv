import React from 'react'
import { Clock, Mail, MapPin, Phone } from 'lucide-react'
import { ago, initials, matchReason, publicRowToCv } from '../../models/recruit'
import CvThumbnail from './CvThumbnail'

export const Avatar = ({ name, photo, small }) => (
  <span className={`rec-avatar rec-avatar--${(name || '?').charCodeAt(0) % 3}${small ? ' is-small' : ''}`} aria-hidden="true">
    {photo ? <img src={photo} alt="" /> : initials(name)}
  </span>
)

/** Un profil du fil : qui, quel métier, pourquoi, et comment le joindre. `actions` : boutons du bas. */
export default function RecruitProfile({ row, reason = matchReason(row), actions }) {
  const cv = publicRowToCv(row)
  const { email, phone } = cv.personalInfo
  return (
    <article className="rec-box rec-post" aria-labelledby={`profil-${row.id}`}>
      <header className="rec-post-head">
        <Avatar name={row.full_name} photo={cv.personalInfo.avatar} />
        <div>
          <h3 id={`profil-${row.id}`}>{row.full_name}</h3>
          <p>{row.job_title}</p>
        </div>
        {row.score != null && <span className="rec-score" aria-label={`Correspond à ${row.score} %`}>{row.score} %</span>}
      </header>
      <div className="rec-post-body">
        <div className="rec-thumb"><CvThumbnail cv={cv} /></div>
        <div>
          <p className="rec-why">{reason}</p>
          <ul className="rec-info">
            {row.city && <li><MapPin size={16} aria-hidden="true" /><span>{row.city}</span></li>}
            {email && <li><Mail size={16} aria-hidden="true" /><a href={`mailto:${encodeURIComponent(email)}`}>{email.split('@')[0]}{email.includes('@') && <>@<wbr />{email.split('@').slice(1).join('@')}</>}</a></li>}
            {phone && <li><Phone size={16} aria-hidden="true" /><a href={`tel:${phone.replace(/[^\d+]/g, '')}`}>{phone}</a></li>}
            <li className="is-soft"><Clock size={16} aria-hidden="true" /><span>Mis à jour {ago(row.updated_at)}</span></li>
          </ul>
        </div>
      </div>
      <footer className="rec-post-foot">{actions}</footer>
    </article>
  )
}
