import { generateWithGemini } from './geminiController'
import { normalizeImportedCv } from '../models/cvImportParser'
import { buildTellPrompt, TELL_SYSTEM_INSTRUCTION } from '../models/tellCv'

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
