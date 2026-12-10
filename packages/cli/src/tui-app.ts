import { drawBox, type Frame, inset, type Key, paint, split, type StyleInput, text } from 'tui'
import {
  CURRENCIES,
  type Currency,
  type Quote,
  type SortKey,
  askOf,
  bidOf,
  displayName,
  fetchQuotes as defaultFetchQuotes,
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
  fetchHolidayDates as defaultFetchHolidayDates,
  formatTradingHoursCompact,
  isProviderOffHours,
  marketModeLabel,
  resolveTradingHours,
} from './trading-hours.ts'

export const REFRESH_MS = 5 * 60 * 1000
const TABLE_WIDTH = 84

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
  row: '#cbd5e1',
  bright: '#f8fafc',
  border: '#334155',
  buy: '#34d399',
  sell: '#f87171',
  spread: '#60a5fa',
  warn: '#fbbf24',
  rowA: '#111827',
  rowB: '#0b1220',
  danger: '#f87171',
} as const

type Hex = `#${string}`

function style(fg: Hex, bg: Hex = COLORS.bg): StyleInput {
  return { fg, bg }
}

type Hit = { x: number; y: number; columns: number; rows: number; action: () => void }

const WHEEL_ROWS = 3

export type TuiDeps = {
  fetchQuotes?: (currency: Currency) => Promise<Quote[]>
  fetchHolidayDates?: () => Promise<string[]>
  now?: () => Date
}

export type TuiOptions = TuiDeps & {
  initialCurrency: Currency
  /** Asks the host app for another frame after async state changes. */
  redraw: () => void
  /** Called when the user asks to quit (q / Esc). */
  quit: () => void
}

export function resolveInitialCurrency(argv: string[]): Currency {
  for (const arg of argv) {
    const key = arg.toLowerCase().replace(/^\//, '')
    if ((CURRENCIES as readonly string[]).includes(key)) {
      return key as Currency
    }
    if (key === 'dolar' || key === 'dólar') return 'usd'
  }
  return 'usd'
}

function scheduleLabel(q: Quote, marketMode: MarketMode, showOffHours: boolean): string {
  if (q.is24x7) return '24/7'
  if (showOffHours && isProviderOffHours(q, { marketMode })) return 'fuera'
  const hours = resolveTradingHours(q)
  if (hours) return formatTradingHoursCompact(hours)
  return q.usdType || ''
}

function houseNames(houses: string[]): string {
  if (houses.length === 0) return '—'
  if (houses.length <= 3) return houses.join(' · ')
  return `${houses.slice(0, 3).join(' · ')} +${houses.length - 3}`
}

/**
 * The live quotes terminal: plain state, a `view` that draws it, and `keys` that change it.
 * The host (`runApp` or `createTestApp`) owns the terminal.
 */
export function createTui(options: TuiOptions) {
  const fetchQuotes = options.fetchQuotes ?? defaultFetchQuotes
  const fetchHolidayDates = options.fetchHolidayDates ?? (() => defaultFetchHolidayDates())
  const now = options.now ?? (() => new Date())
  const { redraw, quit } = options

  let currency: Currency = options.initialCurrency
  let sort: SortKey = 'buy'
  let rows: Quote[] = []
  let error: string | null = null
  let loading = true
  let updatedAt: Date | null = null
  let holidays: string[] = []
  let marketMode: MarketMode = determineMarketMode(now())
  let only24x7 = false
  let pinned24x7 = false
  let scroll = 0
  let loadSeq = 0
  const timers: ReturnType<typeof setInterval>[] = []
  /** Clickable cells drawn in the last frame. */
  let hits: Hit[] = []

  async function load(silent = false) {
    const seq = ++loadSeq
    const target = currency
    if (!silent) {
      loading = true
      redraw()
    }
    try {
      const data = await fetchQuotes(target)
      if (seq !== loadSeq) return
      rows = data
      error = null
      updatedAt = now()
    } catch (err) {
      if (seq !== loadSeq) return
      error = err instanceof Error ? err.message : String(err)
    } finally {
      if (seq === loadSeq) loading = false
      redraw()
    }
  }

  function syncMarketMode() {
    marketMode = determineMarketMode(now(), holidays)
    if (!pinned24x7) only24x7 = marketMode !== 'normal'
  }

  function setCurrency(next: Currency) {
    if (next === currency) return
    currency = next
    scroll = 0
    rows = []
    void load()
  }

  function start() {
    syncMarketMode()
    void load()
    void fetchHolidayDates()
      .then((dates) => {
        holidays = dates
        syncMarketMode()
        redraw()
      })
      .catch(() => {})
    timers.push(setInterval(() => void load(true), REFRESH_MS))
    timers.push(
      setInterval(() => {
        syncMarketMode()
        redraw()
      }, 1000),
    )
  }

  function dispose() {
    for (const id of timers.splice(0)) clearInterval(id)
  }

  function sortBy(next: SortKey) {
    sort = next
  }

  function toggle24x7() {
    if (currency !== 'usd') return
    pinned24x7 = true
    only24x7 = !only24x7
    scroll = 0
  }

  function mouse(key: Key): boolean {
    const m = key.mouse
    if (!m) return false
    if (m.action === 'scroll-up') {
      scroll -= WHEEL_ROWS
      return true
    }
    if (m.action === 'scroll-down') {
      scroll += WHEEL_ROWS
      return true
    }
    if (m.action !== 'press' || m.button !== 'left') return false
    const hit = hits.find(
      (h) => m.x >= h.x && m.x < h.x + h.columns && m.y >= h.y && m.y < h.y + h.rows,
    )
    if (!hit) return false
    hit.action()
    return true
  }

  function keys(key: Key): boolean {
    if (key.name === 'mouse') return mouse(key)
    if (key.ctrl || key.alt) return false
    const name = key.name === 'char' ? key.text.toLowerCase() : key.name

    switch (name) {
      case 'escape':
      case 'q':
        quit()
        return true
      case 'r':
        void load()
        return true
      case 'tab':
        sort = sort === 'buy' ? 'sell' : 'buy'
        return true
      case 'h':
        toggle24x7()
        return true
      case 'c':
        sort = 'buy'
        return true
      case 'v':
        sort = 'sell'
        return true
      case 's':
        sort = 'spread'
        return true
      case 'n':
        sort = 'name'
        return true
      case 'left': {
        const i = CURRENCIES.indexOf(currency)
        setCurrency(CURRENCIES[(i - 1 + CURRENCIES.length) % CURRENCIES.length]!)
        return true
      }
      case 'right': {
        const i = CURRENCIES.indexOf(currency)
        setCurrency(CURRENCIES[(i + 1) % CURRENCIES.length]!)
        return true
      }
      case 'up':
        scroll -= 1
        return true
      case 'down':
        scroll += 1
        return true
      case 'pageup':
        scroll -= 10
        return true
      case 'pagedown':
        scroll += 10
        return true
      case 'home':
        scroll = 0
        return true
      case 'end':
        scroll = Number.MAX_SAFE_INTEGER
        return true
    }

    const digit = name.match(/^[1-5]$/)?.[0]
    if (digit) {
      const next = CURRENCIES[Number(digit) - 1]
      if (next) setCurrency(next)
      return true
    }
    return false
  }

  function drawCard(
    frame: Frame,
    rect: Frame['rect'],
    title: string,
    value: string,
    houses: string[],
    color: Hex,
  ) {
    const inner = drawBox(frame.cells, rect, {
      border: 'rounded',
      style: frame.styles.style(style(color)),
      title: ` ${title} `,
      titleStyle: frame.styles.style({ ...style(color), bold: true }),
    })
    const body = inset(inner, [0, 1])
    text(frame, body.x, body.y, value, { ...style(COLORS.bright), bold: true }, body)
    text(frame, body.x, body.y + 1, houseNames(houses), style(COLORS.muted), body)
  }

  function hit(rect: Frame['rect'], action: () => void) {
    if (rect.columns > 0 && rect.rows > 0) hits.push({ ...rect, action })
  }

  function view(frame: Frame) {
    hits = []
    paint(frame, frame.rect, style(COLORS.text))

    const filtered = filterQuotes(rows, { currency, only24x7 })
    const sorted = sortQuotes(filtered, sort, sort === 'sell' ? 'sell' : 'buy')
    const buyBestList = tiedBestBuy(filtered)
    const sellBestList = tiedBestSell(filtered)
    const spreadBestList = lowestSpread(filtered)
    const buyBest = buyBestList[0] ?? null
    const sellBest = sellBestList[0] ?? null
    const spreadBest = spreadBestList[0] ?? null
    const showOffHours = currency === 'usd' && marketMode !== 'normal'
    const accent = sort === 'sell' ? COLORS.sell : COLORS.buy

    const elapsed = updatedAt ? now().getTime() - updatedAt.getTime() : 0
    const nextRefreshSec = Math.max(0, Math.ceil((REFRESH_MS - elapsed) / 1000))

    const area = inset(frame.rect, 1)
    const parts = split(area, 'rows', error ? [4, 4, 1, -1, 2] : [4, 4, -1, 2], 1)
    const [header, cards] = parts as [Frame['rect'], Frame['rect']]
    const errorRow = error ? parts[2] : undefined
    const [table, footer] = parts.slice(-2)

    // Header
    const tabLabels = CURRENCIES.map((c, i) =>
      c === currency ? `[${i + 1}:${c.toUpperCase()}]` : ` ${i + 1}:${c.toUpperCase()} `,
    )
    const currencyTabs = tabLabels.join(' ')
    let tabX = header.x
    tabLabels.forEach((label, i) => {
      hit({ x: tabX, y: header.y + 2, columns: label.length, rows: 1 }, () =>
        setCurrency(CURRENCIES[i]!),
      )
      tabX += label.length + 1
    })
    const filterActive = currency === 'usd' && only24x7
    const switchLabel =
      currency === 'usd' ? (only24x7 ? '[●] Solo 24/7  (h)' : '[○] Solo 24/7  (h)') : '24/7 n/a'
    text(frame, header.x, header.y, 'comparadolar.ar', style(COLORS.muted), header)
    text(
      frame,
      header.x,
      header.y + 1,
      `${CURRENCY_TITLES[currency]} (${currency.toUpperCase()})`,
      { ...style(COLORS.bright), bold: true },
      header,
    )
    text(frame, header.x, header.y + 2, currencyTabs, style(COLORS.muted), header)
    if (currency === 'usd') {
      hit({ x: header.x, y: header.y + 3, columns: switchLabel.length, rows: 1 }, toggle24x7)
    }
    text(
      frame,
      header.x,
      header.y + 3,
      `${switchLabel}${showOffHours ? '  ·  fuera de horario bancario' : ''}`,
      style(filterActive ? COLORS.buy : COLORS.muted),
      header,
    )

    // Stat cards
    const [buyCard, sellCard, spreadCard] = split(cards, 'columns', [-1, -1, -1], 1)
    hit(buyCard!, () => sortBy('buy'))
    hit(sellCard!, () => sortBy('sell'))
    hit(spreadCard!, () => sortBy('spread'))
    drawCard(
      frame,
      buyCard!,
      'Mejor para comprar',
      buyBest ? `$ ${formatPrice(askOf(buyBest))}` : '—',
      buyBestList.map(displayName),
      COLORS.buy,
    )
    drawCard(
      frame,
      sellCard!,
      'Mejor para vender',
      sellBest ? `$ ${formatPrice(bidOf(sellBest))}` : '—',
      sellBestList.map(displayName),
      COLORS.sell,
    )
    drawCard(
      frame,
      spreadCard!,
      'Menor Spread',
      spreadBest ? `$ ${formatPrice(spreadOf(spreadBest))}` : '—',
      spreadBestList.map(displayName),
      COLORS.spread,
    )

    if (error && errorRow) {
      text(frame, errorRow.x, errorRow.y, `Error: ${error}`, style(COLORS.danger), errorRow)
    }

    // Quotes table
    const boxInner = drawBox(frame.cells, table!, {
      border: 'single',
      style: frame.styles.style(style(COLORS.border)),
      title: ' Cotizaciones ',
      titleStyle: frame.styles.style(style(COLORS.text)),
    })
    const body = inset(boxInner, [0, 1])
    if (body.rows > 0) {
      const headerHits: [number, number, SortKey][] = [
        [3, 20, 'name'],
        [23, 12, 'buy'],
        [35, 12, 'sell'],
        [47, 19, 'spread'],
      ]
      for (const [dx, columns, key] of headerHits) {
        hit({ x: body.x + dx, y: body.y, columns, rows: 1 }, () => sortBy(key))
      }
      text(
        frame,
        body.x,
        body.y,
        pad('#', 3) +
          pad('Proveedor', 20) +
          padStart('Compras a', 12) +
          padStart('Vendes a', 12) +
          padStart('Spread', 10) +
          padStart('Spread%', 9) +
          pad(' Tipo', 9) +
          pad(' Horario', 9),
        { ...style(COLORS.text), bold: true },
        body,
      )
      text(frame, body.x, body.y + 1, '─'.repeat(TABLE_WIDTH), style(COLORS.border), body)
    }

    const visible = Math.max(0, body.rows - 2)
    scroll = Math.max(0, Math.min(scroll, Math.max(0, sorted.length - visible)))

    for (let line = 0; line < visible; line++) {
      const i = scroll + line
      const q = sorted[i]
      if (!q) break
      const name = displayName(q)
      const off = showOffHours && isProviderOffHours(q, { marketMode })
      const highlight =
        (sort === 'buy' && buyBest && displayName(buyBest) === name) ||
        (sort === 'sell' && sellBest && displayName(sellBest) === name)
      const bg = i % 2 === 0 ? COLORS.rowA : COLORS.rowB
      const y = body.y + 2 + line
      paint(frame, { x: body.x, y, columns: body.columns, rows: 1 }, style(COLORS.row, bg))
      text(
        frame,
        body.x,
        y,
        pad(String(i + 1), 3) +
          pad(name, 20) +
          padStart(formatPrice(askOf(q)), 12) +
          padStart(formatPrice(bidOf(q)), 12) +
          padStart(formatPrice(spreadOf(q)), 10) +
          padStart(formatPct(spreadPctOf(q)), 9) +
          pad(` ${q.usdType || ''}`, 9) +
          pad(` ${scheduleLabel(q, marketMode, showOffHours)}`, 9),
        style(highlight ? accent : off ? COLORS.warn : COLORS.row, bg),
        body,
      )
    }

    // Footer
    const range =
      sorted.length > visible && visible > 0
        ? ` · ${scroll + 1}-${Math.min(sorted.length, scroll + visible)}/${sorted.length}`
        : ''
    const tableMeta = loading
      ? 'cargando…'
      : `${sorted.length} casas · ${SORT_LABELS[sort]} · ${marketModeLabel(marketMode)} · refresh ${nextRefreshSec}s${range}`
    const updated = updatedAt ? updatedAt.toLocaleTimeString('es-AR', { hour12: false }) : '—'
    text(frame, footer!.x, footer!.y, tableMeta, style(COLORS.muted), footer)
    text(
      frame,
      footer!.x,
      footer!.y + 1,
      `Actualizado: ${updated}  ·  auto-refresh 5 min  ·  ←/→ moneda  ↑/↓/rueda scroll  clic/Tab/c/v orden  h 24/7  s spread  n nombre  r refresh  q salir`,
      style(COLORS.muted),
      footer,
    )
  }

  return { view, keys, start, dispose, load }
}
