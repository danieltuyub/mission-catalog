import { tError } from '../i18n'
import type { Message } from '../types'
import { supabase } from './supabaseClient'

const TABLE = 'messages'
/** The database enforces the same limit. */
export const MAX_MESSAGE_LENGTH = 2000

const FAILED = () => tError('messageFailed')
const NO_CONTACT = () => tError('noProjectContact')
const NO_PIN_CONTACT = () => tError('noPinContact')
const DENIED = () => tError('messageDenied')
const PERMISSION_DENIED = '42501'
const NOT_NULL_VIOLATION = '23502'

/**
 * Writes to whoever created the project: the database picks the recipient, the sender
 * and the sender's name, so the client only sends the project and the text.
 * Errors carry a message ready to show.
 */
export async function sendProjectMessage(projectId: string, body: string): Promise<Message> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ project_id: projectId, body: body.trim() })
    .select()
    .single()

  if (error) {
    if (error.code === NOT_NULL_VIOLATION) throw new Error(NO_CONTACT())
    throw new Error(error.code === PERMISSION_DENIED ? DENIED() : FAILED())
  }
  return data as Message
}

/** Writes to the pin's contact: the database picks the recipient, the sender and the thread (one per pair and pin). */
export async function sendPinMessage(pinId: string, body: string): Promise<Message> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ pin_id: pinId, body: body.trim() })
    .select()
    .single()

  if (error) {
    if (error.code === NOT_NULL_VIOLATION) throw new Error(NO_PIN_CONTACT())
    // A profile pin that got hidden meanwhile.
    if (error.message?.includes('pin_unavailable')) throw new Error(tError('pinUnavailable'))
    throw new Error(error.code === PERMISSION_DENIED ? DENIED() : FAILED())
  }
  return data as Message
}

/** What the inbox shows for a conversation. */
export interface ConversationSummary {
  id: string
  /** The other person. */
  otherId: string
  projectId: string | null
  projectName: string | null
  pinId: string | null
  pinTitle: string | null
  /** The other person's name, when they have written in this conversation. */
  otherName: string
  lastMessage: { body: string; fromMe: boolean; createdAt: string } | null
  lastMessageAt: string
  unread: number
}

interface ConversationRow {
  id: string
  user_a: string
  user_b: string
  project_id: string | null
  pin_id: string | null
  last_message_at: string
  projects: { name: string } | { name: string }[] | null
  pins: { title: string } | { title: string }[] | null
  messages: { body: string; sender_id: string; sender_name: string; created_at: string }[]
}

const LOAD_FAILED = () => tError('loadMessages')
/** Most recent conversations and messages shown; older ones stay out for now. */
const MAX_CONVERSATIONS = 50
const MAX_THREAD_MESSAGES = 200

/** The user's conversations, latest activity first, with the last message and the unread count. */
export async function listConversations(userId: string): Promise<ConversationSummary[]> {
  const [conversations, unread] = await Promise.all([
    supabase
      .from('conversations')
      .select('id, user_a, user_b, project_id, pin_id, last_message_at, projects(name), pins(title), messages(body, sender_id, sender_name, created_at)')
      // Admins can read every conversation: the inbox is still only the ones they take part in.
      .or(`user_a.eq.${userId},user_b.eq.${userId}`)
      .order('last_message_at', { ascending: false })
      .limit(MAX_CONVERSATIONS)
      .order('created_at', { referencedTable: 'messages', ascending: false })
      .limit(1, { referencedTable: 'messages' }),
    supabase.from(TABLE).select('conversation_id').eq('recipient_id', userId).is('read_at', null),
  ])
  if (conversations.error || unread.error) throw new Error(LOAD_FAILED())

  const unreadBy = new Map<string, number>()
  for (const row of unread.data ?? []) {
    const id = row.conversation_id as string
    unreadBy.set(id, (unreadBy.get(id) ?? 0) + 1)
  }

  return (conversations.data as unknown as ConversationRow[]).map((row) => {
    const project = Array.isArray(row.projects) ? row.projects[0] : row.projects
    const pin = Array.isArray(row.pins) ? row.pins[0] : row.pins
    const last = row.messages[0]
    const fromMe = last?.sender_id === userId
    return {
      id: row.id,
      otherId: row.user_a === userId ? row.user_b : row.user_a,
      projectId: row.project_id,
      projectName: project?.name ?? null,
      pinId: row.pin_id,
      pinTitle: pin?.title ?? null,
      otherName: last && !fromMe ? last.sender_name : '',
      lastMessage: last ? { body: last.body, fromMe, createdAt: last.created_at } : null,
      lastMessageAt: row.last_message_at,
      unread: unreadBy.get(row.id) ?? 0,
    }
  })
}

/** The user's direct conversation (no project, no pin) with each person: its id and what is unread. */
export async function listDirectThreads(userId: string): Promise<Map<string, { id: string; unread: number }>> {
  const [conversations, unread] = await Promise.all([
    supabase
      .from('conversations')
      .select('id, user_a, user_b')
      .is('project_id', null)
      .is('pin_id', null)
      .or(`user_a.eq.${userId},user_b.eq.${userId}`)
      // The database writes into the oldest one of a pair.
      .order('created_at', { ascending: true }),
    supabase.from(TABLE).select('conversation_id').eq('recipient_id', userId).is('read_at', null),
  ])
  if (conversations.error || unread.error) throw new Error(LOAD_FAILED())

  const threads = new Map<string, { id: string; unread: number }>()
  for (const row of conversations.data as { id: string; user_a: string; user_b: string }[]) {
    const other = row.user_a === userId ? row.user_b : row.user_a
    if (threads.has(other)) continue
    threads.set(other, { id: row.id, unread: (unread.data ?? []).filter((m) => m.conversation_id === row.id).length })
  }
  return threads
}

export interface ProjectThread {
  id: string
  last: { body: string; fromMe: boolean; createdAt: string } | null
  unread: number
}

/** The user's conversation with one person about a project; null while neither has written. */
export async function getProjectThread(userId: string, otherId: string, projectId: string): Promise<ProjectThread | null> {
  const pair = [userId, otherId]
  const { data, error } = await supabase
    .from('conversations')
    .select('id, messages(body, sender_id, created_at)')
    .in('user_a', pair)
    .in('user_b', pair)
    .eq('project_id', projectId)
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(1, { referencedTable: 'messages' })
    .maybeSingle()
  if (error) throw new Error(LOAD_FAILED())
  if (!data) return null
  const row = data as { id: string; messages: { body: string; sender_id: string; created_at: string }[] }
  const unread = await supabase
    .from(TABLE)
    .select('id', { count: 'exact', head: true })
    .eq('conversation_id', row.id)
    .eq('recipient_id', userId)
    .is('read_at', null)
  if (unread.error) throw new Error(LOAD_FAILED())
  const last = row.messages[0]
  return {
    id: row.id,
    last: last ? { body: last.body, fromMe: last.sender_id === userId, createdAt: last.created_at } : null,
    unread: unread.count ?? 0,
  }
}

/** A conversation's messages, oldest first (the latest ones when it is long). */
export async function listThread(conversationId: string): Promise<Message[]> {
  const { data, error } = await supabase
    .from(TABLE)
    .select('*')
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: false })
    .limit(MAX_THREAD_MESSAGES)
  if (error) throw new Error(LOAD_FAILED())
  return (data as Message[]).reverse()
}

/** Replies in an existing conversation: the database still sets the sender and the thread. */
export async function sendReply(to: { otherId: string; projectId: string | null; pinId: string | null }, body: string): Promise<Message> {
  const { data, error } = await supabase
    .from(TABLE)
    .insert({ recipient_id: to.otherId, project_id: to.projectId, pin_id: to.pinId, body: body.trim() })
    .select()
    .single()
  if (error) throw new Error(error.code === PERMISSION_DENIED ? DENIED() : FAILED())
  return data as Message
}

/** Marks what the user received in this conversation as read. */
export async function markConversationRead(conversationId: string, userId: string): Promise<void> {
  const { error } = await supabase
    .from(TABLE)
    .update({ read_at: new Date().toISOString() })
    .eq('conversation_id', conversationId)
    .eq('recipient_id', userId)
    .is('read_at', null)
  if (error) throw new Error(error.message)
}

/** A conversation as moderators see it: both people, no unread counts. */
export interface ModerationConversation {
  id: string
  userA: string
  userB: string
  projectId: string | null
  projectName: string | null
  pinId: string | null
  pinTitle: string | null
  lastBody: string
  lastMessageAt: string
}

/** Every conversation, latest activity first (admins only: the database refuses anyone else). */
export async function listAllConversations(): Promise<ModerationConversation[]> {
  const { data, error } = await supabase
    .from('conversations')
    .select('id, user_a, user_b, project_id, pin_id, last_message_at, projects(name), pins(title), messages(body, created_at)')
    .order('last_message_at', { ascending: false })
    .limit(MAX_CONVERSATIONS * 4)
    .order('created_at', { referencedTable: 'messages', ascending: false })
    .limit(1, { referencedTable: 'messages' })
  if (error) throw new Error(tError('loadConversations'))
  return (data as unknown as (Omit<ConversationRow, 'messages'> & { messages: { body: string }[] })[]).map((row) => {
    const project = Array.isArray(row.projects) ? row.projects[0] : row.projects
    const pin = Array.isArray(row.pins) ? row.pins[0] : row.pins
    return {
      id: row.id,
      userA: row.user_a,
      userB: row.user_b,
      projectId: row.project_id,
      projectName: project?.name ?? null,
      pinId: row.pin_id,
      pinTitle: pin?.title ?? null,
      lastBody: row.messages[0]?.body ?? '',
      lastMessageAt: row.last_message_at,
    }
  })
}
