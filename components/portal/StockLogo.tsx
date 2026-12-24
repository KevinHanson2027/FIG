'use client'
import { Banknote, Landmark, Layers } from 'lucide-react'
import { logoUrl } from '@/lib/logos'
import type { AssetType } from '@/lib/types'
import { useImageFailed } from '@/components/useImageFailed'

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
  const { ref, failed, onError } = useImageFailed(src)

  const style = size === 32 ? undefined : { width: size, height: size, borderRadius: Math.round(size / 4) }
  if (src && !failed) {
    return (
      <span className="stock-logo" style={style} aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img ref={ref} src={src} alt="" width={size} height={size} loading="lazy" decoding="async" onError={onError} />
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
