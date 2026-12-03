import { useSyncExternalStore } from 'react'
import { getChatDock, subscribeChatDock } from '../services/chatDock'

export const useChatDock = () => useSyncExternalStore(subscribeChatDock, getChatDock)
