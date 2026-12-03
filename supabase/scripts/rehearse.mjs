// Rehearses pending migrations and the access tests in one transaction that is rolled back.
// Usage: npm run db:rehearse [-- [--yes] supabase/migrations/<file>.sql ...]   (no files: whatever is pending)
// `--yes` is handed to the CLI, which asks for it when nobody can answer its confirmation.
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const MIGRATIONS = 'supabase/migrations'
const TESTS = 'supabase/scripts/test_profile_access.sql'
const PASSED = 'all access tests passed'
/** `begin;`, `commit;` or `rollback;` on their own line: they would break out of the rehearsal. */
const TRANSACTION = /^\s*(begin|commit|rollback)\s*;/im

function supabase(...args) {
  return execFileSync('npx', ['supabase', ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
}

function fail(message) {
  console.error(message)
  process.exit(1)
}

function listMigrations() {
  const out = supabase('migration', 'list', '--remote', '--output-format', 'json')
  const line = out.split('\n').find((l) => l.startsWith('{'))
  if (!line) fail(`Unexpected output of "migration list":\n${out}`)
  return JSON.parse(line)
}

function pendingFiles(migrations) {
  const pending = new Set(migrations.filter((m) => m.local && !m.remote).map((m) => m.local))
  return readdirSync(MIGRATIONS)
    .filter((name) => pending.has(name.split('_')[0]))
    .sort()
    .map((name) => join(MIGRATIONS, name))
}

const dir = mkdtempSync(join(tmpdir(), 'rehearsal-'))
try {
  const { migrations, target } = listMigrations()
  if (!target?.project_name?.endsWith('-dev')) fail(`Not a development project: ${target?.project_name}. Nothing ran.`)

  const args = process.argv.slice(2)
  const consent = args.includes('--yes') ? ['--yes'] : []
  const given = args.filter((a) => a !== '--yes')
  const files = given.length ? given : pendingFiles(migrations)
  const parts = files.map((file) => {
    const sql = readFileSync(file, 'utf8')
    if (TRANSACTION.test(sql)) fail(`${file} controls the transaction itself. Nothing ran.`)
    return sql
  })
  const tests = readFileSync(TESTS, 'utf8').replace(/^(begin|rollback);$/gm, '')
  const script = join(dir, 'rehearsal.sql')
  writeFileSync(script, ['begin;', ...parts, tests, 'rollback;'].join('\n'))

  console.log(`${target.project_name}: ${files.length ? files.join(', ') : 'no pending migrations'}`)
  const result = supabase('db', 'query', '--remote', '--file', script, ...consent)
  if (!result.includes(PASSED)) fail(result)
  console.log(PASSED)
} catch (error) {
  // The CLI writes notices to stderr and may report the SQL error on either stream.
  fail([error.stderr, error.stdout].filter(Boolean).join('\n') || error.message)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
