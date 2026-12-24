'use client'
import { useImageFailed } from '@/components/useImageFailed'

/** A company's logo in a square tile, or its first letter when there is none.
 *  The company's name is always next to it, so it's hidden from screen readers. */
export function CompanyLogo({ src, name }: { src: string | null; name: string }) {
  const { ref, failed, onError } = useImageFailed(src)
  return (
    <span className="company-logo" aria-hidden>
      {src && !failed
        // eslint-disable-next-line @next/next/no-img-element
        ? <img ref={ref} src={src} alt="" width={40} height={40} loading="lazy" decoding="async" onError={onError} />
        : name.trim()[0]?.toUpperCase() ?? '?'}
    </span>
  )
}
