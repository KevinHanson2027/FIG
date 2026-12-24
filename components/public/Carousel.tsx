'use client'
// Slides that take turns in the same place. They move on by themselves, but
// wait while someone points at them, tabs into them or has pressed pause, and
// they don't start for people whose device asks for less motion.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react'

export type Slide = { title: string; body: ReactNode }

/** How long each slide stays. */
const STAY = 6_000
/** How far a finger has to move sideways to change the slide. */
const SWIPE = 40

export function Carousel({ label, slides }: { label: string; slides: Slide[] }) {
  const [at, setAt] = useState(0)
  const [playing, setPlaying] = useState(true)
  const [pointed, setPointed] = useState(false)
  const [focused, setFocused] = useState(false)
  const finger = useRef({ x: 0, y: 0 })
  const count = slides.length
  const moving = playing && !pointed && !focused && count > 1
  const step = (by: number) => setAt(i => (i + by + count) % count)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(false)
  }, [])

  // Starts again whenever the slide changes, so each one gets its full time.
  useEffect(() => {
    if (!moving) return
    const timer = window.setInterval(() => { if (!document.hidden) setAt(i => (i + 1) % count) }, STAY)
    return () => window.clearInterval(timer)
  }, [moving, count, at])

  return (
    <section
      className="carousel" aria-roledescription="carousel" aria-label={label}
      onPointerEnter={e => { if (e.pointerType === 'mouse') setPointed(true) }}
      onPointerLeave={() => setPointed(false)}
      onFocus={e => { if (e.target.matches(':focus-visible')) setFocused(true) }}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(false) }}
    >
      <div
        className="carousel-slides" aria-live={moving ? 'off' : 'polite'}
        onTouchStart={e => { finger.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }}
        onTouchEnd={e => {
          const x = e.changedTouches[0].clientX - finger.current.x
          const y = e.changedTouches[0].clientY - finger.current.y
          if (Math.abs(x) > SWIPE && Math.abs(x) > Math.abs(y)) step(x < 0 ? 1 : -1)
        }}
      >
        {slides.map((s, i) => (
          <div key={i} className={`carousel-slide${i === at ? ' on' : ''}`} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`}>
            {s.body}
          </div>
        ))}
      </div>
      {count > 1 && (
        <div className="carousel-controls">
          <button type="button" aria-label="Previous slide" onClick={() => step(-1)}><ChevronLeft size={22} /></button>
          {slides.map((s, i) => (
            <button key={i} type="button" className="carousel-dot" aria-label={`Slide ${i + 1}: ${s.title}`} aria-current={i === at ? 'true' : undefined} onClick={() => setAt(i)} />
          ))}
          <button type="button" aria-label="Next slide" onClick={() => step(1)}><ChevronRight size={22} /></button>
          <button type="button" aria-label={playing ? 'Pause the slides' : 'Play the slides'} onClick={() => setPlaying(p => !p)}>
            {playing ? <Pause size={16} /> : <Play size={16} />}
          </button>
        </div>
      )}
    </section>
  )
}
