// Which logo belongs to a holding. The logos are saved in public/logos as
// <TICKER>.webp (96 × 96 px), so pages don't depend on a logo service. To add
// or replace one, save the file and list its name in FILES. A stock without a
// file (a new buy) gets its logo from /api/logo, which looks up the company's
// own website icon. Funds, government bonds and cash have none.
import type { AssetType } from '@/lib/types'

/** BRK B, BRK-B and BRK.B are the same share. */
export const symbolKey = (symbol: string | null | undefined) => (symbol ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')

const FILES = new Set(`
21870Q105 A AA AAL AAN AAPL ABBV ABIO ACAS ACB ACCH AEMD AEO AIKI AIMI AKER ALB AMAT AMG AMRN AMZN ANDE APA APLE APT
ARCC ASML ATVI AVGO AWK AXP BA BAC BBY BECN BHI BHP BIDU BIMI BIOL BLUEOWL BP BPY BRKB BWA BYD CALY CASH CAT CB CBRE
CCJ CEG CELG CEO CETX CFG CHEK CLVSQ CNO CNR COP COST CP CPE CPRI CRM CSCO CTB CVC CVSI CVX DAL DHR DIS DLR DOV DYNT
EAF ECOL ED ENVA EQIX ETSY EXEL F FCFS FIT FLEX FLY FNMA FRCB FTK GE GHSI GILD GIS GLBS GLUU GM GME GNTX GNUS GOOG GS
H HAL HBM HD HDS HEPA HPQ HZNP IBM INO INSYQ IRBTQ JAKK JAZZ JBHT JBLU JLL JNJ JPM KEX KEY KIM KKR KMI KNX LAB LAD LAZ
LBRT LEA LGND LMT LNG LNVGY LRCX LSI LULU MA MAR MARK MCD MCK MD MED MELI META MGA MIST MKSI MMP MNST MO MPT MRK MS
MSFT MSI MTSC MTZ MU MYL NAKD NBEVQ NBL NBY NEE NEM NEPT NFLX NIO NKE NKTR NOVN NRF NVDA O OCGN OGI ON OPK OSIS OSK
OTTR PANW PAYS PBI PCAR PEP PFE PG PGC PGR PHIO PIXY PM PODD PVAHQ PXS QLGN QNST QTS QVCGA RDFN REGN RHT RITM RMD ROAD
RPD RRD RTTR RTX SAFE SAIL SAVEQ SBUX SE SNAP SONN SPAQ SPCE SPG ST STAY STNG SVC TGTX TJX TMBR TMO TOL TRN TRPXY TSCO
TSLA TSM TSN TXN UAVS UNH V VEEV VFF VISL VLO VMC VRT VRTX VTVT WDC WELL WFC WM WMT WORX WTRG XAIR XOM XRX YELP
`.trim().split(/\s+/))

/** Another share class of a company that has a file. */
const SAME: Record<string, string> = { GOOGL: 'GOOG', BRKA: 'BRKB' }

/** Bonds have no ticker, so the issuer is matched by name. */
const ISSUERS: [RegExp, string][] = [[/^blue owl\b/i, 'BLUEOWL']]

/** Tickers that are no longer in use or belong to someone else now (SE was
 *  Spectra Energy and is Sea Limited today), with the first word of the name
 *  the file is for. It is only shown when the name matches too. */
const RETIRED: Record<string, string> = {
  AAN: "Aaron's", ABIO: 'ARCA', ACAS: 'American', AIKI: 'Aikido', AIMI: 'AIM', AKER: 'Akers', ATVI: 'Activision',
  BECN: 'Beacon', BHI: 'Baker', BIOL: 'Biolase', BPY: 'Brookfield', CELG: 'Celgene', CEO: 'CNOOC', CHEK: 'Check-Cap',
  CLVSQ: 'Clovis', CPE: 'Callon', CTB: 'Cooper', CVC: 'Cablevision', DYNT: 'Dynatronics', ECOL: 'US', FIT: 'Fitbit',
  FLY: 'Fly', GHSI: 'Guardion', GLUU: 'Glu', GNUS: 'Genius', HDS: 'HD', HZNP: 'Horizon', INSYQ: 'Insys', IRBTQ: 'iRobot',
  LSI: 'Life', MMP: 'Magellan', MTSC: 'MTS', MYL: 'Mylan', NAKD: 'Naked', NBEVQ: 'NewAge', NBL: 'Noble', NBY: 'NovaBay',
  NEPT: 'Neptune', NOVN: 'Novan', NRF: 'NorthStar', PIXY: 'ShiftPixy', PVAHQ: 'Penn', QLGN: 'Qualigen', QTS: 'QTS',
  QVCGA: 'QVC', RDFN: 'Redfin', RHT: 'Red', RRD: 'RR', RTTR: 'Ritter', SAVEQ: 'Spirit', SE: 'Spectra', SONN: 'Sonnet',
  SPAQ: 'Spartan', STAY: 'Extended', TMBR: 'Timber', TRPXY: 'Therapix',
}

const firstWord = (name: string) => name.trim().split(/\s+/)[0]?.toLowerCase() ?? ''

/** The address of a holding's logo, or null when it has none. */
export function logoUrl(symbol: string | null | undefined, name: string, type: AssetType = 'equity'): string | null {
  if (type === 'etf' || type === 'fund') return null
  const typed = symbolKey(symbol)
  const key = SAME[typed] ?? typed
  if (FILES.has(key) && (!RETIRED[key] || firstWord(name) === RETIRED[key].toLowerCase())) return `/logos/${key}.webp`
  const issuer = ISSUERS.find(([match]) => match.test(name))
  if (issuer) return `/logos/${issuer[1]}.webp`
  const ticker = (symbol ?? '').trim().toUpperCase().replace(/[./ ]/g, '-')
  return type === 'equity' && /^[A-Z]{1,6}(-[A-Z]{1,2})?$/.test(ticker) ? `/api/logo/${ticker}` : null
}
