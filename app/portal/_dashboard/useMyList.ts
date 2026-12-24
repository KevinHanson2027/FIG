'use client'
// Each member's own list of markets on the Dashboard. It's kept with their
// sign-in account, so it's the same on every device and nobody else sees it.
import { useEffect, useState } from 'react'
import { isSymbol } from '@/lib/markets'
import { createClient } from '@/lib/supabase/client'
import { friendlyError, useToast } from '@/components/portal/feedback'

/** It travels with every page request inside the sign-in cookie, so it stays short. */
const MOST = 30

const clean = (v: unknown) => (Array.isArray(v) ? [...new Set(v.map(s => String(s).toUpperCase()).filter(isSymbol))].slice(0, MOST) : [])

export function useMyList() {
  const [symbols, setSymbols] = useState<string[]>([])
  const [ready, setReady] = useState(false)
  const toast = useToast()

  useEffect(() => {
    let current = true
    createClient().auth.getUser().then(({ data }) => {
      if (!current || !data.user) return
      setSymbols(clean(data.user.user_metadata?.watchlist))
      setReady(true)
    })
    return () => { current = false }
  }, [])

  async function toggle(symbol: string) {
    const before = symbols
    const next = before.includes(symbol) ? before.filter(s => s !== symbol) : [...before, symbol]
    if (next.length > MOST) return toast.error(`Your list holds ${MOST}. Take one off first.`)
    setSymbols(next)
    const { error } = await createClient().auth.updateUser({ data: { watchlist: next } })
    if (error) {
      setSymbols(before)
      toast.error(friendlyError(error))
    }
  }

  return { symbols, ready, toggle }
}
