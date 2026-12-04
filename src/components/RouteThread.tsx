import { useEffect, useRef, useState } from 'react'

const canObserve = () => typeof IntersectionObserver !== 'undefined'

/**
 * A stretch of the dotted route that ties the home page together: straight, ending in a dot, drawn downwards
 * the first time it comes into view (already drawn with reduced motion). It goes at the top of a section and
 * hangs half over the one above, so it reads as joining the two. Decorative.
 */
export default function RouteThread({ start = false }: { start?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  const [drawn, setDrawn] = useState(() => !canObserve())

  useEffect(() => {
    if (drawn || !box.current) return
    const observer = new IntersectionObserver(
      (entries) => entries.some((e) => e.isIntersecting) && setDrawn(true),
      // Not at the very edge of the screen: the drawing should be seen.
      { rootMargin: '0px 0px -10% 0px' },
    )
    observer.observe(box.current)
    return () => observer.disconnect()
  }, [drawn])

  return (
    // The box takes the lower half; the drawing overflows it upwards. Not a negative margin: that would collapse
    // into the section's and drag its background up along with the thread.
    <div ref={box} aria-hidden="true" className="pointer-events-none relative z-10 h-7 md:h-10">
      <div className="absolute inset-x-0 bottom-0 flex justify-center">
        {/* The observed box stays whole; what is clipped away is the drawing. */}
        <div className={`transition-[clip-path] duration-1000 ease-out motion-reduce:[clip-path:none] motion-reduce:transition-none ${drawn ? '[clip-path:inset(0_0_0_0)]' : '[clip-path:inset(0_0_100%_0)]'}`}>
          <svg viewBox="0 0 16 80" className="block h-14 w-4 text-brand-sage md:h-20" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round">
            {start && <circle cx="8" cy="4" r="3.5" fill="currentColor" stroke="none" />}
            <path d="M8 4V64.5" strokeDasharray="0.1 9.9" />
            <circle cx="8" cy="74" r="5" fill="currentColor" stroke="none" />
          </svg>
        </div>
      </div>
    </div>
  )
}
