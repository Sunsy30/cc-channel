#!/usr/bin/env node
// Single local entry for the checks CI runs. Modes map to the pipeline stages:
//   push  fast subset, also used by .githooks/pre-push
//   pr    push + audit, the default for a pull request
//   full  pr + contract E2E, before a release
//   fix   apply the automatic fixes (lint --fix, format)
import {spawnSync} from 'node:child_process'
import process from 'node:process'

type Check = [name: string, script: string]

const run = (name: string, script: string): Check => [name, script]

const push: Check[] = [
  run('secrets', 'secrets'),
  run('lint', 'lint'),
  run('format', 'format:check'),
  run('typecheck', 'typecheck'),
  run('test', 'test')
]

const modes: Record<string, Check[]> = {
  push,
  pr: [...push, run('audit', 'audit')],
  full: [...push, run('audit', 'audit'), run('e2e', 'e2e')],
  fix: [run('lint:fix', 'lint:fix'), run('format', 'format')]
}

const mode = process.argv[2] ?? 'pr'
const checks = modes[mode]
if (!checks) {
  console.error(`Unknown mode ${mode}; use ${Object.keys(modes).join(', ')}`)
  process.exit(2)
}

// Reuse the pnpm that launched this script; Corepack may have selected a
// different version than the one on PATH. On Windows it is a native .exe,
// while Linux/macOS expose a .cjs entry point.
const spawnScript = (script: string) => {
  const execPath = process.env.npm_execpath
  if (execPath && /\.[cm]?js$/i.test(execPath)) {
    return spawnSync(process.execPath, [execPath, 'run', script], {stdio: 'inherit'})
  }
  if (execPath) return spawnSync(execPath, ['run', script], {stdio: 'inherit'})
  return spawnSync('pnpm', ['run', script], {stdio: 'inherit', shell: true})
}

for (const [name, script] of checks) {
  console.log(`\n▸ ${name}`)
  const result = spawnScript(script)
  if (result.error ?? result.status !== 0) {
    const detail = result.error ? result.error.message : `exit ${result.status}`
    console.error(`\n✗ ${name} failed (${detail})`)
    process.exit(1)
  }
  console.log(`✓ ${name}`)
}

console.log(`\n${mode} checks passed`)
