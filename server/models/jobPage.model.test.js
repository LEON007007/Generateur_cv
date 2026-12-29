import test from 'node:test'
import assert from 'node:assert/strict'
import { loadPage, readPage } from './jobPage.model.js'
import { htmlToText } from './jobSourcesAfrica.model.js'

test('une page normale se lit comme avant', () => {
  assert.equal(loadPage('<ul><li class="a">Comptable 😀</li><li>Chauffeur</li></ul>')('li.a').text(), 'Comptable 😀')
  assert.equal(loadPage('<rss><item><title>Comptable</title></item></rss>', { xmlMode: true })('item title').text(), 'Comptable')
})

test('une longue annonce garde toutes ses puces', () => {
  assert.equal(htmlToText('<ul>' + '<li>Tenue des comptes</li>'.repeat(400) + '</ul>').split('\n').length, 400)
})

test('une page piégée est refusée tout de suite', () => {
  for (const options of [undefined, { xmlMode: true }]) {
    assert.throws(() => loadPage('<div>'.repeat(500_000), options), /emboîtés/)
    assert.throws(() => loadPage('<p>x</p>'.repeat(300_000), options), /trop d’éléments/)
  }
  // Une moitié d'emoji mal placée faisait planter la lecture (parse5 avant 8.1.1).
  assert.doesNotThrow(() => loadPage('\ud83d'.repeat(4) + '\udc00'.repeat(1000)))
})

test('le téléchargement s’arrête à 3 Mo, et garde les accents coupés entre deux morceaux', async () => {
  const send = (...chunks) => readPage(new Response(new ReadableStream({ start(stream) { chunks.forEach((chunk) => stream.enqueue(chunk)); stream.close() } })))
  const word = new TextEncoder().encode('Société')
  assert.equal(await send(word.slice(0, 4), word.slice(4)), 'Société')
  const million = new Uint8Array(1_000_000)
  await assert.rejects(send(million, million, million, million), /trop grosse/)
})
