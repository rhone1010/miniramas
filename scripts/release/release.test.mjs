// Tests scripts/release/release.mjs against a THROWAWAY git repo and a STUB Vercel CLI. Nothing here can reach Production.
// Run:  node scripts/release/release.test.mjs
import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { fileURLToPath } from 'node:url'

const ROOT = path.join(os.tmpdir(), 'liten-release-test').split(path.sep).join('/')
const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'release.mjs')
fs.rmSync(ROOT, { recursive: true, force: true }); fs.mkdirSync(ROOT, { recursive: true })
const sh = (cwd, ...args) => { const r = spawnSync('git', args, { cwd, encoding: 'utf8' }); if (r.status !== 0) throw new Error(`git ${args.join(' ')} @${cwd}: ${r.stderr}`); return r.stdout.trim() }
const write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s) }

// stub vercel: `api` answers from state.json; `deploy` makes the cwd's HEAD live (or fails when state.fail is set)
const STATE = `${ROOT}/state.json`
write(`${ROOT}/stub-vercel.mjs`, `
import fs from 'node:fs'; import { execFileSync } from 'node:child_process'
const st = JSON.parse(fs.readFileSync(${JSON.stringify(STATE)}, 'utf8')); const [cmd] = process.argv.slice(2)
if (cmd === 'api') {
  if (st.signedOut) { console.error('Error: not logged in'); process.exit(1) }
  console.log('Vercel CLI 0.0.0\\n' + JSON.stringify({ targets: { production: { id: st.id, url: st.id + '.vercel.app', readyState: 'READY', meta: { gitCommitSha: st.sha, gitCommitRef: st.ref, gitDirty: st.dirty ? '1' : '' } } } }))
} else if (cmd === 'deploy') {
  if (st.fail) { console.error('Error: build failed'); process.exit(1) }
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  st.sha = sha; st.id = 'dpl_' + sha.slice(0, 6); st.ref = 'release/production'; fs.writeFileSync(${JSON.stringify(STATE)}, JSON.stringify(st)); console.log('Production: https://' + st.id + '.vercel.app')
} else { console.error('unexpected', cmd); process.exit(9) }
`)
const setState = o => write(STATE, JSON.stringify({ ...JSON.parse(fs.existsSync(STATE) ? fs.readFileSync(STATE, 'utf8') : '{}'), ...o }))

// the "repository": a main dev worktree + the release worktree + two agent worktrees
const REPO = `${ROOT}/repo`, REL = `${ROOT}/release-wt`, CC = `${ROOT}/cc-wt`, CX = `${ROOT}/codex-wt`
fs.mkdirSync(REPO); sh(REPO, 'init', '-q', '-b', 'trunk'); sh(REPO, 'config', 'core.autocrlf', 'false'); sh(REPO, 'config', 'user.email', 't@t'); sh(REPO, 'config', 'user.name', 't')
write(`${REPO}/app.txt`, 'v1\n'); sh(REPO, 'add', '-A'); sh(REPO, 'commit', '-qm', 'live baseline')
const BASE = sh(REPO, 'rev-parse', 'HEAD')
sh(REPO, 'worktree', 'add', '-q', REL, '-b', 'release/production', BASE)
sh(REPO, 'worktree', 'add', '-q', CC, '-b', 'cc/feature', BASE)
sh(REPO, 'worktree', 'add', '-q', CX, '-b', 'codex/beta', BASE)
for (const w of [REL, CC, CX]) { sh(w, 'config', 'user.email', 't@t'); sh(w, 'config', 'user.name', 't') }
setState({ id: 'dpl_base', sha: BASE, ref: 'release/production', fail: false, signedOut: false })

const env = { ...process.env, RELEASE_WORKTREE: REL, RELEASE_VERCEL_BIN: `${ROOT}/stub-vercel.mjs` }
let lastText = ''
const run = (cwd, ...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, env, encoding: 'utf8' }); lastText = (r.stdout || '') + (r.stderr || ''); return { code: r.status, text: lastText } }
const commit = (wt, file, body, msg) => { write(`${wt}/${file}`, body); sh(wt, 'add', '-A'); sh(wt, 'commit', '-qm', msg); return sh(wt, 'rev-parse', 'HEAD') }
const lockFree = () => !fs.existsSync(`${REPO}/.git/liten-release.lock`)
const live = () => JSON.parse(fs.readFileSync(STATE, 'utf8')).sha
const relTip = () => sh(REPO, 'rev-parse', 'release/production')
let fails = 0
const ok = (n, c, d = '') => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + n + (d ? '   ' + String(d).replace(/\s+/g, ' ').slice(0, 170) : '')); if (!c) console.log('      OUTPUT> ' + lastText.replace(/\s+/g, ' ').slice(0, 400)) }

// ── A. status when everything agrees
let r = run(CC, 'status'); ok('status: live == release/production, exit 0', r.code === 0 && /exactly what is live/.test(r.text), r.text.split('\n')[2])
// ── J. identity is required
const ccA = commit(CC, 'cc.txt', 'cc1\n', 'cc: admin work')
r = run(CC, 'ship'); ok('ship without --agent is refused', r.code !== 0 && /--agent/.test(r.text) && lockFree())
// ── dry run changes nothing
const before = relTip(); r = run(CC, 'ship', '--agent', 'cc', '--dry-run')
ok('dry-run passes every check and changes NOTHING (branch, live, lock)', r.code === 0 && /every check passed/.test(r.text) && relTip() === before && live() === BASE && lockFree(), r.text.split('\n').find(l => l.startsWith('Plan')))
// ── B. a normal ship
r = run(CC, 'ship', '--agent', 'cc')
ok('ship: deploys exactly the agent commit from the release worktree', r.code === 0 && live() === ccA && /LIVE:/.test(r.text), r.text.split('\n').find(l => l.startsWith('LIVE')))
ok('ship: release/production advanced to what was deployed; the release worktree matches', relTip() === ccA && sh(REL, 'rev-parse', 'HEAD') === ccA && fs.readFileSync(`${REL}/cc.txt`, 'utf8') === 'cc1\n')
ok('ship: the lock is freed and a log line was written', lockFree() && fs.readFileSync(`${REPO}/.git/liten-release.log`, 'utf8').includes(ccA))
ok('ship: the agent development branch is untouched', sh(CC, 'rev-parse', 'HEAD') === ccA)
// ── C. the stale-branch case (the real incident): Codex's branch does not contain what CC shipped
const cxB = commit(CX, 'codex.txt', 'cx1\n', 'codex: beta work')
r = run(CX, 'ship', '--agent', 'codex')
ok('STALE BRANCH refused: Codex branch lacks the live work; message says to integrate first', r.code !== 0 && /does not contain release\/production/.test(r.text) && /git merge release\/production/.test(r.text), r.text.split('\n').find(l => /does not contain/.test(l)))
ok('stale refusal deploys nothing, moves nothing, frees the lock', live() === ccA && relTip() === ccA && lockFree())
// integrate, then it ships
sh(CX, 'merge', '-q', '--no-edit', 'release/production'); const cxM = sh(CX, 'rev-parse', 'HEAD')
r = run(CX, 'ship', '--agent', 'codex'); ok('after integrating, Codex ships; BOTH agents work are in what is live', r.code === 0 && live() === cxM && fs.existsSync(`${REL}/cc.txt`) && fs.existsSync(`${REL}/codex.txt`))
// ── D. drift: somebody deploys around the process (the real incident: a direct vercel deploy of a different line)
const rogue = commit(CC, 'rogue.txt', 'r\n', 'cc: unreviewed'); setState({ id: 'dpl_rogue', sha: rogue, ref: 'cc/feature' })
// CC's branch contains... but release/production does NOT contain 'rogue' -> live is ahead of release
r = run(CC, 'status'); ok('status flags DRIFT (live ahead of release) with a non-zero exit', r.code === 2 && /DRIFT/.test(r.text), r.text.split('\n')[2])
r = run(CC, 'ship', '--agent', 'cc'); ok('ship refused under drift: nothing deployed, nothing moved, lock freed', r.code !== 0 && /DRIFT|outside the process/.test(r.text) && live() === rogue && relTip() === cxM && lockFree())
setState({ id: 'dpl_x', sha: sh(REPO, 'commit-tree', '-p', BASE, '-m', 'elsewhere', sh(REPO, 'rev-parse', BASE + '^{tree}')), ref: 'other-line' })
r = run(CC, 'status'); ok('status flags a DIVERGED live line', r.code === 2 && /diverged/.test(r.text))
setState({ id: 'dpl_unknown', sha: 'f'.repeat(40), ref: 'elsewhere' }); r = run(CC, 'status'); ok('status flags a live commit that is not in this repository', r.code === 2 && /not in this repository/.test(r.text))
setState({ id: 'dpl_ok', sha: cxM, ref: 'release/production' })
// ── E. concurrency
fs.mkdirSync(`${REPO}/.git/liten-release.lock`); write(`${REPO}/.git/liten-release.lock/info.json`, JSON.stringify({ agent: 'codex', branch: 'codex/beta', pid: 1, since: new Date().toISOString() }))
const ccC = commit(CC, 'cc2.txt', '2\n', 'cc: more'); sh(CC, 'merge', '-q', '--no-edit', 'release/production')
r = run(CC, 'ship', '--agent', 'cc'); ok('CONCURRENT ship refused while another holds the lock (names who)', r.code !== 0 && /Another release is in progress: codex/.test(r.text) && live() === cxM)
r = run(CC, 'unlock', '--force'); ok('a fresh lock cannot be force-cleared', r.code !== 0 && /only \d+ min old/.test(r.text) && !lockFree())
write(`${REPO}/.git/liten-release.lock/info.json`, JSON.stringify({ agent: 'codex', branch: 'x', pid: 1, since: new Date(Date.now() - 90 * 60000).toISOString() }))
r = run(CC, 'unlock', '--force'); ok('a lock older than 60 min can be cleared on purpose', r.code === 0 && lockFree())
// ── F. deploy failure rolls the shared branch back
const head = sh(CC, 'rev-parse', 'HEAD'); const tipBefore = relTip(); setState({ fail: true })
r = run(CC, 'ship', '--agent', 'cc'); ok('FAILED deploy: release/production put back, live unchanged, lock freed, dev branch untouched', r.code !== 0 && /deploy failed/.test(r.text) && relTip() === tipBefore && sh(REL, 'rev-parse', 'HEAD') === tipBefore && live() === cxM && lockFree() && sh(CC, 'rev-parse', 'HEAD') === head)
setState({ fail: false })
// ── G/H/I. guard rails
r = run(REL, 'ship', '--agent', 'cc'); ok('shipping from the deploy-only worktree is refused', r.code !== 0 && /YOUR OWN worktree/.test(r.text) && lockFree())
write(`${REL}/scratch.txt`, 'x'); r = run(CC, 'ship', '--agent', 'cc'); ok('a dirty release worktree is refused', r.code !== 0 && /uncommitted/.test(r.text) && lockFree()); fs.rmSync(`${REL}/scratch.txt`)
setState({ signedOut: true }); r = run(CC, 'ship', '--agent', 'cc'); ok('not signed in to Vercel: refused before anything changes', r.code !== 0 && /Could not read the live deployment/.test(r.text) && relTip() === tipBefore && lockFree()); setState({ signedOut: false })
r = run(CC, 'ship', '--agent', 'cc', '--dry-run'); ok('a branch that integrated and is ahead can ship (dry run)', r.code === 0)
r = run(CC, 'ship', '--agent', 'cc'); ok('final real ship succeeds and both agents work stays live', r.code === 0 && live() === head && fs.existsSync(`${REL}/codex.txt`) && fs.existsSync(`${REL}/cc2.txt`))
r = run(CC, 'ship', '--agent', 'cc'); ok('shipping the same commit again says there is nothing to ship', r.code !== 0 && /Nothing to ship/.test(r.text) && lockFree())
console.log(fails ? `\n${fails} FAILED` : '\nALL PASSED'); process.exit(fails ? 1 : 0)
