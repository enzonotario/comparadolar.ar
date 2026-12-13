/**
 * Identifies this client to api.comparadolar.ar (name + version only, no
 * personal data). Plain JS so bin/, src/mcp.mjs and the TS sources share it.
 */
import { readFileSync } from 'node:fs'

/** Package version, read from package.json (one level up from src/ and dist/). */
export const VERSION = readVersion()

function readVersion() {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
    return typeof pkg.version === 'string' ? pkg.version : '0.0.0'
  } catch {
    return '0.0.0'
  }
}

/**
 * Request headers for api.comparadolar.ar.
 * @param {'cli' | 'mcp'} [client]
 * @param {string} [version]
 * @returns {Record<string, string>}
 */
export function clientHeaders(client = 'cli', version = VERSION) {
  return {
    Accept: 'application/json',
    'User-Agent': `comparadolar-${client}/${version}`,
    'X-Client': client,
    'X-Client-Version': version,
  }
}
