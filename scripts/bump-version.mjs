#!/usr/bin/env node
/**
 * Set one version everywhere:  node scripts/bump-version.mjs 0.3.0
 *
 * Source of truth is `.claude-plugin/plugin.json`. Every skills/<name>/SKILL.md carries the same number in its
 * frontmatter (`metadata.version`), so an installed copy says which release it came from; `scripts/check.mjs`
 * fails if they disagree. Rebuild the validator afterwards (tools/export-from-product.ts) so `--version` matches,
 * and add a CHANGELOG heading for the version.
 */
import { readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const version = process.argv[2]
if (!version || !/^\d+\.\d+\.\d+$/.test(version)) {
  console.error('Usage: node scripts/bump-version.mjs <major.minor.patch>')
  process.exit(1)
}

const pluginFile = path.join(root, '.claude-plugin', 'plugin.json')
const plugin = JSON.parse(readFileSync(pluginFile, 'utf8'))
plugin.version = version
writeFileSync(pluginFile, JSON.stringify(plugin, null, 2) + '\n')
console.log(`plugin.json -> ${version}`)

const skillsDir = path.join(root, 'skills')
for (const name of readdirSync(skillsDir)) {
  const file = path.join(skillsDir, name, 'SKILL.md')
  if (!statSync(path.join(skillsDir, name)).isDirectory() || !existsSync(file)) continue
  const text = readFileSync(file, 'utf8')
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)
  if (!m) throw new Error(`${name}: no frontmatter`)
  let fm = m[1]
  if (/^\s+version:/m.test(fm)) fm = fm.replace(/^(\s+version:).*$/m, `$1 "${version}"`)
  else if (/^metadata:\s*$/m.test(fm)) fm = fm.replace(/^metadata:\s*$/m, `metadata:\n  version: "${version}"`)
  else fm += `\nmetadata:\n  version: "${version}"`
  writeFileSync(file, text.replace(m[0], `---\n${fm}\n---`))
  console.log(`${name} -> ${version}`)
}
