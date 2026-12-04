import type { MouseEvent } from 'react'

/**
 * For the links to the home page: it opens from the top. Without this, tapping one while already there does
 * nothing (the address does not change), and from another page the scroll stays where it was.
 */
export function openFromTop(e: MouseEvent) {
  // A new tab or window leaves this one alone.
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  window.scrollTo(0, 0)
}
