const PATHS = {
  // The admin sections.
  inicio: 'M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10',
  solicitudes: 'M3 13h5l2 3h4l2-3h5M5 5h14l2 8v6H3v-6z',
  postulaciones: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
  validaciones: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM8 12l3 3 5-6',
  pines: 'M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  proyectos: 'M4 8h16v12H4zM9 8V5h6v3M4 13h16',
  portada: 'M3 4h18v16H3zM10 9l5 3-5 3z',
  zonas: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c2.500 2.5 3.5 5.500 3.5 9s-1 6.500-3.5 9c-2.500-2.5-3.500-5.500-3.5-9s1-6.500 3.500-9z',
  catalogos: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  usuarios: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 3.5a4 4 0 0 1 0 7.5M22 21v-1a5 5 0 0 0-3.5-4.8',
  roles: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4',
  mensajes: 'M21 12a8 8 0 0 1-11.5 7.2L3 21l1.8-6.5A8 8 0 1 1 21 12z',
  contacto: 'M3 6h18v12H3zM3 7l9 6 9-6',
  correos: 'M4 5h16v14H4zM4 8l8 5 8-5M16 17l2 2 4-4',
  auditoria: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2',
  // Catalog groups.
  skills: 'M14.7 6.3a4 4 0 0 0-5.4 5.1L3 17.7V21h3.3l6.3-6.3a4 4 0 0 0 5.1-5.4l-2.6 2.6-2.4-2.4z',
  training: 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.5 3 3 6 3s6-1.5 6-3v-5M22 9v6',
  spiritual: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z',
  // Actions.
  check: 'M5 12l5 5L20 7',
  collapse: 'M11 7l-5 5 5 5M18 7l-5 5 5 5',
  down: 'M6 9l6 6 6-6',
  edit: 'M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4M13.5 6.5l4 4',
  plus: 'M12 5v14M5 12h14',
  grip: 'M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01',
} as const

export type IconName = keyof typeof PATHS

/** Decorative: whatever holds it carries the text. */
export default function Icon({ name, className = 'size-4' }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'grip' ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
