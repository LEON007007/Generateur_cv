import { generateWithGemini } from './geminiController'
import { normalizeImportedCv } from '../models/cvImportParser'
import { buildTellPrompt, buildTranscribePrompt, readTranscript, TELL_SYSTEM_INSTRUCTION, TRANSCRIBE_SYSTEM_INSTRUCTION } from '../models/tellCv'

const toBase64 = (blob) => new Promise((resolve, reject) => {
  const reader = new FileReader()
  reader.onload = () => resolve(reader.result.split(',')[1])
  reader.onerror = () => reject(reader.error)
  reader.readAsDataURL(blob)
})

/** L'IA écoute l'enregistrement et l'écrit. "" si personne ne parle. context : voir buildTranscribePrompt ; context.reread : relit une voix déjà écrite. */
export async function writeDownVoice(voice, context) {
  return readTranscript(await generateWithGemini({
    prompt: buildTranscribePrompt(context),
    systemInstruction: TRANSCRIBE_SYSTEM_INSTRUCTION,
    maxOutputTokens: 4096,
    name: context?.name,
    reread: context?.reread,
    audio: { mimeType: voice.type, data: await toBase64(voice) }
  }))
}

/** Écrit le CV à partir du récit (« Raconte-toi »). answers : [{ question, answer }]. */
export async function writeCvFromStory(story, answers) {
  const ask = () => generateWithGemini({
    prompt: buildTellPrompt(story, answers),
    systemInstruction: TELL_SYSTEM_INSTRUCTION,
    maxOutputTokens: 4096,
    json: true
  })
  try {
    return normalizeImportedCv(await ask())
  } catch (error) {
    // L'IA a répondu, mais pas dans la forme demandée : un second essai suffit presque toujours.
    if (!(error instanceof SyntaxError)) throw error
  }
  try {
    return normalizeImportedCv(await ask())
  } catch (error) {
    throw error instanceof SyntaxError ? new Error('L’assistant IA a mal répondu. Votre récit est gardé : réessayez.') : error
  }
}
