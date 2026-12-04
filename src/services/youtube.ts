const ID = /^[A-Za-z0-9_-]{11}$/

/** The video id of a YouTube link (watch, youtu.be, shorts, embed, live) or a bare id; null for anything else. */
export function youtubeId(input: string): string | null {
  const text = input.trim()
  if (ID.test(text)) return text
  let url: URL
  try {
    url = new URL(/^https?:\/\//i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }
  const host = url.hostname.replace(/^(www\.|m\.)/, '')
  const [first, second] = url.pathname.split('/').filter(Boolean)
  let id: string | null | undefined
  if (host === 'youtu.be') id = first
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (first === 'watch') id = url.searchParams.get('v')
    else if (first === 'shorts' || first === 'embed' || first === 'live') id = second
  }
  return id && ID.test(id) ? id : null
}

export const youtubeUrl = (id: string) => `https://youtu.be/${id}`
export const youtubeThumbnail = (id: string, size: 'hqdefault' | 'maxresdefault' = 'hqdefault') => `https://i.ytimg.com/vi/${id}/${size}.jpg`
/** The player without tracking cookies, started right away: it is only loaded after a click. */
export const youtubeEmbed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`
