/** Horario comercial (`HH:MM`). `null` = 24/7. */
export type TradingHours = {
  open: string
  close: string
} | null

export type MarketMode = 'normal' | 'after' | 'pre' | 'weekend'

export const DEFAULT_USD_BANK_HOURS: NonNullable<TradingHours> = {
  open: '10:00',
  close: '17:00',
}

const KNOWN_USD_HOURS: Record<string, NonNullable<TradingHours>> = {
  'banco-del-sol': { open: '10:00', close: '15:00' },
  'banco-masventas': { open: '10:00', close: '16:00' },
}

function parseTimeToMinutes(hhmm: string): number {
  const [hoursRaw, minutesRaw] = hhmm.split(':')
  const hours = Number(hoursRaw)
  const minutes = Number(minutesRaw || 0)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return 0
  return hours * 60 + minutes
}

function formatHourLabel(hhmm: string): string {
  if (hhmm.endsWith(':00')) return String(Number.parseInt(hhmm, 10))
  return hhmm
}

export function localDateKey(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function resolveTradingHours(provider: {
  slug?: string
  is24x7?: boolean
  hours?: TradingHours
}): NonNullable<TradingHours> | null {
  if (provider.is24x7) return null
  if (provider.hours) return provider.hours
  if (provider.slug && KNOWN_USD_HOURS[provider.slug]) {
    return KNOWN_USD_HOURS[provider.slug]!
  }
  return DEFAULT_USD_BANK_HOURS
}

export function isWithinTradingHours(
  hours: NonNullable<TradingHours>,
  date = new Date(),
): boolean {
  const minutes = date.getHours() * 60 + date.getMinutes()
  return (
    minutes >= parseTimeToMinutes(hours.open) &&
    minutes < parseTimeToMinutes(hours.close)
  )
}

export function formatTradingHoursCompact(
  hours: NonNullable<TradingHours>,
): string {
  return `${formatHourLabel(hours.open)}-${formatHourLabel(hours.close)}h`
}

export function isProviderOffHours(
  provider: { is24x7?: boolean; hours?: TradingHours; slug?: string },
  options: { marketMode: MarketMode; now?: Date },
): boolean {
  if (provider.is24x7) return false
  if (options.marketMode === 'weekend') return true
  const hours = resolveTradingHours(provider)
  if (!hours) return false
  return !isWithinTradingHours(hours, options.now)
}

export function determineMarketMode(
  now = new Date(),
  holidays: ReadonlySet<string> | readonly string[] = [],
): MarketMode {
  const hours = now.getHours()
  const day = now.getDay()
  const key = localDateKey(now)
  const holidaySet =
    holidays instanceof Set ? holidays : new Set(holidays)

  if (holidaySet.has(key) && hours >= 8 && hours < 20) return 'weekend'
  if ((day === 0 || day === 6) && hours >= 8 && hours < 20) return 'weekend'
  if (hours >= 17 || hours < 5) return 'after'
  if (hours >= 5 && hours < 10) return 'pre'
  return 'normal'
}

export function marketModeLabel(mode: MarketMode): string {
  switch (mode) {
    case 'after':
      return 'after hours'
    case 'pre':
      return 'pre market'
    case 'weekend':
      return 'finde/feriado'
    default:
      return 'mercado abierto'
  }
}

export async function fetchHolidayDates(year = new Date().getFullYear()): Promise<string[]> {
  try {
    const res = await fetch(
      `https://api.argentinadatos.com/v1/feriados/${year}`,
      { headers: { Accept: 'application/json' } },
    )
    if (!res.ok) return []
    const data = await res.json()
    if (!Array.isArray(data)) return []
    return data
      .map((h: { fecha?: string }) => h.fecha)
      .filter((f): f is string => typeof f === 'string')
  } catch {
    return []
  }
}
