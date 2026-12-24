'use client'
import { useEffect, useState } from 'react'
import Link from 'next/link'

let lastList = '/members'

/** Keeps the filter and search someone was looking at. */
export function rememberMembersList(address: string) { lastList = address }

/** The link on a bio back to the Members page, as they left it. */
export function BackToMembers() {
  const [href, setHref] = useState('/members')
  useEffect(() => setHref(lastList), [])
  return <Link href={href} className="bio-back">← Back to Members</Link>
}
