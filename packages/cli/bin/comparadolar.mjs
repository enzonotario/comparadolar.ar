#!/usr/bin/env node
/**
 * CLI oficial de ComparaDólar — https://api.comparadolar.ar
 *
 * Cotizaciones:
 *   comparadolar usd | dolar
 *   comparadolar usdt | btc | eth | usdc
 *
 * Conversor:
 *   comparadolar convertir 100 usd
 *   comparadolar convert 50 usdt --a ars
 *   comparadolar 100 usd
 *
 * Terminal (tui — https://tui-sdk.dev):
 *   comparadolar tui | terminal | live [usd|usdt|…]
 *
 * Otros:
 *   comparadolar salud | health | estado
 *   comparadolar ayuda | help
 *   comparadolar openapi
 */

import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { clientHeaders } from '../src/client.mjs'

const API =
  process.env.COMPARADOLAR_API_URL?.replace(/\/$/, '') ||
  'https://api.comparadolar.ar'

/** @type {Record<string, string>} */
const CURRENCY_ALIASES = {
  usd: 'usd',
  dolar: 'usd',
  dólar: 'usd',
  usdc: 'usdc',
  usdt: 'usdt',
  btc: 'btc',
  bitcoin: 'btc',
  eth: 'eth',
  ethereum: 'eth',
  ars: 'ars',
  peso: 'ars',
  pesos: 'ars',
}

const CURRENCIES = ['usd', 'usdc', 'usdt', 'btc', 'eth']

const HELP = `comparadolar — CLI de ComparaDólar (cotizaciones USD/crypto en Argentina)

Cotizaciones (moneda directa):
  comparadolar usd | dolar
  comparadolar usdt | usdc | btc | eth

Conversor (por defecto a ARS):
  comparadolar convertir 100 usd
  comparadolar convert 50 usdt
  comparadolar 100 usd
  comparadolar convertir 100000 ars --a usd
  comparadolar convertir 100 usd --casa balanz

Modo terminal (live, tabla, ordenar):
  comparadolar tui
  comparadolar terminal usdt
  comparadolar live dolar
  (requiere Node.js ≥24 o Bun)

MCP (Model Context Protocol, stdio):
  comparadolar mcp
  (para Cursor, Claude Desktop, VS Code, etc. — https://comparadolar.ar/mcp)

Otros:
  salud | health | estado     estado de la API
  openapi                     resumen del OpenAPI
  ayuda | help                esta ayuda

Flags:
  --json                      salida JSON (scripts/agentes)
  --casa <slug>               filtrar por casa (ej. balanz, nacion)
  --a <moneda>                destino del conversor (default: ars)

Env:
  COMPARADOLAR_API_URL        base URL (default ${API})
`

/** tui (https://tui-sdk.dev) needs Node.js ≥24 (or Bun). */
const MIN_NODE_MAJOR = 24

async function runTui(args) {
  const nodeMajor = Number(process.versions.node.split('.')[0])
  if (!process.versions.bun && nodeMajor < MIN_NODE_MAJOR) {
    // Older Node: re-run this CLI under Bun when it's on PATH.
    const bun = spawnSync('bun', [fileURLToPath(import.meta.url), 'tui', ...args], {
      stdio: 'inherit',
      env: process.env,
    })
    if (!bun.error) {
      process.exitCode = bun.status ?? 1
      return
    }
    console.error(
      `El modo terminal necesita Node.js ≥${MIN_NODE_MAJOR} o Bun (tenés Node ${process.versions.node}).\n` +
        `Actualizá Node (https://nodejs.org) y probá de nuevo: comparadolar tui`,
    )
    process.exitCode = 1
    return
  }
  const here = dirname(fileURLToPath(import.meta.url))
  // Node won't strip TS types under node_modules, so installed copies run the
  // prebuilt dist/*.js; in the repo (or under Bun) run src/*.ts so edits apply.
  const source = join(here, '../src/tui.ts')
  const built = join(here, '../dist/tui.js')
  const installed = here.split(sep).includes('node_modules')
  const entry =
    (installed && !process.versions.bun) || !existsSync(source) ? built : source
  const { runTui: run } = await import(pathToFileURL(entry).href)
  process.exitCode = await run(args)
}

function parseArgs(argv) {
  const positionals = []
  /** @type {Record<string, string | boolean>} */
  const flags = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    // pnpm/npm a veces reenvían el separador `--`
    if (a === '--') continue
    if (a === '--json') {
      flags.json = true
      continue
    }
    if (a === '--casa' || a === '--house') {
      flags.casa = argv[++i]
      continue
    }
    if (a === '--a' || a === '--to') {
      flags.to = argv[++i]
      continue
    }
    if (a.startsWith('--')) {
      throw new Error(`Flag desconocido: ${a}`)
    }
    positionals.push(a)
  }
  return { positionals, flags }
}

function resolveCurrency(raw) {
  if (!raw) return null
  const key = raw.toLowerCase()
  return CURRENCY_ALIASES[key] || null
}

async function getJson(path) {
  const res = await fetch(`${API}${path}`, {
    headers: clientHeaders('cli'),
  })
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText} for ${API}${path}`)
  }
  return res.json()
}

function filterCasa(rows, casa) {
  if (!casa || !Array.isArray(rows)) return rows
  const needle = casa.toLowerCase()
  const filtered = rows.filter((row) => {
    const slug = String(row.slug || row.name || '').toLowerCase()
    const pretty = String(row.prettyName || '').toLowerCase()
    return slug.includes(needle) || pretty.includes(needle)
  })
  if (filtered.length === 0) {
    throw new Error(`No hay cotizaciones para --casa ${casa}`)
  }
  return filtered
}

function median(nums) {
  const sorted = [...nums].filter((n) => typeof n === 'number' && Number.isFinite(n)).sort((a, b) => a - b)
  if (sorted.length === 0) return null
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid]
}

function formatMoney(n, currency) {
  if (n == null || !Number.isFinite(n)) return '-'
  if (currency === 'ars') {
    return new Intl.NumberFormat('es-AR', {
      style: 'currency',
      currency: 'ARS',
      maximumFractionDigits: 2,
    }).format(n)
  }
  return new Intl.NumberFormat('es-AR', {
    maximumFractionDigits: 8,
  }).format(n)
}

function printQuotes(rows, { json = false } = {}) {
  if (json) {
    console.log(JSON.stringify(rows, null, 2))
    return
  }
  if (!Array.isArray(rows)) {
    console.log(JSON.stringify(rows, null, 2))
    return
  }
  for (const row of rows) {
    const name = row.prettyName || row.slug || row.name || '?'
    const bid = row.bid ?? row.totalBid
    const ask = row.ask ?? row.totalAsk
    const type = row.usdType ? ` (${row.usdType})` : ''
    console.log(
      `${name}${type}\tcompra=${bid ?? '-'}\tventa=${ask ?? '-'}`,
    )
  }
}

function convertSummary(rows, amount, from, to) {
  const bids = rows.map((r) => r.bid ?? r.totalBid).filter((n) => typeof n === 'number')
  const asks = rows.map((r) => r.ask ?? r.totalAsk).filter((n) => typeof n === 'number')
  const midBid = median(bids)
  const midAsk = median(asks)

  if (from !== 'ars' && to === 'ars') {
    // Vender moneda → pesos (casa compra = bid)
    // Comprar moneda con pesos (casa vende = ask)
    return {
      amount,
      from,
      to,
      medianBid: midBid,
      medianAsk: midAsk,
      sellForeignGetArs: midBid != null ? amount * midBid : null,
      buyForeignPayArs: midAsk != null ? amount * midAsk : null,
    }
  }

  if (from === 'ars' && to !== 'ars') {
    return {
      amount,
      from,
      to,
      medianBid: midBid,
      medianAsk: midAsk,
      // Con pesos, comprar moneda extranjera → dividir por ask
      buyForeignWithArs: midAsk != null ? amount / midAsk : null,
      // Vender moneda para obtener esos pesos → dividir por bid
      sellForeignForArs: midBid != null ? amount / midBid : null,
    }
  }

  throw new Error('Por ahora el conversor soporta hacia/desde ARS (ej. usd↔ars).')
}

function printConversion(summary, { json = false } = {}) {
  if (json) {
    console.log(JSON.stringify(summary, null, 2))
    return
  }

  const { amount, from, to } = summary
  console.log(`${amount} ${from.toUpperCase()} → ${to.toUpperCase()}`)
  if (summary.medianBid != null) {
    console.log(`  mediana compra (bid): ${formatMoney(summary.medianBid, 'ars')}`)
  }
  if (summary.medianAsk != null) {
    console.log(`  mediana venta (ask):  ${formatMoney(summary.medianAsk, 'ars')}`)
  }
  if (summary.sellForeignGetArs != null) {
    console.log(
      `  si vendés ${amount} ${from.toUpperCase()}: ${formatMoney(summary.sellForeignGetArs, 'ars')}`,
    )
  }
  if (summary.buyForeignPayArs != null) {
    console.log(
      `  si comprás ${amount} ${from.toUpperCase()}: ${formatMoney(summary.buyForeignPayArs, 'ars')}`,
    )
  }
  if (summary.buyForeignWithArs != null) {
    console.log(
      `  con ${formatMoney(amount, 'ars')} comprás ≈ ${formatMoney(summary.buyForeignWithArs, to)} ${to.toUpperCase()}`,
    )
  }
  if (summary.sellForeignForArs != null) {
    console.log(
      `  para obtener ${formatMoney(amount, 'ars')} vendiendo: ≈ ${formatMoney(summary.sellForeignForArs, to)} ${to.toUpperCase()}`,
    )
  }
}

async function fetchQuotes(currency, casa) {
  const rows = await getJson(`/${currency}`)
  return filterCasa(rows, casa)
}

async function runConvert(amountRaw, fromRaw, flags) {
  const amount = Number(String(amountRaw).replace(',', '.'))
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Monto inválido: ${amountRaw}`)
  }
  const from = resolveCurrency(fromRaw)
  const to = resolveCurrency(flags.to || 'ars')
  if (!from || !to) {
    throw new Error('Moneda no soportada. Usá: usd, usdc, usdt, btc, eth, ars')
  }
  if (from === to) {
    throw new Error('Origen y destino son la misma moneda')
  }

  const quoteCurrency = from === 'ars' ? to : from
  if (!CURRENCIES.includes(quoteCurrency)) {
    throw new Error(`No hay cotizaciones para ${quoteCurrency}`)
  }

  const rows = await fetchQuotes(quoteCurrency, flags.casa)
  const summary = convertSummary(rows, amount, from, to)
  printConversion(summary, { json: Boolean(flags.json) })
}

async function main(argv) {
  const { positionals, flags } = parseArgs(argv)
  const [cmd = 'ayuda', ...rest] = positionals
  const cmdLower = cmd.toLowerCase()

  if (['help', 'ayuda', '--help', '-h'].includes(cmdLower)) {
    console.log(HELP)
    return
  }

  if (['health', 'salud', 'estado'].includes(cmdLower)) {
    const data = await getJson('/health')
    console.log(flags.json ? JSON.stringify(data, null, 2) : JSON.stringify(data))
    return
  }

  if (cmdLower === 'openapi') {
    const spec = await getJson('/openapi.json')
    if (flags.json) {
      console.log(JSON.stringify(spec, null, 2))
      return
    }
    console.log(`OpenAPI ${spec.openapi} — ${spec.info?.title} v${spec.info?.version}`)
    console.log(`URL: ${API}/openapi.json`)
    console.log(`Paths: ${Object.keys(spec.paths || {}).length}`)
    return
  }

  if (['mcp', 'server'].includes(cmdLower)) {
    // stdio MCP — no escribir nada más a stdout
    await import('../src/mcp.mjs')
    return
  }

  if (['tui', 'terminal', 'live', 'ui'].includes(cmdLower)) {
    await runTui(rest)
    return
  }

  if (['convert', 'convertir', 'conv'].includes(cmdLower)) {
    const [amount, from] = rest
    if (!amount || !from) {
      throw new Error('Uso: comparadolar convertir <monto> <moneda> [--a ars|usd] [--casa slug]')
    }
    await runConvert(amount, from, flags)
    return
  }

  // Atajo: comparadolar 100 usd
  if (/^\d+([.,]\d+)?$/.test(cmdLower) && rest[0]) {
    await runConvert(cmd, rest[0], flags)
    return
  }

  // Alias legacy: quotes <currency>
  if (cmdLower === 'quotes' || cmdLower === 'cotizaciones') {
    const currency = resolveCurrency(rest[0])
    if (!currency || currency === 'ars' || !CURRENCIES.includes(currency)) {
      throw new Error('Uso: comparadolar quotes <usd|usdc|usdt|btc|eth>')
    }
    printQuotes(await fetchQuotes(currency, flags.casa), { json: Boolean(flags.json) })
    return
  }

  // Moneda directa: usd | dolar | usdt | ...
  const currency = resolveCurrency(cmdLower)
  if (currency && currency !== 'ars' && CURRENCIES.includes(currency)) {
    printQuotes(await fetchQuotes(currency, flags.casa), { json: Boolean(flags.json) })
    return
  }

  console.error(`Comando desconocido: ${cmd}\n`)
  console.log(HELP)
  process.exitCode = 1
}

main(process.argv.slice(2)).catch((err) => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exitCode = 1
})
