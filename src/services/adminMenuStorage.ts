const KEY = 'admin-menu-collapsed'

/** Whether the admin menu was left collapsed; null when never chosen (the screen width decides). */
export function loadMenuCollapsed(): boolean | null {
  try {
    const stored = localStorage.getItem(KEY)
    return stored === null ? null : stored === 'true'
  } catch {
    return null
  }
}

export function saveMenuCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(KEY, String(collapsed))
  } catch {
    // Storage may be blocked: the choice then lasts while the panel is open.
  }
}
