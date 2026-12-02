export type DiffKind = 'same' | 'added' | 'removed'

export interface DiffPart {
  kind: DiffKind
  /** The blank before the text, kept out of the highlight. */
  space: string
  text: string
}

interface Word {
  space: string
  word: string
}

const words = (text: string): Word[] => [...text.matchAll(/(\s*)(\S+)/g)].map(([, space, word]) => ({ space, word }))

/**
 * What changed from `before` to `after`, word by word (blanks alone are no change). Where words were
 * replaced, the removed ones come first. Meant for short texts: it compares every word with every word.
 */
export function diffWords(before: string, after: string): DiffPart[] {
  const a = words(before)
  const b = words(after)
  // common[i][j]: how many words a from i and b from j can keep in order.
  const common = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i][j] = a[i].word === b[j].word ? common[i + 1][j + 1] + 1 : Math.max(common[i + 1][j], common[i][j + 1])
    }
  }

  const parts: DiffPart[] = []
  const run: Record<DiffKind, Word[]> = { same: [], removed: [], added: [] }
  const flush = (...kinds: DiffKind[]) => {
    for (const kind of kinds) {
      const [first, ...rest] = run[kind]
      if (!first) continue
      // A word that began its text may now follow another one.
      const space = first.space || (parts.length > 0 ? ' ' : '')
      parts.push({ kind, space, text: first.word + rest.map((w) => w.space + w.word).join('') })
      run[kind] = []
    }
  }

  let i = 0
  let j = 0
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && a[i].word === b[j].word) {
      flush('removed', 'added')
      run.same.push(b[j])
      i++
      j++
    } else {
      flush('same')
      if (j >= b.length || (i < a.length && common[i + 1][j] >= common[i][j + 1])) run.removed.push(a[i++])
      else run.added.push(b[j++])
    }
  }
  flush('same', 'removed', 'added')
  return parts
}
