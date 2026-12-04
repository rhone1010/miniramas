/* Set medallions, drawn as SVG from data. In progress: emblem on enamel, antique gold, a ring filling clockwise from 12 o'clock and a counter.
   Earned: a full gold perimeter, sculpted laurels and an engraved check, still readable at rail size. */
let serial = 0;

/* One emblem per set, drawn on a 100 x 100 field. `f` = filled gold, `l` = engraved line. */
const EMBLEMS = {
  mineralogist: { f: 'M50 10 66 32 60 82H40L34 32ZM24 40 38 52 40 82H26L16 60ZM76 40 62 52 60 82H74L84 60ZM18 86H82V91H18Z', l: 'M34 32H66M50 10V82M24 40 28 82M76 40 72 82' },
  glassmaker: { f: 'M28 14H72C72 42 63 54 54 57V78H70V86H30V78H46V57C37 54 28 42 28 14Z', l: 'M31 28C42 34 58 22 69 28M36 20C36 36 40 44 46 49' },
  'paper-alchemist': { f: 'M8 34 44 46 50 14 58 48 92 28 70 62 84 86 52 70 24 84 36 58Z', l: 'M44 46 52 70M58 48 52 70M36 58 52 70 70 62M50 14 52 70' },
  metallurgist: { f: 'M20 28H70C82 28 90 32 94 38 82 40 76 46 66 48L62 60 72 76V84H26V76L38 60 34 48C24 46 14 38 8 30ZM30 87H70V91H30Z', l: 'M20 34H68M38 60H62M44 10 40 20M56 8V19M68 11 73 20' },
  naturalist: { f: 'M50 90C20 78 14 46 28 14 50 24 58 42 50 62 58 36 70 28 86 28 88 58 76 80 50 90Z', l: 'M50 90C46 64 40 40 28 14M44 62 30 52M47 74 34 70M52 82C62 62 72 46 86 28M62 66H76M70 52 80 52' },
  illuminator: { f: 'M42 6H58V14H66L74 28H26L34 14H42ZM30 32H70L64 76H36ZM28 80H72V90H28Z', l: 'M50 42C60 54 58 66 50 68 42 66 40 54 50 42ZM12 40 22 44M12 60H22M88 40 78 44M88 60H78' },
  timekeeper: { f: 'M24 8H76V18H70C70 34 62 42 55 50 62 58 70 66 70 82H76V92H24V82H30C30 66 38 58 45 50 38 42 30 34 30 18H24Z', l: 'M37 28H63M50 42V66M38 80C42 70 58 70 62 80' },
  inventor: { f: 'M43 6H57L59 17 68 21 77 14 87 24 80 33 84 42 95 43V57L84 59 80 68 87 77 77 87 68 80 59 84 57 95H43L41 84 32 80 23 87 13 77 20 68 16 59 5 57V43L16 41 20 32 13 23 23 13 32 20 41 16Z', l: 'M50 31A19 19 0 1 1 49.9 31ZM50 43A7 7 0 1 1 49.9 43ZM50 31V43M69 50H57M50 69V57M31 50H43' },
  'master-curator': { f: 'M14 12H86V88H14ZM26 24V76H74V24Z', l: 'M19 17H81V83H19ZM32 68 46 48 54 58 62 44 70 68ZM40 32A5 5 0 1 1 39.9 32Z' },
  'triple-crown': { f: 'M10 32 30 52 50 16 70 52 90 32 82 74H18ZM18 79H82V89H18Z', l: 'M26 66H74M50 54 56 62 50 70 44 62ZM10 28A4 4 0 1 1 9.9 28ZM50 12A4 4 0 1 1 49.9 12ZM90 28A4 4 0 1 1 89.9 28Z' },
};

const ring = r => `M100 ${100 - r}A${r} ${r} 0 1 1 99.99 ${100 - r}`;

function scallop(r, bumps, depth) {
  let d = '';
  for (let i = 0; i <= bumps; i++) {
    const a = i / bumps * Math.PI * 2 - Math.PI / 2, m = a - Math.PI / bumps;
    const x = 100 + Math.cos(a) * r, y = 100 + Math.sin(a) * r;
    d += i ? `Q${(100 + Math.cos(m) * (r + depth)).toFixed(1)} ${(100 + Math.sin(m) * (r + depth)).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}` : `M${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + 'Z';
}

/* Struck rosettes at the four quarters and a crest at the head: only on an earned medallion. */
function rosettes(gold) {
  return [45, 135, 225, 315].map(a => {
    const r = a * Math.PI / 180, x = (100 + Math.cos(r) * 86).toFixed(1), y = (100 + Math.sin(r) * 86).toFixed(1);
    return `<g transform="translate(${x} ${y})"><circle r="9.5" fill="${gold}" stroke="#5a3c14" stroke-width="1.5"/><circle r="5.5" fill="none" stroke="#5a3c14" stroke-width="1" stroke-dasharray="2 1.6"/><circle cx="-1.5" cy="-1.5" r="2.4" fill="#fbeebb"/></g>`;
  }).join('') + `<path d="M76 18 84 2 92 13 100 -3 108 13 116 2 124 18 112 24H88Z" fill="${gold}" stroke="#5a3c14" stroke-width="1.8" stroke-linejoin="round"/><circle cx="100" cy="14" r="3.4" fill="#fbeebb" stroke="#5a3c14"/>`;
}

function laurel(side, gold) {
  let leaves = '';
  for (let i = 0; i < 7; i++) {
    const a = side * (102 + i * 10);
    leaves += `<path d="M0 -9C7 -5 7 5 0 11C-7 5 -7 -5 0 -9Z" transform="rotate(${a} 100 100) translate(100 14) rotate(${side * 62})" fill="${gold}" stroke="#6d4c1c" stroke-width=".8"/>`;
  }
  return leaves;
}

export function medallion({ id, enamel, count = 0, required = 1, earned = false, series = '', state = 'open', size = 'full' }) {
  const n = ++serial, gold = `url(#mg${n})`, art = EMBLEMS[id] || EMBLEMS['master-curator'];
  const share = earned ? 1 : Math.max(0, Math.min(1, count / required));
  const mini = size === 'mini', quiet = state !== 'open' && !earned;
  const label = `${series} ${id.replace(/-/g, ' ')}: ${earned ? 'earned' : `${count} of ${required}`}`.trim();
  return `<svg class="medallion${earned ? ' is-earned' : ''}${quiet ? ' is-quiet' : ''}${mini ? ' is-mini' : ''}" viewBox="0 -6 200 212" role="img" aria-label="${label}">
<defs>
 <linearGradient id="mg${n}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f7e4a8"/><stop offset=".35" stop-color="#bd965e"/><stop offset=".62" stop-color="#f1d58e"/><stop offset="1" stop-color="#8a6128"/></linearGradient>
 <radialGradient id="me${n}" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".34"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".5"/></radialGradient>
</defs>
${earned ? `<path class="medallion__scallop" d="${scallop(87, 24, 11)}" fill="${gold}" stroke="#6d4c1c" stroke-width="1.5"/>` : ''}
<circle cx="100" cy="100" r="82" fill="#2a1a14" stroke="${gold}" stroke-width="3"/>
<circle cx="100" cy="100" r="72" fill="none" stroke="#6f5a3d" stroke-width="9" opacity="${earned ? 0 : .6}"/>
${earned ? `<circle cx="100" cy="100" r="72" fill="none" stroke="${gold}" stroke-width="11"/><circle cx="100" cy="100" r="72" fill="none" stroke="#6d4c1c" stroke-width="3" stroke-dasharray="1.5 6"/>`
    : share ? `<path d="${ring(72)}" fill="none" stroke="${gold}" stroke-width="9" stroke-linecap="round" pathLength="100" stroke-dasharray="${(share * 100).toFixed(2)} 100"/>` : ''}
<circle cx="100" cy="100" r="63" fill="${enamel}" stroke="${gold}" stroke-width="3.5"/>
<circle cx="100" cy="100" r="63" fill="url(#me${n})"/>
<circle cx="100" cy="100" r="55" fill="none" stroke="#f1d58e" stroke-width="1" stroke-dasharray="1 4" opacity=".75"/>
<g transform="translate(62 ${earned ? 56 : 62}) scale(.76)">
 <path d="${art.f}" fill="${gold}" fill-rule="evenodd" stroke="#4a3210" stroke-width="1.4" stroke-linejoin="round"/>
 <path d="${art.l}" fill="none" stroke="#5a3c14" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</g>
${earned ? `${laurel(-1, gold)}${laurel(1, gold)}${rosettes(gold)}<g class="medallion__check"${mini ? ' transform="translate(100 163) scale(1.35) translate(-100 -163)"' : ''}><circle cx="100" cy="163" r="23" fill="${gold}" stroke="#5a3c14" stroke-width="2.5"/><path d="M88 163 97 172 113 154" fill="none" stroke="#3d280b" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M89 161.5 97.5 170 112 153.5" fill="none" stroke="#fbeebb" stroke-width="1.6" stroke-linecap="round"/></g>` : ''}
${!earned && !mini ? `<g><rect x="136" y="8" width="60" height="32" rx="16" fill="#f0ebe1" stroke="${gold}" stroke-width="3"/><text x="166" y="31" text-anchor="middle" font-family="Cormorant Garamond,Georgia,serif" font-size="23" font-weight="700" fill="#591f28">${count}/${required}</text></g>` : ''}
${series && !mini && !earned ? `<g><rect x="55" y="173" width="90" height="23" rx="11.5" fill="#591f28" stroke="${gold}" stroke-width="2"/><text x="100" y="189" text-anchor="middle" font-family="Arial,sans-serif" font-size="12" letter-spacing=".8" fill="#f0ebe1">${series.toUpperCase()}</text></g>` : ''}
</svg>`;
}

/* The collector seal laid over an effect already collected. Distinct from the selection glow: a solid struck seal, not a halo. */
export function seal() {
  return `<svg class="collector-seal" viewBox="0 0 48 48" aria-label="Collected" role="img"><path d="M24 2l4.3 4.2 5.8-1.6 1.6 5.8 5.8 1.6-1.6 5.8L44 22.2l-4.1 4.3 1.6 5.8-5.8 1.6-1.6 5.8-5.8-1.6L24 46l-4.3-4-5.8 1.6-1.6-5.8-5.8-1.6 1.6-5.8L4 24l4.1-4.3-1.6-5.8 5.8-1.6 1.6-5.8 5.8 1.6z" fill="#c9a15c" stroke="#5a3c14" stroke-width="1.5"/><circle cx="24" cy="24" r="13" fill="#e9cf8d" stroke="#5a3c14" stroke-width="1"/><path d="M17 24.5l5 5 9.5-10.5" fill="none" stroke="#3d280b" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}
