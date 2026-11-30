#!/usr/bin/env node
/**
 * Robot de collecte des offres d'emploi (lancé toutes les heures par GitHub Actions).
 *
 *   node scripts/collect-jobs.mjs              collecte puis enregistre dans Supabase
 *   node scripts/collect-jobs.mjs --dry-run    collecte et affiche un résumé, sans rien enregistrer
 *   node scripts/collect-jobs.mjs --output offres.json   enregistre aussi le résultat dans un fichier
 *
 * Variables : SUPABASE_URL, SUPABASE_SECRET_KEY (écriture), GEMINI_API_KEY (facultatif, extraction IA),
 *             JOBS_BOT_CONTACT_URL (facultatif, ajouté au User-Agent du robot).
 */
import { writeFile } from 'node:fs/promises'
import '../server/config/env.js'
import { collectOffers, MAX_DAYS } from '../server/jobs/collect.js'
import { isStoreWritable, upsertOffers, findExistingIds, deleteOffersOlderThan } from '../server/jobs/store.js'

const RETENTION_DAYS = 30

const args = process.argv.slice(2)
const dryRun = args.includes('--dry-run')
const outputIndex = args.indexOf('--output')
const outputPath = outputIndex >= 0 ? args[outputIndex + 1] : null

const canWrite = !dryRun && isStoreWritable()
if (!dryRun && !canWrite) {
  console.warn('⚠ SUPABASE_URL / SUPABASE_SECRET_KEY absents : collecte sans enregistrement (équivaut à --dry-run).')
}

const startedAt = Date.now()
const { offers, report } = await collectOffers({
  mode: 'robot',
  maxDays: MAX_DAYS,
  knownIds: canWrite ? findExistingIds : undefined
})

console.log(`\nCollecte terminée en ${Math.round((Date.now() - startedAt) / 1000)} s`)
for (const line of report) {
  console.log(line.ok ? `  ✔ ${line.source.padEnd(14)} ${line.count}` : `  ✘ ${line.source.padEnd(14)} ${line.error}`)
}

const withEmail = offers.filter((offer) => offer.applyEmail).length
const withWhatsapp = offers.filter((offer) => offer.applyWhatsapp).length
const withDeadline = offers.filter((offer) => offer.deadline).length
console.log(`  → ${offers.length} offres · ${withEmail} avec e-mail · ${withWhatsapp} avec WhatsApp · ${withDeadline} avec date limite`)

if (outputPath) {
  await writeFile(outputPath, JSON.stringify(offers, null, 2), 'utf8')
  console.log(`  → fichier écrit : ${outputPath}`)
}

if (canWrite) {
  await upsertOffers(offers)
  await deleteOffersOlderThan(RETENTION_DAYS)
  console.log(`  → Supabase : ${offers.length} offres enregistrées, offres de plus de ${RETENTION_DAYS} jours supprimées`)
}

const listingSources = report.filter((line) => !['pages-detail', 'ia-extraction'].includes(line.source))
if (listingSources.length && listingSources.every((line) => !line.ok)) {
  console.error('✘ Toutes les sources ont échoué.')
  process.exit(1)
}
