#!/usr/bin/env bun
import { useEffect, useMemo, useState } from 'react'
import { createCliRenderer } from '@opentui/core'
import { createRoot, useKeyboard, useRenderer } from '@opentui/react'
import {
  CURRENCIES,
  type Currency,
  type Quote,
  type SortKey,
  askOf,
  bidOf,
  displayName,
  fetchQuotes,
  filterQuotes,
  formatPct,
  formatPrice,
  lowestSpread,
  pad,
  padStart,
  sortQuotes,
  spreadOf,
  spreadPctOf,
  tiedBestBuy,
  tiedBestSell,
} from './quotes.ts'
import {
  type MarketMode,
  determineMarketMode,
  fetchHolidayDates,
  formatTradingHoursCompact,
  isProviderOffHours,
  marketModeLabel,
  resolveTradingHours,
} from './trading-hours.ts'

const REFRESH_MS = 5 * 60 * 1000

const SORT_LABELS: Record<SortKey, string> = {
  buy: 'compras a↑',
  sell: 'vendes a↓',
  spread: 'spread↑',
  name: 'nombre',
}

const CURRENCY_TITLES: Record<Currency, string> = {
  usd: 'Dólar',
  usdc: 'USDC',
  usdt: 'USDT',
  btc: 'Bitcoin',
  eth: 'Ethereum',
}

const COLORS = {
  bg: '#0f172a',
  muted: '#94a3b8',
  text: '#e2e8f0',
  bright: '#f8fafc',
  border: '#334155',
  buy: '#34d399',
  sell: '#f87171',
  spread: '#60a5fa',
  warn: '#fbbf24',
  rowA: '#111827',
  rowB: '#0b1220',
  danger: '#f87171',
}

function StatCard({
  title,
  value,
  houses,
  color,
}: {
  title: string
  value: string
  houses: string[]
  color: string
}) {
  const names =
    houses.length === 0
      ? '—'
      : houses.length <= 3
        ? houses.join(' · ')
        : `${houses.slice(0, 3).join(' · ')} +${houses.length - 3}`
  return (
    <box
      border
      borderStyle="rounded"
      borderColor={color}
      title={` ${title} `}
      titleColor={color}
      flexGrow={1}
      flexBasis={0}
      height={4}
      paddingLeft={1}
      paddingRight={1}
      flexDirection="column"
      backgroundColor={COLORS.bg}
    >
      <text fg={COLORS.bright}>{value}</text>
      <text fg={COLORS.muted}>{names}</text>
    </box>
  )
}

function scheduleLabel(q: Quote, marketMode: MarketMode, showOffHours: boolean): string {
  if (q.is24x7) return '24/7'
  if (showOffHours && isProviderOffHours(q, { marketMode })) return 'fuera'
  const hours = resolveTradingHours(q)
  if (hours) return formatTradingHoursCompact(hours)
  return q.usdType || ''
}

function App({ initialCurrency }: { initialCurrency: Currency }) {
  const renderer = useRenderer()
  const [currency, setCurrency] = useState<Currency>(initialCurrency)
  const [sort, setSort] = useState<SortKey>('buy')
  const [rows, setRows] = useState<Quote[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [tick, setTick] = useState(0)
  const [holidays, setHolidays] = useState<string[]>([])
  const [marketMode, setMarketMode] = useState<MarketMode>(() =>
    determineMarketMode(),
  )
  const [only24x7, setOnly24x7] = useState(false)
  const [pinned24x7, setPinned24x7] = useState(false)

  const load = async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const data = await fetchQuotes(currency)
      setRows(data)
      setError(null)
      setUpdatedAt(new Date())
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void (async () => {
      const dates = await fetchHolidayDates()
      setHolidays(dates)
      const next = determineMarketMode(new Date(), dates)
      setMarketMode(next)
      if (!pinned24x7) setOnly24x7(next !== 'normal')
    })()
  }, [])

  useEffect(() => {
    void load()
    const id = setInterval(() => void load(true), REFRESH_MS)
    return () => clearInterval(id)
  }, [currency])

  useEffect(() => {
    const id = setInterval(() => {
      setTick((t) => t + 1)
      const next = determineMarketMode(new Date(), holidays)
      setMarketMode((prev) => (prev === next ? prev : next))
      if (!pinned24x7) {
        setOnly24x7(next !== 'normal')
      }
    }, 1000)
    return () => clearInterval(id)
  }, [holidays, pinned24x7])

  useKeyboard((key) => {
    if (key.name === 'escape' || key.name === 'q') {
      renderer.destroy()
      return
    }
    if (key.name === 'r') {
      void load()
      return
    }
    if (key.name === 'tab') {
      setSort((s) => (s === 'buy' ? 'sell' : 'buy'))
      return
    }
    if (key.name === 'h') {
      if (currency !== 'usd') return
      setPinned24x7(true)
      setOnly24x7((v) => !v)
      return
    }
    if (key.name === 'c') {
      setSort('buy')
      return
    }
    if (key.name === 'v') {
      setSort('sell')
      return
    }
    if (key.name === 's') {
      setSort('spread')
      return
    }
    if (key.name === 'n') {
      setSort('name')
      return
    }
    if (key.name === 'left') {
      const i = CURRENCIES.indexOf(currency)
      setCurrency(CURRENCIES[(i - 1 + CURRENCIES.length) % CURRENCIES.length]!)
      return
    }
    if (key.name === 'right') {
      const i = CURRENCIES.indexOf(currency)
      setCurrency(CURRENCIES[(i + 1) % CURRENCIES.length]!)
      return
    }
    const digit = key.name?.match(/^[1-5]$/)?.[0]
    if (digit) {
      const idx = Number(digit) - 1
      if (CURRENCIES[idx]) setCurrency(CURRENCIES[idx]!)
    }
  })

  const filtered = useMemo(
    () => filterQuotes(rows, { currency, only24x7 }),
    [rows, currency, only24x7],
  )
  const sorted = useMemo(
    () => sortQuotes(filtered, sort, sort === 'sell' ? 'sell' : 'buy'),
    [filtered, sort],
  )
  const buyBestList = useMemo(() => tiedBestBuy(filtered), [filtered])
  const sellBestList = useMemo(() => tiedBestSell(filtered), [filtered])
  const spreadBestList = useMemo(() => lowestSpread(filtered), [filtered])
  const buyBest = buyBestList[0] ?? null
  const sellBest = sellBestList[0] ?? null
  const showOffHours = currency === 'usd' && marketMode !== 'normal'

  const nextRefreshSec = useMemo(() => {
    if (!updatedAt) return Math.floor(REFRESH_MS / 1000)
    const elapsed = Date.now() - updatedAt.getTime()
    return Math.max(0, Math.ceil((REFRESH_MS - elapsed) / 1000))
  }, [updatedAt, tick])

  const currencyTabs = CURRENCIES.map((c, i) => {
    const active = c === currency
    return active ? `[${i + 1}:${c.toUpperCase()}]` : ` ${i + 1}:${c.toUpperCase()} `
  }).join(' ')

  const accent = sort === 'sell' ? COLORS.sell : COLORS.buy
  const title = `${CURRENCY_TITLES[currency]} (${currency.toUpperCase()})`
  const filterActive = currency === 'usd' && only24x7
  const switchLabel =
    currency === 'usd'
      ? only24x7
        ? '[●] Solo 24/7'
        : '[○] Solo 24/7'
      : '24/7 n/a'

  const tableMeta = loading
    ? 'cargando…'
    : `${sorted.length} casas · ${SORT_LABELS[sort]} · ${marketModeLabel(marketMode)} · refresh ${nextRefreshSec}s`

  return (
    <box
      width="100%"
      height="100%"
      flexDirection="column"
      backgroundColor={COLORS.bg}
      padding={1}
      gap={1}
    >
      <box flexDirection="column" gap={0} flexShrink={0}>
        <text fg={COLORS.muted}>comparadolar.ar</text>
        <text fg={COLORS.bright}>{title}</text>
        <text fg={COLORS.muted}>{currencyTabs}</text>
        <text fg={filterActive ? COLORS.buy : COLORS.muted}>
          {switchLabel}
          {currency === 'usd' ? '  (h)' : ''}
          {showOffHours ? '  ·  fuera de horario bancario' : ''}
        </text>
      </box>

      <box flexDirection="row" gap={1} width="100%" flexShrink={0} height={4}>
        <StatCard
          title="Mejor para comprar"
          value={
            buyBest ? `$ ${formatPrice(askOf(buyBest))}` : '—'
          }
          houses={buyBestList.map(displayName)}
          color={COLORS.buy}
        />
        <StatCard
          title="Mejor para vender"
          value={
            sellBest ? `$ ${formatPrice(bidOf(sellBest))}` : '—'
          }
          houses={sellBestList.map(displayName)}
          color={COLORS.sell}
        />
        <StatCard
          title="Menor Spread"
          value={
            spreadBestList[0]
              ? `$ ${formatPrice(spreadOf(spreadBestList[0]!))}`
              : '—'
          }
          houses={spreadBestList.map(displayName)}
          color={COLORS.spread}
        />
      </box>

      {error ? <text fg={COLORS.danger}>Error: {error}</text> : null}

      <box
        border
        borderColor={COLORS.border}
        title=" Cotizaciones "
        titleColor={COLORS.text}
        flexGrow={1}
        flexShrink={1}
        padding={1}
      >
        <scrollbox focused flexGrow={1}>
          <box flexDirection="column">
            <text fg={COLORS.text}>
              {pad('#', 3)}
              {pad('Proveedor', 20)}
              {padStart('Compras a', 12)}
              {padStart('Vendes a', 12)}
              {padStart('Spread', 10)}
              {padStart('Spread%', 9)}
              {pad(' Tipo', 9)}
              {pad(' Horario', 9)}
            </text>
            <text fg={COLORS.border}>{'─'.repeat(84)}</text>
            {sorted.map((q, i) => {
              const name = displayName(q)
              const off =
                showOffHours && isProviderOffHours(q, { marketMode })
              const highlight =
                (sort === 'buy' && buyBest && displayName(buyBest) === name) ||
                (sort === 'sell' && sellBest && displayName(sellBest) === name)
              return (
                <text
                  key={`${q.slug || name}-${i}`}
                  fg={
                    highlight
                      ? accent
                      : off
                        ? COLORS.warn
                        : '#cbd5e1'
                  }
                  bg={i % 2 === 0 ? COLORS.rowA : COLORS.rowB}
                >
                  {pad(String(i + 1), 3)}
                  {pad(name, 20)}
                  {padStart(formatPrice(askOf(q)), 12)}
                  {padStart(formatPrice(bidOf(q)), 12)}
                  {padStart(formatPrice(spreadOf(q)), 10)}
                  {padStart(formatPct(spreadPctOf(q)), 9)}
                  {pad(` ${q.usdType || ''}`, 9)}
                  {pad(` ${scheduleLabel(q, marketMode, showOffHours)}`, 9)}
                </text>
              )
            })}
          </box>
        </scrollbox>
      </box>

      <box flexDirection="column" gap={0} flexShrink={0}>
        <text fg={COLORS.muted}>{tableMeta}</text>
        <text fg={COLORS.muted}>
          Actualizado:{' '}
          {updatedAt
            ? updatedAt.toLocaleTimeString('es-AR', { hour12: false })
            : '—'}
          {'  ·  '}
          auto-refresh 5 min
          {'  ·  '}
          ←/→ moneda  Tab/c/v orden  h 24/7  s spread  n nombre  r refresh  q salir
        </text>
      </box>
    </box>
  )
}

function resolveInitialCurrency(argv: string[]): Currency {
  for (const arg of argv) {
    const key = arg.toLowerCase().replace(/^\//, '')
    if ((CURRENCIES as readonly string[]).includes(key)) {
      return key as Currency
    }
    if (key === 'dolar' || key === 'dólar') return 'usd'
  }
  return 'usd'
}

const renderer = await createCliRenderer({
  exitOnCtrlC: true,
  targetFps: 30,
})
const root = createRoot(renderer)
root.render(<App initialCurrency={resolveInitialCurrency(process.argv.slice(2))} />)
