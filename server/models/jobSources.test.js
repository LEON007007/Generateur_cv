import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseAcpeDetail, parseAcpeList, parseAfricarrieresList, parseAfriqueEmplois, parseEnglishFeed, parseFneList, parseGoAfricaList, parseHimalayas,
  parseInfosConcours, parseInfosConcoursDetail, parseJobPosting, parseJobRapide, parseMediaCongo, parseOnapeList, parseUnjobnetList, splitRecruitTitle
} from './jobSourcesAfrica.model.js'
import { withoutPageMenu } from './jobCatalog.model.js'
import { SITE_COUNT } from './jobOffer.model.js'
import { COUNTRY_SITES, nearestFrenchDay, readCountrySite } from './jobSourcesPays.model.js'

const pick = (item, ...keys) => keys.map((key) => item[key])

test('FNE : poste, ville et contrat ; carte sans lien ignorée', () => {
  const offers = parseFneList(`<div class="offre-card"></div><div class="offre-card">
    <div class="offre-card-metier"><a href="https://fnecm.org/offre/NET-1"> Agent Commercial </a></div>
    <div class="offre-card-row"><i></i><span>Yaoundé</span></div><span class="badge"> CDI </span><span class="badge">Cadre</span></div>`)
  assert.equal(offers.length, 1)
  assert.deepEqual(pick(offers[0], 'id', 'title', 'city', 'contractType', 'country'), ['fne_NET-1', 'Agent Commercial', 'Yaoundé', 'CDI', 'Cameroun'])
})

test('Africarrières : ville et contrat sous le titre, liens sans titre ignorés', () => {
  const offers = parseAfricarrieresList(`<a href="https://africarrieres.com/gabon/fr/emplois/comparer">Comparer</a>
    <a href="https://africarrieres.com/gabon/fr/emplois/chauffeur-3"><span>Fiable</span><h3>Chauffeur</h3><p><span>AGL</span></p>
    <div><span>Libreville</span><span>CDI</span><span>850 000 XOF</span></div></a>`, 'Gabon')
  assert.equal(offers.length, 1)
  assert.deepEqual(pick(offers[0], 'id', 'title', 'company', 'city', 'country', 'contractType'),
    ['africarrieres_Gabon_chauffeur-3', 'Chauffeur', 'AGL', 'Libreville', 'Gabon', 'CDI'])
})

test('fiche JobPosting : jour du site conservé malgré le fuseau, erreur si la fiche manque', () => {
  const job = { '@type': 'JobPosting', datePosted: '2026-12-22', validThrough: '2027-01-08T00:00:00+01:00', description: '• Vendre<br />\r\n• Écrire à rh@agl.cm' }
  const details = parseJobPosting(`<script type="application/ld+json">{cassé</script><script type="application/ld+json">${JSON.stringify(job)}</script>`)
  assert.deepEqual(details, { publishedAt: '2026-12-22', expiresAt: '2027-01-08', contractType: undefined, description: '• Vendre\n• Écrire à rh@agl.cm', contactEmails: ['rh@agl.cm'], detailsFetched: true })
  assert.equal(parseJobPosting(`<script type="application/ld+json">${JSON.stringify({ ...job, employmentType: 'INTERN' })}</script>`).contractType, 'STAGE')
  assert.throws(() => parseJobPosting('<p>Page de connexion</p>'))
})

test('ONAPE : dates lues dans la liste', () => {
  const [offer] = parseOnapeList(`<li class="job-list post-26384 job_listing"><a href="https://onape.td/poste/achats/"><div class="job-title">
    <h5 class="title"> CHARGE DES ACHATS </h5><h5 class="title offre_pge">MSF</h5></div><span class="location"> Adré </span>
    <time datetime="2026-12-23">Publié il y a 12 heures</time><span>Expirer le</span> <br>2027-01-05</a></li>`)
  assert.deepEqual(pick(offer, 'id', 'title', 'company', 'city', 'publishedAt', 'expiresAt'), ['onape_26384', 'CHARGE DES ACHATS', 'MSF', 'Adré', '2026-12-23', '2027-01-05'])
})

test('ACPE : liste, puis titre complet, dates et description de la page', () => {
  const [offer] = parseAcpeList(`<div class="job-card"><div class="company-info"><h5>PCL</h5></div><ul><li class="job-cats">POINTE-NOIRE</li>
    <li class="job-cats">CDI</li></ul><h4>CHEF MARKETING, COMMUNICA...</h4><a href="https://www.acpe.cg/details-offre-emplois/5093">Voir</a></div>`)
  assert.deepEqual(pick(offer, 'id', 'company', 'city', 'country', 'contractType'), ['acpe_5093', 'PCL', 'POINTE-NOIRE', 'Congo', 'CDI'])
  const details = parseAcpeDetail(`<h1>CHEF MARKETING, COMMUNICATION</h1><ul><li><span>Publiée le</span> <strong>23/12/2026</strong></li>
    <li><span>Date limite</span> <strong>23/01/2027</strong></li></ul><div class="card-header"><i></i> Description du poste </div><div class="card-body"><p>Piloter</p></div>`)
  assert.deepEqual(pick(details, 'title', 'publishedAt', 'expiresAt', 'description'), ['CHEF MARKETING, COMMUNICATION', '2026-12-23', '2027-01-23', 'Piloter'])
})

const rss = (title, { categories = ['Offres d’emploi'], text = '', url = 'https://example.com/annonce-1/' } = {}) => `<rss><channel><item><title>${title}</title><link>${url}</link>
  <pubDate>Sat, 26 Dec 2026 12:14:09 +0000</pubDate>${categories.map((name) => `<category><![CDATA[${name}]]></category>`).join('')}<description><![CDATA[${text}]]></description></item></channel></rss>`

test('Infos Concours : poste, entreprise et ville ; actualités écartées ; e-mail du recruteur sans celui du site', () => {
  const [offer] = parseInfosConcours(rss('Offre d’emploi 2026 : Responsable de crédit – INFINIA FINANCE', { categories: ['Offres d’emploi', 'CDI', 'Douala'] }))
  assert.deepEqual(pick(offer, 'title', 'company', 'city', 'contractType', 'publishedAt'), ['Responsable de crédit', 'INFINIA FINANCE', 'Douala', 'CDI', '2026-12-26'])
  const [vague] = parseInfosConcours(rss('Recrutement KM International 2026 : postes à pourvoir'))
  assert.deepEqual(pick(vague, 'title', 'company'), ['Recrutement KM International 2026 : postes à pourvoir', 'KM International'])
  assert.deepEqual(parseInfosConcours(rss('Revue de presse', { categories: ['Actualités'] })), [])
  const page = parseInfosConcoursDetail('<div class="tdb_single_content"><p>Dossier à rh@infiniafinance.com</p><p>Cliquez ici pour plus d’offres : contact@infosconcourseducation.com</p></div>')
  assert.deepEqual(pick(page, 'description', 'contactEmails'), ['Dossier à rh@infiniafinance.com', ['rh@infiniafinance.com']])
})

test('titres « X recrute Y » : entreprise et poste séparés, sauf si le poste est vague', () => {
  assert.deepEqual(splitRecruitTitle('Le NRC recrute un(e) Agent de liaison'), { company: 'NRC', title: 'Agent de liaison' })
  assert.deepEqual(splitRecruitTitle('L’ASECNA recrute pour le poste de Comptable'), { company: 'ASECNA', title: 'Comptable' })
  assert.deepEqual(splitRecruitTitle('MONUSCO recrute 05 postes'), { company: 'MONUSCO', title: 'MONUSCO recrute 05 postes' })
})

test('JobRapide et AfriqueEmplois : Cameroun et pays voisins seulement', () => {
  const options = { categories: ['Avis de recrutement'] }
  assert.deepEqual(parseJobRapide(rss('Le NRC recrute un Logisticien, Adré, Tchad', options)).map((offer) => offer.country), ['Tchad'])
  assert.deepEqual(parseJobRapide(rss('Le HCR recrute un Logisticien à Dakar', options)), [])
  const site = (code, title) => `<url><loc>https://afriqueemplois.com/${code}/post/45</loc><lastmod>2026-12-22T07:00:00+00:00</lastmod><image:image><image:title>${title}</image:title></image:image></url>`
  const offers = parseAfriqueEmplois(`<urlset>${site('cm', 'NSIA recrute un(e) Comptable')}${site('eg', 'X recrute un Chauffeur')}${site('ga', '')}</urlset>`)
  assert.deepEqual(offers.map((offer) => pick(offer, 'title', 'company', 'country', 'publishedAt')), [['Comptable', 'NSIA', 'Cameroun', '2026-12-22']])
})

test('GoAfrica, UNjobnet et MediaCongo : lieu, entreprise et date', () => {
  const [go] = parseGoAfricaList(`<div><div><a href="https://www.goafricaonline.com/cm/emploi/job-23835-comptable">Comptable</a><div>Posté le 18 déc. 2026</div></div>
    <div><div class="font-bold text-16/[20px]">ACC</div><img src="/circle-flags/flags/cm.svg"><div>Yaoundé</div></div></div>`, 'Cameroun')
  assert.deepEqual(pick(go, 'id', 'title', 'company', 'city', 'publishedAt'), ['goafrica_23835', 'Comptable', 'ACC', 'Yaoundé', '2026-12-18'])
  const row = (country) => `<div class="row job"><a href="/jobs/detail/x-91">Finance Officer</a><a href="/fr/organizations/NRC">NRC</a><a href="/fr/countries/${country}/Yaounde">Yaounde</a><a href="/fr/countries/${country}">${country}</a></div>`
  assert.deepEqual(parseUnjobnetList(row('Cameroon') + row('Denmark'), 'Cameroun', 'Cameroon').map((offer) => pick(offer, 'id', 'company', 'city')), [['unjobnet_91', 'NRC', 'Yaoundé']])
  const [congo] = parseMediaCongo('<table><tr><td></td><td><a href="emploi-1.html"><strong>Comptable</strong><br><strong>OEM1</strong></a></td><td>Memisa</td><td>Kinshasa</td><td>23.12.2026</td><td rel="1"></td></tr></table>')
  assert.deepEqual(pick(congo, 'id', 'title', 'company', 'city', 'publishedAt'), ['mediacongo_1', 'Comptable', 'Memisa', 'Kinshasa', '2026-12-23'])
})

test('flux anglais et télétravail : poste et entreprise, listes et appels d’offres écartés', () => {
  const feed = (title) => parseEnglishFeed(rss(title, { text: 'The position is located in Ikeja, Lagos State.' }), { source: 'MyJobMag', country: 'Nigeria', prefix: 'm' })
  assert.deepEqual(pick(feed('Accountant at Zenith Ltd')[0], 'title', 'company', 'city'), ['Accountant', 'Zenith Ltd', 'Ikeja, Lagos'])
  assert.deepEqual([feed('Job Roles at Zenith Ltd'), feed('Expression of Interest for Suppliers at CRS'), feed('Latest jobs')], [[], [], []])
  const job = { title: 'Accountant', companyName: 'Relm', employmentType: 'Full Time', description: '<p>Hi</p>', pubDate: 1798416000, expiryDate: null, applicationLink: 'https://himalayas.app/x', guid: 'https://himalayas.app/jobs/accountant-1' }
  assert.deepEqual(pick(parseHimalayas(JSON.stringify({ jobs: [job] }))[0], 'id', 'city', 'publishedAt', 'expiresAt'), ['himalayas_accountant-1', 'Télétravail', '2026-12-28', null])
})

test('« plus de 50 sites », écrit partout dans l’application, reste vrai', () => {
  assert.ok(SITE_COUNT > 50, `seulement ${SITE_COUNT} sites`)
  assert.equal(new Set(COUNTRY_SITES.map(({ url }) => new URL(url).hostname)).size, COUNTRY_SITES.length)
})

test('autres pays d’Afrique : offres récentes, sans doublon ; anciennes et sans date écartées', () => {
  const day = (back) => new Date(Date.now() - back * 86400000).toISOString().slice(0, 10)
  const site = COUNTRY_SITES.find(({ name }) => name === 'Ango Emprego')
  const card = (slug, date) => `<li class="job_listing"><a href="https://angoemprego.com/vagas/${slug}/"><h3>Motorista</h3><ul><li class="company"> PISO </li><li class="location">luanda</li></ul></a><time ${date ? `datetime="${date}"` : ''}></time></li>`
  const list = readCountrySite(site, [card('a', day(2)), card('a', day(2)), card('b', day(60)), card('c')].join(''))
  assert.equal(list.length, 1)
  assert.deepEqual(pick(list[0], 'id', 'title', 'company', 'city', 'country', 'url'), ['angoemprego_vagas_a', 'Motorista', 'PISO', 'Luanda', 'Angola', 'https://angoemprego.com/vagas/a/'])
  const now = Date.UTC(2026, 11, 28)
  assert.deepEqual(['24 Décembre', '16 Déc.', '5 janvier', 'demain'].map((text) => nearestFrenchDay(text, now)), ['2026-12-24', '2026-12-16', '2027-01-05', null])
})

test('annonce MinaJobs enregistrée avec toute sa page : le menu du site est retiré', () => {
  const page = 'Toutes les offres WhatsApp Partager\nETemps complet\nPublicité\nCOMMERCIAL\nVendre\n| © https://ga.minajobs.net/\nPublicité\nCOMMENT POSTULER\nÀ rh@agl.ga\nComment postuler\nBoostez votre candidature\n• Comptabilité / Finances15'
  assert.equal(withoutPageMenu(page), 'COMMERCIAL\nVendre\nCOMMENT POSTULER\nÀ rh@agl.ga')
  assert.equal(withoutPageMenu('Vendre\nComment postuler\nPar e-mail'), 'Vendre\nComment postuler\nPar e-mail')
})
