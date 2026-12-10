import assert from 'node:assert/strict'
import { type TestContext, test } from 'node:test'
import { createTestApp } from 'tui'
import type { Currency, Quote } from '../src/quotes.ts'
import { createTui, resolveInitialCurrency } from '../src/tui-app.ts'

const QUOTES: Record<string, Quote[]> = {
  usd: [
    { slug: 'nacion', prettyName: 'Banco Nación', ask: 1200, bid: 1150, usdType: 'oficial' },
    { slug: 'belo', prettyName: 'Belo', ask: 1180, bid: 1160, usdType: 'mep', is24x7: true },
  ],
  usdt: [{ slug: 'binance', prettyName: 'Binance P2P', ask: 1210, bid: 1190, is24x7: true }],
}

// Weekday mid-morning: market open, so the 24/7 filter starts off.
const NOW = new Date('2026-12-09T11:00:00-03:00')

function setup(t: TestContext, initialCurrency: Currency = 'usd') {
  const fetched: Currency[] = []
  let quitCalls = 0
  let app: ReturnType<typeof createTestApp> | undefined
  const tui = createTui({
    initialCurrency,
    fetchQuotes: async (currency) => {
      fetched.push(currency)
      return QUOTES[currency] ?? []
    },
    fetchHolidayDates: async () => [],
    now: () => NOW,
    redraw: () => app?.frame.redraw(),
    quit: () => quitCalls++,
  })
  app = createTestApp({ columns: 120, rows: 30, view: tui.view, keys: (key) => tui.keys(key), mouse: { motion: false } })
  tui.start()
  t.after(() => tui.dispose())
  return { app, tui, fetched, quits: () => quitCalls }
}

async function flush() {
  await new Promise((resolve) => setImmediate(resolve))
}

test('renders the quotes table and best cards', async (t) => {
  const { app } = setup(t)
  await flush()
  app.settle()
  const screen = app.screen().join('\n')

  assert.match(screen, /Dólar \(USD\)/)
  assert.match(screen, /Mejor para comprar/)
  assert.match(screen, /Banco Nación/)
  assert.match(screen, /Belo/)
  assert.match(screen, /2 casas · compras a↑/)
})

test('switches currency with digits and arrows', async (t) => {
  const { app, fetched } = setup(t)
  await flush()
  app.press('3')
  await flush()
  app.settle()
  assert.match(app.screen().join('\n'), /USDT \(USDT\)/)
  assert.match(app.screen().join('\n'), /Binance P2P/)
  app.press('left')
  await flush()
  assert.deepEqual(fetched, ['usd', 'usdt', 'usdc'])
})

test('toggles the 24/7 filter on USD', async (t) => {
  const { app } = setup(t)
  await flush()
  app.press('h')
  app.settle()
  const screen = app.screen().join('\n')
  assert.match(screen, /\[●\] Solo 24\/7/)
  assert.match(screen, /1 casas/)
  assert.doesNotMatch(screen, /Banco Nación/)
})

test('clicks switch currency, sort and the 24/7 filter', async (t) => {
  const { app, fetched } = setup(t)
  await flush()
  app.settle()

  const vendes = app.find('Vendes a')
  assert.ok(vendes)
  app.click(vendes.x, vendes.y)
  app.settle()
  assert.match(app.screen().join('\n'), /vendes a↓/)

  const toggle = app.find('Solo 24/7')
  assert.ok(toggle)
  app.click(toggle.x, toggle.y)
  app.settle()
  assert.match(app.screen().join('\n'), /\[●\] Solo 24\/7/)

  const tab = app.find('3:USDT')
  assert.ok(tab)
  app.click(tab.x, tab.y)
  await flush()
  app.settle()
  assert.match(app.screen().join('\n'), /Binance P2P/)
  assert.deepEqual(fetched, ['usd', 'usdt'])
})

test('q quits', (t) => {
  const { app, quits } = setup(t)
  app.press('q')
  assert.equal(quits(), 1)
})

test('resolveInitialCurrency', () => {
  assert.equal(resolveInitialCurrency(['usdt']), 'usdt')
  assert.equal(resolveInitialCurrency(['dólar']), 'usd')
  assert.equal(resolveInitialCurrency([]), 'usd')
})
