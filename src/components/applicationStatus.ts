import type { ApplicationStatus } from '../services/applications'

export const APPLICATION_CHIP: Record<ApplicationStatus, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  in_review: 'bg-sky-100 text-sky-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
  withdrawn: 'bg-stone-100 text-stone-700',
}
