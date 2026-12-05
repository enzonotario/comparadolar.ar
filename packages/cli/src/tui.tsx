#!/usr/bin/env bun
import { useEffect, useMemo, useState } from 'react'
import { createCliRenderer } from '@opentui/core'
import { createRoot, useKeyboard, useRenderer } from '@opentui/react'
import {
  API,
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
    // tick keeps countdown live
  }, [updatedAt, tick])

  const currencyTabs = CURRENCIES.map((c, i) => {
    const active = c === currency
    return active ? `[${i + 1}:${c.toUpperCase()}]` : ` ${i + 1}:${c.toUpperCase()} `
  }).join(' ')

  const headerBg = '#0f172a'
  const accent = mode === 'buy' ? '#34d399' : '#60a5fa'
  const muted = '#94a3b8'
  const rowA = '#111827'
  const rowB = '#0b1220'

  return (
    <box
      width="100%"
      height="100%"
      flexDirection="column"
      backgroundColor={headerBg}
      padding={1}
      gap={1}
    >
      <box flexDirection="column" gap={0}>
        <text fg="#f8fafc">
          ComparaDólar TUI  ·  {API.replace('https://', '')}
        </text>
        <text fg={muted}>{currencyTabs}</text>
        <text fg={accent}>
          Modo: {mode === 'buy' ? 'QUIERO COMPRAR (venta/ask)' : 'QUIERO VENDER (compra/bid)'}
          {'  '}
          Orden: {SORT_LABELS[sort]}
          {'  '}
          {loading ? 'cargando…' : `${sorted.length} casas`}
          {'  '}
          refresh {nextRefreshSec}s
        </text>
        <text fg={muted}>
          ←/→ moneda  ·  Tab/m modo  ·  c/v/s/n orden  ·  r refresh  ·  q salir
        </text>
      </box>

      <box flexDirection="row" gap={2}>
        <text fg="#34d399">
          Mejor compra:{' '}
          {buyBest
            ? `${displayName(buyBest)} ${formatPrice(askOf(buyBest))}`
            : '—'}
        </text>
        <text fg="#60a5fa">
          Mejor venta:{' '}
          {sellBest
            ? `${displayName(sellBest)} ${formatPrice(bidOf(sellBest))}`
            : '—'}
        </text>
      </box>

      {error ? <text fg="#f87171">Error: {error}</text> : null}

      <box border borderColor="#334155" title=" Cotizaciones " flexGrow={1} padding={1}>
        <scrollbox focused flexGrow={1}>
          <box flexDirection="column">
            <text fg="#e2e8f0">
              {pad('#', 3)}
              {pad('Casa', 22)}
              {padStart('Compra', 12)}
              {padStart('Venta', 12)}
              {padStart('Spread', 10)}
              {pad(' Tipo', 10)}
            </text>
            <text fg="#334155">{'─'.repeat(72)}</text>
            {sorted.map((q, i) => {
              const name = displayName(q)
              const highlight =
                (mode === 'buy' && buyBest && displayName(buyBest) === name) ||
                (mode === 'sell' && sellBest && displayName(sellBest) === name)
              return (
                <text
                  key={`${q.slug || name}-${i}`}
                  fg={highlight ? accent : '#cbd5e1'}
                  bg={i % 2 === 0 ? rowA : rowB}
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

      <text fg={muted}>
        Actualizado:{' '}
        {updatedAt
          ? updatedAt.toLocaleTimeString('es-AR', { hour12: false })
          : '—'}
        {'  '}
        Auto-refresh cada 5 min
      </text>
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
