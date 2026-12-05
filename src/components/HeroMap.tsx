import { WORLD_DOTS, WORLD_PINS, WORLD_VIEWBOX } from './worldDots'

const PIN = 'M12 2C8.1 2 5 5 5 8.8 5 14 12 22 12 22s7-8 7-13.2C19 5 15.9 2 12 2z'

/**
 * Behind the mission: the world in faint dots with a few pins, fainter still under the words. Its section must
 * be `relative`. Decorative.
 */
export default function HeroMap() {
  return (
    <svg
      viewBox={WORLD_VIEWBOX}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 size-full [mask-image:radial-gradient(ellipse_at_center,rgb(0_0_0/0.35)_25%,black_75%)]"
    >
      <path d={WORLD_DOTS} className="stroke-brand-primary opacity-10" strokeWidth="1.3" strokeLinecap="round" />
      {WORLD_PINS.map(([x, y]) => (
        // Half size, the tip on the point.
        <path key={`${x} ${y}`} d={PIN} transform={`translate(${x - 6} ${y - 11}) scale(0.5)`} className="fill-brand-sage opacity-60" />
      ))}
    </svg>
  )
}
