#!/usr/bin/env bun
import { useEffect, useMemo, useState } from 'react'
import { createCliRenderer } from '@opentui/core'
import { createRoot, useKeyboard, useRenderer } from '@opentui/react'
import {
  CURRENCIES,
  type Currency,
  type Mode,
  type Quote,
  type SortKey,
  askOf,
  bestBuy,
  bestSell,
  bidOf,
  displayName,
  fetchQuotes,
  formatPrice,
  pad,
  padStart,
  sortQuotes,
  spreadOf,
} from './quotes.ts'

const REFRESH_MS = 5 * 60 * 1000

const SORT_LABELS: Record<SortKey, string> = {
  buy: 'compra↑',
  sell: 'venta↓',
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
  sell: '#60a5fa',
  rowA: '#111827',
  rowB: '#0b1220',
  danger: '#f87171',
}

function StatCard({
  title,
  house,
  price,
  color,
}: {
  title: string
  house: string
  price: string
  color: string
}) {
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
      <text fg={COLORS.muted}>{house}</text>
      <text fg={color}>{price}</text>
    </box>
  )
}

function App({ initialCurrency }: { initialCurrency: Currency }) {
  const renderer = useRenderer()
  const [currency, setCurrency] = useState<Currency>(initialCurrency)
  const [mode, setMode] = useState<Mode>('buy')
  const [sort, setSort] = useState<SortKey>('buy')
  const [rows, setRows] = useState<Quote[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [tick, setTick] = useState(0)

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
    void load()
    const id = setInterval(() => void load(true), REFRESH_MS)
    return () => clearInterval(id)
  }, [currency])

  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), 1000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    setSort(mode === 'buy' ? 'buy' : 'sell')
  }, [mode])

  useKeyboard((key) => {
    if (key.name === 'escape' || key.name === 'q') {
      renderer.destroy()
      return
    }
    if (key.name === 'r') {
      void load()
      return
    }
    if (key.name === 'tab' || key.name === 'm') {
      setMode((m) => (m === 'buy' ? 'sell' : 'buy'))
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

  const sorted = useMemo(
    () => sortQuotes(rows, sort, mode),
    [rows, sort, mode],
  )
  const buyBest = useMemo(() => bestBuy(rows), [rows])
  const sellBest = useMemo(() => bestSell(rows), [rows])

  const nextRefreshSec = useMemo(() => {
    if (!updatedAt) return Math.floor(REFRESH_MS / 1000)
    const elapsed = Date.now() - updatedAt.getTime()
    return Math.max(0, Math.ceil((REFRESH_MS - elapsed) / 1000))
  }, [updatedAt, tick])

  const currencyTabs = CURRENCIES.map((c, i) => {
    const active = c === currency
    return active ? `[${i + 1}:${c.toUpperCase()}]` : ` ${i + 1}:${c.toUpperCase()} `
  }).join(' ')

  const accent = mode === 'buy' ? COLORS.buy : COLORS.sell
  const title = `${CURRENCY_TITLES[currency]} (${currency.toUpperCase()})`
  const modeLabel = mode === 'buy' ? 'QUIERO COMPRAR' : 'QUIERO VENDER'
  const status = loading
    ? 'cargando…'
    : `${sorted.length} casas · ${SORT_LABELS[sort]} · refresh ${nextRefreshSec}s`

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
        <text fg={accent}>
          {modeLabel}
          {'  '}
          {status}
        </text>
      </box>

      <box flexDirection="row" gap={2} width="100%" flexShrink={0} height={4}>
        <StatCard
          title="Mejor compra"
          house={buyBest ? displayName(buyBest) : '—'}
          price={buyBest ? `$ ${formatPrice(askOf(buyBest))}` : '—'}
          color={COLORS.buy}
        />
        <StatCard
          title="Mejor venta"
          house={sellBest ? displayName(sellBest) : '—'}
          price={sellBest ? `$ ${formatPrice(bidOf(sellBest))}` : '—'}
          color={COLORS.sell}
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
              {pad('Casa', 22)}
              {padStart('Compra', 12)}
              {padStart('Venta', 12)}
              {padStart('Spread', 10)}
              {pad(' Tipo', 10)}
            </text>
            <text fg={COLORS.border}>{'─'.repeat(72)}</text>
            {sorted.map((q, i) => {
              const name = displayName(q)
              const highlight =
                (mode === 'buy' && buyBest && displayName(buyBest) === name) ||
                (mode === 'sell' && sellBest && displayName(sellBest) === name)
              return (
                <text
                  key={`${q.slug || name}-${i}`}
                  fg={highlight ? accent : '#cbd5e1'}
                  bg={i % 2 === 0 ? COLORS.rowA : COLORS.rowB}
                >
                  {pad(String(i + 1), 3)}
                  {pad(name, 22)}
                  {padStart(formatPrice(bidOf(q)), 12)}
                  {padStart(formatPrice(askOf(q)), 12)}
                  {padStart(formatPrice(spreadOf(q)), 10)}
                  {pad(` ${q.usdType || (q.is24x7 ? '24/7' : '')}`, 10)}
                </text>
              )
            })}
          </box>
        </scrollbox>
      </box>

      <box flexDirection="column" gap={0} flexShrink={0}>
        <text fg={COLORS.muted}>
          Actualizado:{' '}
          {updatedAt
            ? updatedAt.toLocaleTimeString('es-AR', { hour12: false })
            : '—'}
          {'  ·  '}
          auto-refresh 5 min
          {'  ·  '}
          ←/→ moneda  Tab/m modo  c/v/s/n orden  r refresh  q salir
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
