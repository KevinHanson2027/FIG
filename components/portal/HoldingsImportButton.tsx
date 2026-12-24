'use client'
import { useState } from 'react'
import { FileUp } from 'lucide-react'
import { HoldingsImport } from './HoldingsImport'

/** "Update from Fidelity" in the Portfolio header, for co-presidents and the PPG manager. */
export function HoldingsImportButton({ sectors, lastUpload }: { sectors: string[]; lastUpload: string | null }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="ui-btn ui-btn-primary" onClick={() => setOpen(true)}><FileUp size={16} /> Update from Fidelity</button>
      {open && <HoldingsImport sectors={sectors} lastUpload={lastUpload} onClose={() => setOpen(false)} />}
    </>
  )
}
