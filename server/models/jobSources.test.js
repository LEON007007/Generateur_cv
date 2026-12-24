import test from 'node:test'
import assert from 'node:assert/strict'
import { parseAcpeDetail, parseAcpeList, parseAfricarrieresList, parseFneList, parseJobPosting, parseOnapeList } from './jobSourcesAfrica.model.js'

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
  assert.deepEqual(details, { publishedAt: '2026-12-22', expiresAt: '2027-01-08', description: '• Vendre\n• Écrire à rh@agl.cm', contactEmails: ['rh@agl.cm'], detailsFetched: true })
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
