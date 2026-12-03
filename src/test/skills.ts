import type { Skill } from '../services/profileDetails'

const area = { id: 'a1', nameEs: 'Construcción', nameEn: 'Construction', active: true, position: 1 }

/** One manual skill, one switched off, and a spiritual one. */
export const SKILLS: Skill[] = [
  { id: 'carpentry', category: 'manual', nameEs: 'Carpintería', nameEn: 'Carpentry', active: true, area },
  { id: 'plumbing', category: 'manual', nameEs: 'Plomería', nameEn: 'Plumbing', active: false, area },
  { id: 'teaching', category: 'spiritual', nameEs: 'Enseñar', nameEn: 'Teaching', active: true, area: null },
]
