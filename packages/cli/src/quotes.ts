import { clientHeaders } from './client.mjs'
import type { TradingHours } from './trading-hours.ts'

export const API =
  process.env.COMPARADOLAR_API_URL?.replace(/\/$/, '') ||
  'https://api.comparadolar.ar'

export const CURRENCIES = ['usd', 'usdc', 'usdt', 'btc', 'eth'] as const
export type Currency = (typeof CURRENCIES)[number]

export type Quote = {
  slug?: string
  name?: string
  prettyName?: string
  bid?: number | null
  ask?: number | null
  totalBid?: number | null
  totalAsk?: number | null
  usdType?: string | null
  stale?: boolean
  lastSeenAt?: string | null
  is24x7?: boolean
  isBank?: boolean
  hours?: TradingHours
  logoUrl?: string | null
}

export type SortKey = 'buy' | 'sell' | 'spread' | 'name'
export type Mode = 'buy' | 'sell'

export function displayName(q: Quote): string {
  return q.prettyName || q.name || q.slug || '?'
}

export function bidOf(q: Quote): number | null {
  const n = q.bid ?? q.totalBid
  return typeof n === 'number' && n > 0 ? n : null
}

export function askOf(q: Quote): number | null {
  const n = q.ask ?? q.totalAsk
  return typeof n === 'number' && n > 0 ? n : null
}

export function spreadOf(q: Quote): number | null {
  const bid = bidOf(q)
  const ask = askOf(q)
  if (bid == null || ask == null) return null
  return ask - bid
}

/** Spread % sobre el ask (compras a), como en la web. */
export function spreadPctOf(q: Quote): number | null {
  const ask = askOf(q)
  const spread = spreadOf(q)
  if (ask == null || ask <= 0 || spread == null) return null
  return (spread / ask) * 100
}

export function formatPct(n: number | null): string {
  if (n == null) return '—'
  return `${new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  }).format(n)}%`
}

/** PNG/JPEG/WebP directos; SVG (y resto) vía wsrv.nl → PNG, como la web. */
export function logoSrc(
  url: string | null | undefined,
  width = 32,
): string | null {
  if (!url) return null
  if (url.startsWith('data:') || url.startsWith('/')) return url
  try {
    const parsed = new URL(url)
    if (parsed.hostname === 'wsrv.nl' || parsed.hostname === 'images.weserv.nl') {
      return url
    }
    const path = parsed.pathname.toLowerCase()
    if (
      path.endsWith('.png') ||
      path.endsWith('.jpg') ||
      path.endsWith('.jpeg') ||
      path.endsWith('.webp') ||
      path.endsWith('.gif')
    ) {
      return url
    }
  } catch {
    return url
  }
  const params = new URLSearchParams({
    url,
    w: String(Math.ceil(width * 2)),
    output: 'png',
    q: '80',
    fit: 'cover',
    a: 'attention',
  })
  return `https://wsrv.nl/?${params.toString()}`
}

export function isStale(q: Quote, now = Date.now()): boolean {
  if (q.stale === true) return true
  if (q.stale === false) return false
  if (!q.lastSeenAt) return false
  const ms = Date.parse(q.lastSeenAt)
  if (Number.isNaN(ms)) return false
  return now - ms >= 12 * 60 * 60 * 1000
}

export async function fetchQuotes(currency: Currency): Promise<Quote[]> {
  const res = await fetch(`${API}/${currency}`, {
    headers: clientHeaders('cli'),
  })
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText} for ${API}/${currency}`)
  }
  const data = await res.json()
  if (!Array.isArray(data)) return []
  return data.filter((q) => !isStale(q))
}

function cmpName(a: Quote, b: Quote): number {
  return displayName(a).localeCompare(displayName(b), 'es', {
    sensitivity: 'base',
  })
}

/** Como la web: mismo precio → menor spread → nombre. */
function cmpSpreadThenName(a: Quote, b: Quote): number {
  const sa = spreadOf(a)
  const sb = spreadOf(b)
  if (sa == null && sb == null) return cmpName(a, b)
  if (sa == null) return 1
  if (sb == null) return -1
  if (sa !== sb) return sa - sb
  return cmpName(a, b)
}

export function sortQuotes(rows: Quote[], sort: SortKey, mode: Mode): Quote[] {
  const items = [...rows]
  if (sort === 'name') {
    return items.sort(cmpName)
  }
  if (sort === 'spread') {
    return items.sort(cmpSpreadThenName)
  }
  if (sort === 'buy' || (sort !== 'sell' && mode === 'buy')) {
    // Compras a: menor ask; empate → menor spread
    return items.sort((a, b) => {
      const aa = askOf(a)
      const ba = askOf(b)
      if (aa == null && ba == null) return cmpSpreadThenName(a, b)
      if (aa == null) return 1
      if (ba == null) return -1
      if (aa !== ba) return aa - ba
      return cmpSpreadThenName(a, b)
    })
  }
  // Vendes a: mayor bid; empate → menor spread
  return items.sort((a, b) => {
    const ab = bidOf(a)
    const bb = bidOf(b)
    if (ab == null && bb == null) return cmpSpreadThenName(a, b)
    if (ab == null) return 1
    if (bb == null) return -1
    if (ab !== bb) return bb - ab
    return cmpSpreadThenName(a, b)
  })
}

export function formatPrice(n: number | null): string {
  if (n == null) return '—'
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 2,
    minimumFractionDigits: 0,
  }).format(n)
}

export function bestBuy(rows: Quote[]): Quote | null {
  return tiedBestBuy(rows)[0] ?? null
}

export function bestSell(rows: Quote[]): Quote | null {
  return tiedBestSell(rows)[0] ?? null
}

/** Como SummaryCards web: todos los empatados al mejor ask. */
export function tiedBestBuy(rows: Quote[]): Quote[] {
  const candidates = rows.filter((q) => askOf(q) != null)
  if (candidates.length === 0) return []
  const bestAsk = Math.min(...candidates.map((q) => askOf(q)!))
  return candidates
    .filter((q) => askOf(q) === bestAsk)
    .sort((a, b) => cmpSpreadThenName(a, b))
}

/** Como SummaryCards web: todos los empatados al mejor bid. */
export function tiedBestSell(rows: Quote[]): Quote[] {
  const candidates = rows.filter((q) => bidOf(q) != null)
  if (candidates.length === 0) return []
  const bestBid = Math.max(...candidates.map((q) => bidOf(q)!))
  return candidates
    .filter((q) => bidOf(q) === bestBid)
    .sort((a, b) => cmpSpreadThenName(a, b))
}

/** Como SummaryCards web: menor spread absoluto. */
export function lowestSpread(rows: Quote[]): Quote[] {
  const candidates = rows.filter(
    (q) => askOf(q) != null && bidOf(q) != null && spreadOf(q) != null,
  )
  if (candidates.length === 0) return []
  const min = Math.min(...candidates.map((q) => spreadOf(q)!))
  return candidates
    .filter((q) => spreadOf(q) === min)
    .sort(cmpName)
}

/** Como la web: filtro 24/7 solo aplica a USD. */
export function filterQuotes(
  rows: Quote[],
  options: { currency: Currency; only24x7: boolean },
): Quote[] {
  if (!options.only24x7 || options.currency !== 'usd') return rows
  return rows.filter((q) => q.is24x7 === true)
}

export function pad(str: string, width: number): string {
  const s = str.length > width ? `${str.slice(0, width - 1)}…` : str
  return s.padEnd(width, ' ')
}

export function padStart(str: string, width: number): string {
  const s = str.length > width ? `${str.slice(0, width - 1)}…` : str
  return s.padStart(width, ' ')
}
