#!/usr/bin/env node
// scripts/release/release.mjs
//
// The ONLY way to put a build on litenco.com. One shared release branch (`release/production`), one lock, one stale-branch check.
//
//   node scripts/release/release.mjs status
//   node scripts/release/release.mjs ship --agent <cc|codex> [--dry-run]
//   node scripts/release/release.mjs unlock --force          (only for a lock older than 60 minutes whose owner is gone)
//
// Run it from YOUR OWN worktree, with your branch checked out and committed. It deploys from a separate, clean, deploy-only worktree
// (E:/Dev/_release/liten-release), so what goes live is exactly a commit, never a working directory.
//
// `ship` refuses unless ALL of these hold, then deploys and moves release/production to what it deployed:
//   1. no other ship is running (lock);
//   2. Production's live commit is already contained in release/production (nobody deployed around the process);
//   3. YOUR commit contains release/production (you integrated before shipping, so you cannot drop the other agent's work);
//   4. the release worktree is clean and on release/production.
//
// It never force-pushes, never resets a development branch, never applies a migration, and never touches Production data.

import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const BRANCH = process.env.RELEASE_BRANCH || 'release/production'
const RELEASE_WT = path.resolve(process.env.RELEASE_WORKTREE || 'E:/Dev/_release/liten-release')
const PROJECT = { projectId: 'prj_IWNxm1Qdkg9rE4XY5ikksjoAAbUn', orgId: 'team_SjoQHAkfWzquELC89oWbSn2o', projectName: 'miniramas' }
const STALE_LOCK_MIN = 60

process.noDeprecation = true      // Node warns about passing args through the Windows shell; the arguments here are fixed and quoted
const out = (...a) => console.log(...a)
let lockHeld = false
// process.exit skips `finally`, so a refusal must free the lock itself or it would block the other agent.
const die = (msg, code = 1) => { console.error('\nSTOP: ' + msg + '\n'); if (lockHeld) release(); process.exit(code) }

function git(args, opts = {}) {
  const r = spawnSync('git', args, { encoding: 'utf8', cwd: opts.cwd, shell: false })
  if (opts.allowFail) return { ok: r.status === 0, out: (r.stdout || '').trim(), err: (r.stderr || '').trim() }
  if (r.status !== 0) die(`git ${args.join(' ')} failed: ${(r.stderr || r.stdout || '').trim()}`)
  return (r.stdout || '').trim()
}
const isAncestor = (a, b, cwd) => git(['merge-base', '--is-ancestor', a, b], { cwd, allowFail: true }).ok
/** The commit a ref points to, or '' when it does not exist (never throws). */
const rev = (ref, cwd) => { const r = git(['rev-parse', '--verify', '--quiet', ref + '^{commit}'], { cwd, allowFail: true }); return r.ok ? r.out : '' }

/** Run the Vercel CLI. RELEASE_VERCEL_BIN lets tests substitute a stub; otherwise `vercel`, else `npx vercel@latest`. */
let cliPrefix = null
/** Decide ONCE which Vercel CLI to use (a probe, so a real deploy failure is never retried through another command). */
function pickCli() {
  if (cliPrefix) return cliPrefix
  const stub = process.env.RELEASE_VERCEL_BIN
  if (stub) return (cliPrefix = { cmd: process.execPath, pre: [stub], shell: false })
  const shell = process.platform === 'win32'
  const direct = spawnSync('vercel', ['--version'], { encoding: 'utf8', shell })
  if (!direct.error && direct.status === 0) return (cliPrefix = { cmd: 'vercel', pre: [], shell })
  return (cliPrefix = { cmd: 'npx', pre: ['--yes', 'vercel@latest'], shell })
}
function vercel(args, opts = {}) {
  const c = pickCli()
  // On Windows a shell is needed to launch .cmd files; arguments are quoted so `?` and `&` in an API path survive.
  const a = [...c.pre, ...args].map(x => (c.shell && /[?&=]/.test(x) ? `"${x}"` : x))
  return spawnSync(c.cmd, a, { encoding: 'utf8', cwd: opts.cwd, shell: c.shell, stdio: opts.inherit ? 'inherit' : 'pipe' })
}

/** The deployment that is live on litenco.com right now, from Vercel itself (not from anyone's memory or a branch name). */
function liveDeployment() {
  const r = vercel(['api', `/v9/projects/${PROJECT.projectId}?teamId=${PROJECT.orgId}`])
  const text = (r?.stdout || '')
  const i = text.indexOf('{')
  if (!r || r.status !== 0 || i < 0) die('Could not read the live deployment from Vercel (are you signed in to the Vercel CLI?). Nothing was changed.')
  let p
  try { p = JSON.parse(text.slice(i)).targets?.production } catch { die('Vercel returned something unreadable. Nothing was changed.') }
  if (!p?.meta?.gitCommitSha) die('Vercel does not report which commit is live. Nothing was changed.')
  return { id: p.id, url: p.url, sha: p.meta.gitCommitSha, ref: p.meta.gitCommitRef || '?', dirty: !!p.meta.gitDirty, state: p.readyState }
}

const commonDir = () => path.resolve(git(['rev-parse', '--path-format=absolute', '--git-common-dir']))
const lockDir = () => path.join(commonDir(), 'liten-release.lock')
const logFile = () => path.join(commonDir(), 'liten-release.log')
const short = s => (s || '').slice(0, 8)

function readLock() {
  try { return JSON.parse(fs.readFileSync(path.join(lockDir(), 'info.json'), 'utf8')) } catch { return null }
}
const ageMin = iso => Math.round((Date.now() - Date.parse(iso)) / 60000)

function acquire(agent, branch) {
  try { fs.mkdirSync(lockDir()) } catch (e) {
    if (e.code !== 'EEXIST') throw e
    const l = readLock()
    die(`Another release is in progress${l ? `: ${l.agent} (${l.branch}) started ${ageMin(l.since)} min ago` : ''}.\n` +
        `Wait for it to finish, then run \`status\` again. A stuck lock older than ${STALE_LOCK_MIN} min can be cleared by a person with: ` +
        `node scripts/release/release.mjs unlock --force`)
  }
  lockHeld = true
  fs.writeFileSync(path.join(lockDir(), 'info.json'), JSON.stringify({ agent, branch, pid: process.pid, since: new Date().toISOString() }))
}
function release() { lockHeld = false; try { fs.rmSync(lockDir(), { recursive: true, force: true }) } catch { /* ignore */ } }

function describeRelation(live, relTip) {
  if (!rev(live.sha)) return { kind: 'unknown', text: `DRIFT: the live commit ${short(live.sha)} (${live.ref}) is not in this repository. Someone deployed from outside it.` }
  if (live.sha === relTip) return { kind: 'equal', text: 'release/production is exactly what is live.' }
  if (isAncestor(live.sha, relTip)) return { kind: 'ahead', text: `release/production is ${git(['rev-list', '--count', `${live.sha}..${relTip}`])} commit(s) ahead of live (accepted, not yet deployed).` }
  if (isAncestor(relTip, live.sha)) return { kind: 'live-ahead', text: `DRIFT: live is ${git(['rev-list', '--count', `${relTip}..${live.sha}`])} commit(s) AHEAD of release/production. Someone deployed outside the process.` }
  return { kind: 'diverged', text: `DRIFT: live (${short(live.sha)}, ${live.ref}) and release/production have diverged. Someone deployed a different line, which may have dropped work.` }
}

function status() {
  const relTip = rev(BRANCH)
  if (!relTip) die(`The shared release branch ${BRANCH} does not exist in this repository.`)
  const live = liveDeployment()
  const rel = describeRelation(live, relTip)
  out(`Shared release branch : ${BRANCH} @ ${short(relTip)}`)
  out(`Live on litenco.com   : ${live.id} @ ${short(live.sha)} (${live.ref})${live.dirty ? '  [built from a DIRTY tree]' : ''}`)
  out(`Relationship          : ${rel.text}`)
  const l = readLock()
  out(`Release lock          : ${l ? `HELD by ${l.agent} (${l.branch}), ${ageMin(l.since)} min` : 'free'}`)
  const cur = git(['rev-parse', '--abbrev-ref', 'HEAD'], { allowFail: true }).out
  if (cur && path.resolve(git(['rev-parse', '--show-toplevel'])) !== RELEASE_WT) {
    const head = git(['rev-parse', 'HEAD'])
    const behind = git(['rev-list', '--count', `${head}..${relTip}`]), ahead = git(['rev-list', '--count', `${relTip}..${head}`])
    out(`Your branch           : ${cur} @ ${short(head)}: ${ahead} commit(s) ahead of, ${behind} commit(s) behind ${BRANCH}`)
    out(behind === '0' ? 'You are up to date with the release branch.' : `Integrate first:  git merge ${BRANCH}`)
  }
  process.exitCode = ['equal', 'ahead'].includes(rel.kind) ? 0 : 2
}

function ship(argv) {
  const dry = argv.includes('--dry-run')
  const ai = argv.indexOf('--agent')
  const agent = (ai >= 0 && argv[ai + 1]) || process.env.RELEASE_AGENT
  if (!agent) die('Say who you are: --agent cc  or  --agent codex  (or set RELEASE_AGENT).')

  const top = path.resolve(git(['rev-parse', '--show-toplevel']))
  if (top === RELEASE_WT) die('Run this from YOUR OWN worktree, not the deploy-only release worktree.')
  if (!fs.existsSync(RELEASE_WT)) die(`The release worktree ${RELEASE_WT} is missing. Recreate it:  git worktree add "${RELEASE_WT}" ${BRANCH}`)

  const branchName = git(['rev-parse', '--abbrev-ref', 'HEAD'])
  const head = git(['rev-parse', 'HEAD'])
  const dirty = git(['status', '--porcelain', '--untracked-files=no']).length > 0
  if (dirty) out('Note: you have uncommitted changes. They are NOT deployed; only the committed HEAD is.')

  acquire(agent, branchName)
  let moved = false, oldTip = null
  try {
    const relTip = rev(BRANCH)
    if (!relTip) die(`The shared release branch ${BRANCH} does not exist.`)
    oldTip = relTip

    // 4. the deploy worktree must be a clean checkout of the release branch
    const wtBranch = git(['rev-parse', '--abbrev-ref', 'HEAD'], { cwd: RELEASE_WT })
    if (wtBranch !== BRANCH) die(`The release worktree is on "${wtBranch}", not ${BRANCH}. Fix it (git -C "${RELEASE_WT}" checkout ${BRANCH}) and try again.`)
    // Anything else untracked would be uploaded with the deploy, so it counts. Only Vercel's own link folder (git-ignored in the real repo) is exempt.
    const dirtyLines = git(['status', '--porcelain'], { cwd: RELEASE_WT }).split('\n').filter(l => l.trim() && !/^\?\? \.vercel\/?$/.test(l.trim()))
    if (dirtyLines.length) die('The release worktree has uncommitted changes. Nobody edits there; ask a person to clean it.')
    if (git(['rev-parse', 'HEAD'], { cwd: RELEASE_WT }) !== relTip) die('The release worktree is not at the release branch tip. Run: git -C "' + RELEASE_WT + '" merge --ff-only ' + BRANCH)

    // 2. nobody deployed around the process
    const live = liveDeployment()
    const rel = describeRelation(live, relTip)
    if (!['equal', 'ahead'].includes(rel.kind)) {
      die(`${rel.text}\n\nDo NOT ship. Production is running work that release/production does not contain. A person must decide how to reconcile:\n` +
          `  - if the live commit is in this repository:  git merge ${short(live.sha)}  into ${BRANCH} via the release worktree, after reviewing it;\n` +
          `  - otherwise find who deployed it (Vercel deployment ${live.id}).`)
    }

    // 3. you integrated
    if (!isAncestor(relTip, head)) {
      const missing = git(['rev-list', '--count', `${head}..${relTip}`])
      die(`Your branch (${branchName} @ ${short(head)}) does not contain ${BRANCH} (${missing} commit(s) missing). Shipping it would DROP the other agent's deployed work.\n` +
          `Integrate first, re-test, commit, then ship again:\n    git merge ${BRANCH}`)
    }
    if (head === live.sha) die(`Nothing to ship: ${short(head)} is already what is live.`)

    out(`Plan: release ${BRANCH} ${short(relTip)} -> ${short(head)} (${git(['rev-list', '--count', `${relTip}..${head}`])} commit(s)), then deploy to production.`)
    out(`      live now: ${live.id} @ ${short(live.sha)} (${live.ref})`)
    if (dry) { out('\n--dry-run: every check passed. Nothing was changed or deployed.'); return }

    // advance the shared branch, then deploy exactly that commit from the clean release worktree
    git(['merge', '--ff-only', head], { cwd: RELEASE_WT }); moved = true
    const proj = path.join(RELEASE_WT, '.vercel', 'project.json')
    if (!fs.existsSync(proj)) { fs.mkdirSync(path.dirname(proj), { recursive: true }); fs.writeFileSync(proj, JSON.stringify(PROJECT)) }
    out('\nDeploying to production from the release worktree...')
    const d = vercel(['deploy', '--prod', '--yes'], { cwd: RELEASE_WT, inherit: true })
    if (!d || d.status !== 0) {
      git(['reset', '--hard', oldTip], { cwd: RELEASE_WT }); moved = false      // undo only our own fast-forward; your branch is untouched
      die('The deploy failed. release/production was put back where it was. Nothing is live from this attempt. Fix and try again.')
    }

    // confirm Vercel now reports the commit we meant to ship
    let after = null
    for (let i = 0; i < 30; i++) { after = liveDeployment(); if (after.sha === head) break; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 6000) }
    const confirmed = after && after.sha === head
    fs.appendFileSync(logFile(), JSON.stringify({ at: new Date().toISOString(), agent, branch: branchName, from: relTip, to: head, deployment: after?.id, confirmed }) + '\n')
    if (!confirmed) die(`The deploy command succeeded but Vercel does not yet report ${short(head)} as live (it reports ${short(after?.sha)}). Run \`status\` in a minute before doing anything else.`)
    out(`\nLIVE: ${after.id} @ ${short(head)}  (${after.url})`)
    out(`release/production is now ${short(head)}. The other agent must run:  git merge ${BRANCH}  before their next change.`)
  } finally { release() }
}

const [cmd, ...rest] = process.argv.slice(2)
if (cmd === 'status') status()
else if (cmd === 'ship') ship(rest)
else if (cmd === 'unlock') {
  const l = readLock()
  if (!l) out('No lock is held.')
  else if (!rest.includes('--force')) die(`Lock held by ${l.agent} (${l.branch}) for ${ageMin(l.since)} min. Add --force to clear it (only if older than ${STALE_LOCK_MIN} min and the owner is gone).`)
  else if (ageMin(l.since) < STALE_LOCK_MIN) die(`That lock is only ${ageMin(l.since)} min old; its owner may still be deploying. Refusing.`)
  else { release(); out('Stale lock cleared.') }
} else {
  out('Usage:\n  node scripts/release/release.mjs status\n  node scripts/release/release.mjs ship --agent <cc|codex> [--dry-run]\n  node scripts/release/release.mjs unlock --force')
  process.exitCode = cmd ? 1 : 0
}
