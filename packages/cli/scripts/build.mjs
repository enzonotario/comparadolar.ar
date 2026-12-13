#!/usr/bin/env node
/**
 * Compiles src/*.ts to dist/*.js by stripping types with Node's own
 * `stripTypeScriptTypes` (no extra deps). Node refuses to strip types for
 * files under node_modules, so the published package must ship plain JS.
 */
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const srcDir = join(root, 'src')
const outDir = join(root, 'dist')

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const sources = readdirSync(srcDir).filter((f) => f.endsWith('.ts') && !f.endsWith('.d.ts'))
for (const file of sources) {
  const code = readFileSync(join(srcDir, file), 'utf8')
  const js = stripTypeScriptTypes(code, { mode: 'strip' }).replace(
    /(from\s+['"]\.{1,2}\/[^'"]+)\.ts(['"])/g,
    '$1.js$2',
  )
  writeFileSync(join(outDir, file.replace(/\.ts$/, '.js')), js)
}

// Plain-JS helpers (e.g. client.mjs) are imported as-is by the compiled files.
const plain = readdirSync(srcDir).filter((f) => f.endsWith('.mjs'))
for (const file of plain) copyFileSync(join(srcDir, file), join(outDir, file))

console.log(`built ${sources.length} files (+${plain.length} copied) → dist/`)
