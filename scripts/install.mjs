#!/usr/bin/env node
/**
 * Install the TopAIDrama skills into an agent's skills directory. No dependencies.
 *
 *   node scripts/install.mjs                       # -> ~/.claude/skills (Claude Code, all projects)
 *   node scripts/install.mjs --target claude-project   # -> ./.claude/skills (current project only)
 *   node scripts/install.mjs --target <dir>        # any agent that reads SKILL.md folders
 *   node scripts/install.mjs --skill topaidrama-guide --skill topaidrama-script-import
 *   node scripts/install.mjs --dry-run
 *   node scripts/install.mjs --status              # which version of each skill is installed in the target
 *
 * Existing copies of the same skill are replaced (these folders are ours; nothing else is touched).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const skillsRoot = path.join(repoRoot, 'skills')

const args = process.argv.slice(2)
const flag = (name) => args.includes(name)
const values = (name) => args.flatMap((a, i) => (a === name && args[i + 1] ? [args[i + 1]] : []))

const targetArg = values('--target')[0] || 'claude'
const wanted = values('--skill')
const dryRun = flag('--dry-run')
const status = flag('--status')

const targetDir =
  targetArg === 'claude'
    ? path.join(os.homedir(), '.claude', 'skills')
    : targetArg === 'claude-project'
      ? path.join(process.cwd(), '.claude', 'skills')
      : path.resolve(targetArg)

function versionOf(skillMd) {
  if (!existsSync(skillMd)) return null
  const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(readFileSync(skillMd, 'utf8'))
  const v = m && /^[ \t]+version:[ \t]*"?([^"\r\n]+?)"?[ \t]*$/m.exec(m[1])
  return v ? v[1] : 'unknown'
}

const available = readdirSync(skillsRoot).filter((n) => statSync(path.join(skillsRoot, n)).isDirectory() && existsSync(path.join(skillsRoot, n, 'SKILL.md')))
const unknown = wanted.filter((n) => !available.includes(n))
if (unknown.length) {
  console.error(`Unknown skill(s): ${unknown.join(', ')}\nAvailable: ${available.join(', ')}`)
  process.exit(1)
}
const selected = wanted.length ? wanted : available

if (status) {
  console.log(`Target: ${targetDir}`)
  for (const name of available) {
    const repoV = versionOf(path.join(skillsRoot, name, 'SKILL.md'))
    const instV = versionOf(path.join(targetDir, name, 'SKILL.md'))
    const note = instV === null ? 'not installed' : instV === repoV ? 'up to date' : `differs from this repository (${repoV}): run the installer again`
    console.log(`  ${name.padEnd(32)} installed: ${(instV ?? '-').padEnd(8)} repo: ${repoV}   ${note}`)
  }
  process.exit(0)
}

console.log(`${dryRun ? '[dry run] ' : ''}Installing ${selected.length} skill(s) into ${targetDir}`)
if (!dryRun) mkdirSync(targetDir, { recursive: true })
for (const name of selected) {
  const from = path.join(skillsRoot, name)
  const to = path.join(targetDir, name)
  const replaced = existsSync(to)
  console.log(`  ${replaced ? 'replace' : 'add    '} ${name} ${versionOf(path.join(from, 'SKILL.md'))}`)
  if (dryRun) continue
  if (replaced) rmSync(to, { recursive: true, force: true })
  cpSync(from, to, { recursive: true })
}
console.log(dryRun ? 'Nothing was written.' : 'Done. Restart your agent (or start a new session) so it picks the skills up.')
