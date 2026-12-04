import type { Message } from '../types'
import { showToast } from './toast'

/** The conversation panel anchored to the bottom of the site: what it shows, whatever page asked for it. */
export interface ChatTarget {
  otherId: string
  projectId: string | null
  pinId: string | null
  /** Null until the first message opens it. */
  conversationId: string | null
  /** Empty when not known. */
  name: string
  /** What is being talked about. */
  about: string
}

export interface ChatDockState {
  open: boolean
  /** Null: the list of conversations. */
  target: ChatTarget | null
}

type Who = Pick<ChatTarget, 'otherId' | 'projectId' | 'pinId'>

const CLOSED: ChatDockState = { open: false, target: null }

let state = CLOSED
/** What was being written in each conversation. */
const drafts = new Map<string, string>()
/** What had the focus when a page opened a conversation. */
let opener: HTMLElement | null = null
const listeners = new Set<() => void>()
const activity = new Set<() => void>()

function set(next: ChatDockState) {
  state = next
  listeners.forEach((l) => l())
}

export const chatKey = (t: Who) => `${t.otherId} ${t.projectId} ${t.pinId}`

export const getChatDock = () => state

export function subscribeChatDock(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function openChat(target: ChatTarget) {
  opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
  set({ open: true, target })
}

/** From `md` the panel leaves the page in sight; below it takes the whole screen. */
const roomBeside = () => window.matchMedia?.('(min-width: 768px)').matches ?? true

/**
 * After the first message written from a page: its conversation opens in the panel. On a phone, where that would
 * cover the page, only if asked for.
 */
export function followSentMessage(sent: Message, about: string, said: string, see: string) {
  const open = () =>
    openChat({
      otherId: sent.recipient_id,
      projectId: sent.project_id,
      pinId: sent.pin_id,
      conversationId: sent.conversation_id,
      name: '',
      about,
    })
  if (!roomBeside()) return showToast(said, { label: see, onClick: open })
  open()
  showToast(said)
}

export const expandChatDock = () => set({ ...state, open: true })
export const showChatList = () => set({ open: true, target: null })

/** Folds the panel, keeping what it showed, and gives the focus back to whoever opened it. */
export function minimizeChatDock() {
  set({ ...state, open: false })
  if (opener?.isConnected) opener.focus()
  opener = null
}

/** The first message opened the conversation. */
export function setChatConversation(who: Who, conversationId: string) {
  const { target } = state
  if (target && chatKey(target) === chatKey(who) && target.conversationId !== conversationId)
    set({ ...state, target: { ...target, conversationId } })
}

export const chatDraft = (who: Who) => drafts.get(chatKey(who)) ?? ''
export const keepChatDraft = (who: Who, draft: string) => void drafts.set(chatKey(who), draft)

/** Told when something was sent or read in the panel: pages that show that conversation read it again. */
export function onChatActivity(listener: () => void): () => void {
  activity.add(listener)
  return () => activity.delete(listener)
}
export const chatActivity = () => activity.forEach((l) => l())

/** Another account, or nobody: nothing of the previous one stays. */
export function resetChatDock() {
  drafts.clear()
  opener = null
  set(CLOSED)
}
