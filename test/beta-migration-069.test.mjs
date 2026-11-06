// Static migration checks only. No environment loading or database connections.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = name => readFileSync(new URL(`../supabase/migrations/${name}`, import.meta.url), 'utf8')
const sql = read('069_beta_studio_portfolios.sql')
const executable = sql.replace(/--[^\n]*/g, '')

test('preserves each existing paid, Foyer and Gift eligibility clause verbatim', () => {
  const old = read('048_gift_orders.sql')
  for (const origin of ['discovery', 'foyer', 'gift']) {
    const clause = old.split(/\r?\n/).find(line => line.trim().startsWith(`(origin = '${origin}'`))
    assert.ok(clause)
    assert.ok(sql.includes(clause.replace(/ or$/, '')))
  }
})

test('adds only authenticated, no-purchase, no-unlock beta previews in supported studio sizes', () => {
  assert.match(sql, /origin = 'beta' and purchase_id is null and user_id is not null/)
  assert.match(sql, /series in \('portraits', 'pets', 'groups'\) and size in \(1, 4, 8, 16\)/)
  assert.match(sql, /and delivery = 'preview' and free_unlocks = 0\), false\)/)
})

test('transactionally replaces one constraint and restricts atomic creation to service role', () => {
  assert.match(executable, /^\s*begin;/)
  assert.match(executable, /commit;\s*$/)
  assert.equal((executable.match(/alter table/g) || []).length, 2)
  assert.doesNotMatch(executable, /\b(delete|truncate|if exists)\b/i)
  assert.match(executable, /revoke all on function[\s\S]*from public,anon,authenticated/)
  assert.match(executable, /grant execute on function[\s\S]*to service_role/)
  assert.equal((executable.match(/public\.portfolios/g) || []).length, 5)
})
