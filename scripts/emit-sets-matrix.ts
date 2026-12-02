// scripts/emit-sets-matrix.ts -> docs/SETS/eligibility-matrix.md, generated from the catalog so the document cannot drift from the rules.
import { mkdirSync, writeFileSync } from 'node:fs'
import { SETS, type Edition } from '../lib/sets/catalog'
import { OFFERED_EFFECTS } from '../lib/sets/effects'

const name = (e: Edition, id: string) => `${OFFERED_EFFECTS[`${e.edition}:${id}`]?.label ?? id} (\`${id}\`)`
const NAMES = { portraits: 'Portraits', pets: 'Pets', groups: 'Groups', cross: 'Cross-Series' }
const STATUS = { ready: 'Ready', needs_approval: 'Needs your approval', not_offered: 'Not offered' }

const summary = ['| Set | Portraits | Pets | Groups |', '|---|---|---|---|']
for (const s of SETS.filter(s => s.id !== 'triple-crown')) summary.push(`| ${s.name} | ${s.editions.map(e => `${STATUS[e.status]} (${Math.min(e.families.length, e.required)}/${e.required})`).join(' | ')} |`)
summary.push('', 'Triple Crown is cross-Series: one finished artwork in each of Portraits, Pets and Groups. Ready.')

const detail: string[] = []
for (const s of SETS.filter(s => s.id !== 'triple-crown')) {
  detail.push('', `## ${s.name}`)
  for (const e of s.editions) {
    detail.push('', `**${NAMES[e.edition]}** · ${STATUS[e.status]} · needs ${e.required}`)
    if (s.id === 'master-curator') detail.push(`- Any ${e.required} of ${e.families.length} Artists Studio effects: ${e.families.map(f => f.ids.map(i => name(e, i)).join(' or ')).join(', ')}`)
    else for (const f of e.families) detail.push(`- ${f.concept}: ${f.ids.map(i => name(e, i)).join(' or ')}${f.confirm ? ` — ${f.confirm}; confirm` : ''}`)
    for (const p of e.proposals) detail.push(`- _Proposal, not counted_ · ${p.concept}: ${p.ids.length ? p.ids.map(i => name(e, i)).join(' or ') : 'no candidate'}. ${p.note}`)
  }
}

mkdirSync('docs/SETS', { recursive: true })
writeFileSync('docs/SETS/eligibility-matrix.md', `# Founding Sets: eligibility matrix

Generated from \`lib/sets/catalog.ts\` by \`scripts/emit-sets-matrix.ts\`. Every effect id is checked against the server registries by \`lib/sets/sets.test.ts\`.

## Summary (filled slots / required)

${summary.join('\n')}

## Rules proposed for approval

1. A set requires every listed concept. Master Curator requires any five; Triple Crown any one artwork per Series.
2. Only finished artwork counts. Free-beta artwork counts too.
3. Portrait man and woman variants are one effect.
4. In Groups, Master Curator treats a style and its faces layout as one effect.
5. An edition that is not Ready shows its collected effects but cannot be completed.
6. A badge, once earned, is kept.
${detail.join('\n')}
`)
console.log('docs/SETS/eligibility-matrix.md written')
