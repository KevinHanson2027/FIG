'use client'
import { useState } from 'react'
import Image from 'next/image'
import { FIG_PLACEHOLDER } from '@/lib/members'

const STORAGE = `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/`

/** A headshot shrunk to the size it's shown at (next/image). Fills its parent.
 *  If the small version can't be made it shows the original, and without a
 *  photo the FIG logo. */
export function Headshot({ src, name, sizes, priority }: { src: string | null; name: string; sizes: string; priority?: boolean }) {
  const [step, setStep] = useState<'small' | 'original' | 'none'>('small')
  if (!src || step === 'none') {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={FIG_PLACEHOLDER} alt="" className="is-placeholder" />
  }
  // Photos in the project have spaces in their names, which must be %20 in an address.
  const local = src.startsWith('/') ? new URL(src, 'https://fig').pathname : null
  const canShrink = step === 'small' && (local !== null || src.startsWith(STORAGE))
  return (
    <Image src={local ?? src} alt={name} fill sizes={sizes} priority={priority} unoptimized={!canShrink}
      onError={() => setStep(canShrink ? 'original' : 'none')} />
  )
}
