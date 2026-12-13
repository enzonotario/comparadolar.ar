#!/usr/bin/env node
/**
 * MCP stdio server for ComparaDólar public API.
 * Spawned by: comparadolar mcp
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { z } from 'zod'
import { clientHeaders, VERSION } from './client.mjs'

const API =
  process.env.COMPARADOLAR_API_URL?.replace(/\/$/, '') ||
  'https://api.comparadolar.ar'

const CURRENCIES = ['usd', 'usdc', 'usdt', 'btc', 'eth']

const currencySchema = z.preprocess(
  (v) =>
    typeof v === 'string' ? v.trim().toLowerCase() : v === undefined ? 'usd' : v,
  z.enum(CURRENCIES).describe('Currency: usd, usdc, usdt, btc, or eth'),
)

async function getJson(path) {
  const res = await fetch(`${API}${path}`, {
    headers: clientHeaders('mcp'),
  })
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText} for ${API}${path}`)
  }
  return res.json()
}

function textResult(data) {
  return {
    content: [
      {
        type: 'text',
        text: typeof data === 'string' ? data : JSON.stringify(data, null, 2),
      },
    ],
  }
}

function errorResult(err) {
  return {
    isError: true,
    content: [
      {
        type: 'text',
        text: err instanceof Error ? err.message : String(err),
      },
    ],
  }
}

function bidOf(q) {
  const n = q.bid ?? q.totalBid
  return typeof n === 'number' && n > 0 ? n : null
}

function askOf(q) {
  const n = q.ask ?? q.totalAsk
  return typeof n === 'number' && n > 0 ? n : null
}

function nameOf(q) {
  return q.prettyName || q.name || q.slug || '?'
}

function summarizeBest(rows) {
  const withAsk = rows.filter((q) => askOf(q) != null)
  const withBid = rows.filter((q) => bidOf(q) != null)
  const withSpread = rows.filter((q) => askOf(q) != null && bidOf(q) != null)

  let bestBuy = null
  if (withAsk.length) {
    const minAsk = Math.min(...withAsk.map((q) => askOf(q)))
    bestBuy = {
      ask: minAsk,
      providers: withAsk
        .filter((q) => askOf(q) === minAsk)
        .map((q) => nameOf(q)),
    }
  }

  let bestSell = null
  if (withBid.length) {
    const maxBid = Math.max(...withBid.map((q) => bidOf(q)))
    bestSell = {
      bid: maxBid,
      providers: withBid
        .filter((q) => bidOf(q) === maxBid)
        .map((q) => nameOf(q)),
    }
  }

  let lowestSpread = null
  if (withSpread.length) {
    const spreads = withSpread.map((q) => ({
      name: nameOf(q),
      spread: askOf(q) - bidOf(q),
    }))
    const min = Math.min(...spreads.map((s) => s.spread))
    lowestSpread = {
      spread: min,
      providers: spreads.filter((s) => s.spread === min).map((s) => s.name),
    }
  }

  return { bestBuy, bestSell, lowestSpread, count: rows.length }
}

const server = new McpServer({
  name: 'comparadolar',
  version: VERSION,
})

server.tool(
  'get_health',
  'Check ComparaDólar API health (api.comparadolar.ar/health).',
  {},
  async () => {
    try {
      return textResult(await getJson('/health'))
    } catch (err) {
      return errorResult(err)
    }
  },
)

server.tool(
  'get_quotes',
  'Latest buy/sell quotes for a currency across Argentine providers (banks, wallets, exchanges).',
  {
    currency: currencySchema,
    only24x7: z
      .boolean()
      .optional()
      .describe('If true and currency is usd, only return 24/7 providers'),
  },
  async ({ currency, only24x7 }) => {
    try {
      let rows = await getJson(`/${currency}`)
      if (!Array.isArray(rows)) rows = []
      if (only24x7 && currency === 'usd') {
        rows = rows.filter((q) => q.is24x7 === true)
      }
      return textResult({
        currency,
        api: `${API}/${currency}`,
        count: rows.length,
        quotes: rows,
      })
    } catch (err) {
      return errorResult(err)
    }
  },
)

server.tool(
  'get_best',
  'Summary like the website cards: Mejor para comprar (lowest ask), Mejor para vender (highest bid), Menor Spread.',
  {
    currency: currencySchema,
    only24x7: z
      .boolean()
      .optional()
      .describe('If true and currency is usd, only consider 24/7 providers'),
  },
  async ({ currency, only24x7 }) => {
    try {
      let rows = await getJson(`/${currency}`)
      if (!Array.isArray(rows)) rows = []
      if (only24x7 && currency === 'usd') {
        rows = rows.filter((q) => q.is24x7 === true)
      }
      return textResult({
        currency,
        labels: {
          bestBuy: 'Mejor para comprar',
          bestSell: 'Mejor para vender',
          lowestSpread: 'Menor Spread',
        },
        ...summarizeBest(rows),
      })
    } catch (err) {
      return errorResult(err)
    }
  },
)

const transport = new StdioServerTransport()
await server.connect(transport)
