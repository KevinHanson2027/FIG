'use client'
import { useEffect, useRef, useState } from 'react'
import { Banknote, Landmark, Layers } from 'lucide-react'
import { logoUrl } from '@/lib/logos'
import type { AssetType } from '@/lib/types'

/** A company's logo beside its ticker. Funds, bonds and cash get a plain icon
 *  so names still line up, and a stock whose logo can't be found gets its
 *  first letter. The name is always next to it, so it's hidden from screen readers. */
export function StockLogo({ symbol, name, type = 'equity', size = 32 }: {
  symbol: string | null
  name: string
  type?: AssetType | 'cash'
  size?: number
}) {
  const src = type === 'cash' ? null : logoUrl(symbol, name, type)
  const [failed, setFailed] = useState<string | null>(null)
  const img = useRef<HTMLImageElement>(null)

  // An image can fail before React is ready to hear about it.
  useEffect(() => {
    if (src && img.current?.complete && img.current.naturalWidth === 0) setFailed(src)
  }, [src])

  const style = size === 32 ? undefined : { width: size, height: size, borderRadius: Math.round(size / 4) }
  if (src && failed !== src) {
    return (
      <span className="stock-logo" style={style} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={img} src={src} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setFailed(src)} />
      </span>
    )
  }
  const Icon = type === 'cash' ? Banknote : type === 'bond' ? Landmark : type === 'equity' ? null : Layers
  return (
    <span className="stock-logo stock-logo-plain" style={style} aria-hidden>
      {Icon ? <Icon size={Math.round(size / 2)} /> : (name || symbol || '?').trim()[0]?.toUpperCase()}
    </span>
  )
}
