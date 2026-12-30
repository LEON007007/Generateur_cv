// Affiche « offres du jour » de la chaîne WhatsApp et le message qui l'accompagne.
export const CHANNEL = 'DouzJobs 237'
// Avant la sortie publique, le message annonce l'application sans donner son adresse.
const LAUNCH = new Date('2027-01-10T00:00:00+01:00')
export const POSTER_SIZE = { width: 1080, height: 1350 }
// Image téléchargée : 3240 × 4050 pixels (ultra HD), le plus grand format qu'un iPhone sait encore dessiner.
export const POSTER_HD = 3
export const POSTER_OFFERS = 5
const INK = '#0B1320'
const YELLOW = '#FFE14D'
const LEFT = 70
const RIGHT = 1010

const day = (options) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', timeZone: 'UTC', ...options })
const french = (date, options) => day(options).format(date).replace(/^1 /, '1er ')
/** « 2027-01-08 » → « 8 janvier » */
export const deadlineText = (deadline) => french(new Date(`${deadline}T00:00:00Z`))
export const todayText = (now = new Date()) => french(now, { year: 'numeric', timeZone: 'Africa/Douala' })
const place = (offer) => [offer.company, offer.city].filter(Boolean).join(', ')
const heading = (offers) => {
  const small = offers.every((offer) => offer.small)
  if (offers.length < 2) return small ? 'Un petit boulot à saisir' : 'Une offre à saisir'
  return `${offers.length} ${small ? 'petits boulots' : 'offres'} à saisir`
}
/** Ce que dit le cadre jaune : la date limite, sinon le salaire, sinon le jour de publication. */
export const offerNote = ({ deadline, pay, published }) => {
  if (deadline) return ['jusqu’au', deadlineText(deadline)]
  if (pay) return ['salaire', pay]
  return published ? ['publiée le', deadlineText(published)] : ['offre', 'ouverte']
}
/** La même chose en une phrase : « Jusqu’au 8 janvier », « Salaire : 65 000 F, publiée le 30 décembre ». */
export const noteText = (offer) => {
  if (offer.deadline) return `Jusqu’au ${deadlineText(offer.deadline)}`
  const published = offer.published && `publiée le ${deadlineText(offer.published)}`
  const text = [offer.pay && `salaire : ${offer.pay}`, published].filter(Boolean).join(', ') || 'offre ouverte'
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** Texte à coller sous l'affiche : *gras* à la façon de WhatsApp, un lien par offre. */
export function posterMessage(offers, siteUrl, now = new Date()) {
  return [
    `📌 *${heading(offers)}* (${todayText(now)})`,
    ...offers.map((offer, index) => `${index + 1}️⃣ *${offer.title.trim()}*${place(offer) ? `, ${place(offer)}` : ''}. ${noteText(offer)}\n${offer.url}`),
    '⚠️ Ne paie jamais pour obtenir un emploi.',
    `🔔 Abonne-toi à *${CHANNEL}* pour recevoir les prochaines offres.`,
    now < LAUNCH ? '📱 L’application douzCv arrive le 10 janvier : ton CV gratuit, sur ton téléphone.' : `📄 Pas encore de CV ? Crée-le gratuitement : ${siteUrl}`
  ].join('\n\n')
}

/** Réduit la taille jusqu'à `min`, puis coupe avec « … » si le texte dépasse encore. */
function fitText(ctx, text, x, y, width, font, size, min) {
  let value = text
  for (ctx.font = font(size); size > min && ctx.measureText(value).width > width; size -= 1) ctx.font = font(size - 1)
  while (value.length > 1 && ctx.measureText(value).width > width) value = `${value.replace(/…$/, '').slice(0, -1).trimEnd()}…`
  ctx.fillText(value, x, y)
}

const display = (size) => `400 ${size}px Anton, Impact, sans-serif`
const body = (size, weight = 500) => `${weight} ${size}px Inter, system-ui, sans-serif`

/** Le tampon de douzCv, puis le nom de la chaîne : « DOUZJOBS » et « 237 » sur la carte jaune. */
function drawLogo(ctx) {
  const [name, code] = CHANNEL.toUpperCase().split(' ')
  ctx.save()
  ctx.translate(LEFT, 64)
  ctx.scale(0.715, 0.715)
  ctx.fillStyle = INK
  ctx.beginPath(); ctx.roundRect(4, 4, 84, 84, 20); ctx.fill()
  ctx.save()
  ctx.translate(46, 46); ctx.scale(1.3125, 1.3125); ctx.rotate(-Math.PI / 18); ctx.translate(-32, -32)
  ctx.strokeStyle = YELLOW
  ctx.lineWidth = 3.2; ctx.beginPath(); ctx.arc(32, 32, 22, 0, 2 * Math.PI); ctx.stroke()
  ctx.lineWidth = 1.3; ctx.setLineDash([2.4, 2.4]); ctx.beginPath(); ctx.arc(32, 32, 17.5, 0, 2 * Math.PI); ctx.stroke()
  ctx.fillStyle = YELLOW; ctx.fill(new Path2D('M25 21h7.5c6.4 0 11 4.6 11 11s-4.6 11-11 11H25Z'))
  ctx.fillStyle = INK; ctx.fill(new Path2D('M30 26.5h2.5c3.2 0 5.5 2.4 5.5 5.5s-2.3 5.5-5.5 5.5H30Z'))
  ctx.restore()
  ctx.fillStyle = INK; ctx.font = display(50); ctx.fillText(name, 104, 66)
  ctx.translate(104 + ctx.measureText(name).width + 48, 46); ctx.rotate(-Math.PI / 30)
  ctx.fillStyle = YELLOW; ctx.strokeStyle = INK; ctx.lineWidth = 4
  ctx.beginPath(); ctx.roundRect(-40, -28, 86, 56, 7); ctx.fill(); ctx.stroke()
  ctx.fillStyle = INK; ctx.font = display(44); ctx.textAlign = 'center'; ctx.fillText(code, 3, 18)
  ctx.restore()
}

export function drawPoster(canvas, offers, scale = 1, now) {
  Object.assign(canvas, { width: POSTER_SIZE.width * scale, height: POSTER_SIZE.height * scale })
  const ctx = canvas.getContext('2d')
  ctx.scale(scale, scale)
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, POSTER_SIZE.width, POSTER_SIZE.height)
  drawLogo(ctx)

  ctx.fillStyle = INK
  ctx.font = body(38, 600); ctx.textAlign = 'right'
  ctx.fillText(`Cameroun, ${todayText(now)}`, RIGHT, 110)
  ctx.textAlign = 'left'
  fitText(ctx, heading(offers).toUpperCase(), LEFT, 294, RIGHT - LEFT, display, 136, 90)
  ctx.fillRect(LEFT, 340, RIGHT - LEFT, 5)

  offers.forEach((offer, index) => {
    const top = 345 + index * 158
    if (index) { ctx.fillStyle = '#D9DCE1'; ctx.fillRect(LEFT, top, RIGHT - LEFT, 2) }
    ctx.fillStyle = INK
    fitText(ctx, offer.title.trim().toUpperCase(), LEFT, top + (place(offer) ? 72 : 98), 676, display, 49, 32)
    ctx.fillStyle = '#3B4757'
    fitText(ctx, place(offer), LEFT, top + 126, 676, body, 35, 30)
    ctx.fillStyle = YELLOW
    ctx.beginPath(); ctx.roundRect(774, top + 23, 236, 112, 12); ctx.fill()
    ctx.fillStyle = INK; ctx.textAlign = 'center'
    const [label, value] = offerNote(offer)
    ctx.font = body(30, 600); ctx.fillText(label, 892, top + 64)
    fitText(ctx, value, 892, top + 115, 212, display, 42, 30)
    ctx.textAlign = 'left'
  })

  ctx.fillStyle = YELLOW; ctx.fillRect(0, 1182, POSTER_SIZE.width, 168)
  ctx.fillStyle = INK
  ctx.font = display(50); ctx.fillText('Les liens sont dans le message.', LEFT, 1259)
  ctx.font = body(35); ctx.fillText('Ne paie jamais pour obtenir un emploi.', LEFT, 1310)
}
