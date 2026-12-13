import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { clientHeaders, VERSION } from '../src/client.mjs'

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))

test('VERSION comes from package.json', () => {
  assert.equal(VERSION, pkg.version)
})

test('clientHeaders identifies the CLI by default', () => {
  assert.deepEqual(clientHeaders(), {
    Accept: 'application/json',
    'User-Agent': `comparadolar-cli/${pkg.version}`,
    'X-Client': 'cli',
    'X-Client-Version': pkg.version,
  })
})

test('clientHeaders identifies MCP mode', () => {
  const h = clientHeaders('mcp', '9.9.9')
  assert.equal(h['User-Agent'], 'comparadolar-mcp/9.9.9')
  assert.equal(h['X-Client'], 'mcp')
  assert.equal(h['X-Client-Version'], '9.9.9')
})
