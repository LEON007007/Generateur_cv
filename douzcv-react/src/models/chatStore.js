import { useEffect } from 'react'
import { create } from 'zustand'
import { listConversations } from '../controllers/recruitController'
import { toChat } from './recruit'

/** Discussions du compte, partagées par la cloche et l'espace recrutement. `chats` vaut null avant le premier chargement. */
export const useChats = create((set) => ({
  chats: null,
  error: '',
  load: async (me) => {
    try {
      set({ chats: (await listConversations()).map((row) => toChat(row, me)), error: '' })
    } catch (error) {
      set({ error: error.message })
    }
  }
}))

/** Appelle `callback` tout de suite, puis régulièrement, seulement quand la page est visible. */
export function usePolling(callback, ms) {
  useEffect(() => {
    const run = () => { if (!document.hidden) callback() }
    run()
    const timer = window.setInterval(run, ms)
    document.addEventListener('visibilitychange', run)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', run) }
  }, [callback, ms])
}
