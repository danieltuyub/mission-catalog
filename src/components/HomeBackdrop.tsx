const PIN = 'M12 2C8.1 2 5 5 5 8.8 5 14 12 22 12 22s7-8 7-13.2C19 5 15.9 2 12 2zm0 9.5a2.7 2.7 0 1 1 0-5.4 2.7 2.7 0 0 1 0 5.4z'

/** The dotted ground of a home band, with a few faint pins (placed by `pins`). Its section must be `relative`. Decorative. */
export default function HomeBackdrop({ pins }: { pins: readonly string[] }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(var(--color-brand-sage)_1px,transparent_1px)] opacity-20 [background-size:22px_22px]" />
      {pins.map((place) => (
        <svg key={place} viewBox="0 0 24 24" className={`absolute fill-brand-sage opacity-20 ${place}`}>
          <path d={PIN} />
        </svg>
      ))}
    </div>
  )
}
