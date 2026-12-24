'use client'
import { useEffect, useRef, useState } from 'react'

/** Whether an image can't be shown, so something else can take its place.
 *  Put `ref` and `onError` on the <img>. */
export function useImageFailed(src: string | null) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const ref = useRef<HTMLImageElement>(null)

  // An image can fail before React is ready to hear about it.
  useEffect(() => {
    if (src && ref.current?.complete && ref.current.naturalWidth === 0) setFailedSrc(src)
  }, [src])

  return { ref, failed: !src || failedSrc === src, onError: () => setFailedSrc(src) }
}
