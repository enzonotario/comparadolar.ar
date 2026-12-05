#!/usr/bin/env node
/**
 * Smoke local del CLI ComparaDólar.
 *
 * Uso:
 *   pnpm --filter comparadolar smoke
 *   bun packages/cli/scripts/smoke.mjs
 *   node packages/cli/scripts/smoke.mjs --tui usdt
 */
import { spawnSync } from 'node:child_process'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))
const bin = join(here, '../bin/comparadolar.mjs')
const api =
  process.env.COMPARADOLAR_API_URL?.replace(/\/$/, '') ||
  'https://api.comparadolar.ar'

const args = process.argv.slice(2)
const wantTui = args.includes('--tui') || args.includes('tui')
const tuiCurrency =
  args.find((a) => !a.startsWith('-') && a !== 'tui') || 'usd'

function run(label, argv, { json = false } = {}) {
  process.stdout.write(`\n→ ${label}\n`)
  const result = spawnSync(process.execPath, [bin, ...argv], {
    encoding: 'utf8',
    env: process.env,
  })
  if (result.error) throw result.error
  const out = (result.stdout || '') + (result.stderr || '')
  if (result.status !== 0) {
    console.error(out.trim() || `(exit ${result.status})`)
    throw new Error(`Falló: ${label}`)
  }
  if (json) {
    const data = JSON.parse(result.stdout)
    if (Array.isArray(data)) {
      console.log(`  OK  ${data.length} items`)
    } else if (data && typeof data === 'object') {
      console.log(`  OK  keys: ${Object.keys(data).slice(0, 8).join(', ')}`)
    } else {
      console.log('  OK')
    }
  } else {
    const preview = out.trim().split('\n').slice(0, 4).join('\n  ')
    console.log(`  ${preview}${out.trim().split('\n').length > 4 ? '\n  …' : ''}`)
  }
}

console.log(`comparadolar smoke · API ${api}`)
console.log(`bin ${bin}`)

run('ayuda', ['ayuda'])
run('salud', ['salud'])
run('usd --json', ['usd', '--json'], { json: true })
run('usdt --json', ['usdt', '--json'], { json: true })
run('convertir 100 usd', ['convertir', '100', 'usd'])
run('convertir 100 usd --casa balanz --json', [
  'convertir',
  '100',
  'usd',
  '--casa',
  'balanz',
  '--json',
], { json: true })

console.log('\n✓ smoke CLI OK')

if (wantTui) {
  console.log(`\n→ tui ${tuiCurrency} (Ctrl+C / q para salir)\n`)
  const result = spawnSync(process.execPath, [bin, 'tui', tuiCurrency], {
    stdio: 'inherit',
    env: process.env,
  })
  process.exit(result.status ?? 1)
} else {
  console.log('\nTip: abrí el TUI con:')
  console.log('  pnpm cli:tui')
  console.log('  pnpm cli:smoke --tui usdt')
  console.log('  pnpm cli tui')
}
