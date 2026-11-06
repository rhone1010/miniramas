# Release process: one shared baseline (CC and Codex)

**Why.** On 2026-11-06 both agents deployed to litenco.com from their own branches. Each deploy silently removed the other's work
(Codex's beta build removed the Admin acknowledgement feature; an Admin build had earlier replaced beta work). Every deploy is a CLI
deploy of a working directory, so Vercel could not tell. This process makes the shared branch the only thing that ships.

## The baseline

| | |
|---|---|
| Shared release branch | **`release/production`** (local branch of the one shared repository, so both agents see it) |
| Deploy-only worktree | `E:/Dev/_release/liten-release` (clean checkout of that branch; nobody edits there) |
| Started at | `e6116fe292f39daddfaba2cd2fd8aa8c0c354616` = the build live on litenco.com on 2026-11-06 (`dpl_AyxiYDom`: Admin usability + acknowledgements + Codex beta `adf5e432`), built from a clean tree |
| Each agent's own branches and worktrees | unchanged. Keep working in them as before |

Not `main`: `origin/main` is from 2026-09-15, has 5 commits that are not in what is live and lacks 562 that are. Making it match would
need a force-push. The Vercel project also names `main` as its production branch, so a push there could trigger a build of old code.
Do not push to `main`.

## Rules (both agents)

1. Production changes only through `scripts/release/release.mjs ship`. Never `vercel deploy --prod` by hand.
2. Integrate before you ship: your commit must contain `release/production`.
3. One ship at a time (the script holds a lock).
4. Migrations are never applied by the script. State migration needs in your report, as before.
5. If the script stops you, follow its message. Do not bypass it.

## Procedure

```text
node scripts/release/release.mjs status                      # start of work, and before shipping
# ... develop on your own branch/worktree as usual ...
git merge release/production                                 # 1. integrate what is live (resolve conflicts, keep both agents' work)
# re-run your tests, type check and build                    # 2. verify the combination, not just your part
git commit                                                   # 3. commit (only committed work ships)
node scripts/release/release.mjs ship --agent cc --dry-run   # 4. every check, changes nothing
node scripts/release/release.mjs ship --agent cc             # 5. (Codex: --agent codex)
```

`ship` stops, with a plain message, unless: no other ship is running; **Production's live commit is already inside
`release/production`** (nobody deployed around the process); your commit contains `release/production`; the deploy worktree is clean.
Then it fast-forwards `release/production` to your commit, deploys that exact commit from the deploy worktree, confirms Vercel reports
it as live, and logs it (`<git-dir>/liten-release.log`). A failed deploy puts `release/production` back and changes nothing live.
Afterwards the **other agent** runs `git merge release/production` before their next change.

## When it stops you

| Message | Meaning | What to do |
|---|---|---|
| `does not contain release/production` | stale branch: shipping would drop the other agent's work | `git merge release/production`, re-test, ship again |
| `DRIFT` (live ahead / diverged / not in this repository) | someone deployed outside the process | do not ship; tell Rich. Reconcile on purpose: review the live commit, merge it into `release/production` via the deploy worktree, then continue |
| `Another release is in progress` | the other agent is shipping | wait, run `status`, retry |
| lock older than 60 min | the other agent's run died | a person runs `release.mjs unlock --force` |
| `Could not read the live deployment` | not signed in to the Vercel CLI | sign in, retry (nothing was changed) |

**Roll back** by committing a revert on your branch and shipping it normally. That keeps the shared branch honest.

## Limits (be honest about these)

* Vercel cannot block a CLI deploy made outside this script. The guard works because both agents use it and because `status` / `ship`
  detect the damage (DRIFT) before anyone ships on top of it. Do not run `vercel deploy --prod` directly.
* `release/production` lives in the shared local repository. It is deliberately not pushed to GitHub: a push can trigger a Vercel build.
  Back it up with `git bundle` if needed.
* The script checks lineage, not quality. Your tests and build (step 2) are still yours to run.

## Test

`node scripts/release/release.test.mjs`: 24 checks on a throwaway repository with a stand-in Vercel CLI (stale branch, drift, concurrent
ships, failed deploy rollback, not signed in, dirty deploy worktree). It cannot reach Production.
