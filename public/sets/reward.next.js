/* Create My Reward: Upload Photo, existing photo analysis, Choose a Shape, Craft, then My Collection.
   It reuses the Studio's own analysis (/api/v1/{series}/analyze, with its eligibility and age rules) and its own render and delivery pipeline.
   Whether the reward may be created is decided on the server (POST /api/v1/sets/rewards); this page asks and shows the answer. No payment of any kind appears here. */
import { escapeText as esc, loadSets, rewardArt } from './words.next.js';

const params = new URLSearchParams(location.search);
const setId = params.get('set') || '', edition = params.get('edition') || '';
const panel = document.querySelector('.rw-panel'), rewardBox = document.querySelector('.rw-reward');
const STEPS = ['photo', 'shape', 'craft'];
document.querySelectorAll('.rw-steps li').forEach((li, i) => li.dataset.n = i + 1 + '.');
const SERIES_NAME = { portraits: 'Portraits', pets: 'Pets', groups: 'Groups' };
const SHAPES = [['2:3', 'Portrait', 'Portrait'], ['3:2', 'Landscape', 'Landscape'], ['1:1', 'Square', 'Square'], ['9:16', 'Mobile', 'Mobile']];
const FILE = { portraits: { Mobile: 'Portraits - Mobile' }, pets: { Mobile: 'Pets - Mobilet' }, groups: { Mobile: 'Groups - Mobile' } };

const state = { series: edition === 'cross' ? null : edition, photo: null, b64: null, analysis: null, aspect: '2:3', requestId: crypto.randomUUID(), set: null, ed: null };

const step = name => document.querySelectorAll('.rw-steps li').forEach(li => {
  const i = STEPS.indexOf(li.dataset.step), at = STEPS.indexOf(name);
  li.toggleAttribute('aria-current', i === at); if (i === at) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
  li.classList.toggle('is-done', i < at);
});
const say = (title, body, extra = '') => { panel.innerHTML = `<h1>${title}</h1>${body ? `<p>${body}</p>` : ''}${extra}`; };
const note = (text, error) => `<p class="rw-note${error ? ' rw-error' : ''}" role="${error ? 'alert' : 'status'}">${text}</p>`;
const busy = text => { panel.innerHTML = `<p class="rw-loading fb-comp" role="status">${text}</p>`; };

/* ---- Steps ---- */
function chooseSeries() {
  step('photo');
  say('Choose a Series', 'Triple Crown grants one complimentary creation in the Series you choose.',
    `<div class="rw-row">${Object.entries(SERIES_NAME).map(([id, n]) => `<button type="button" class="rw-btn" data-series="${id}">${n}</button>`).join('')}</div>`);
  panel.onclick = ev => { const b = ev.target.closest('[data-series]'); if (b) { state.series = b.dataset.series; photoStep(); } };
}

function photoStep(message) {
  step('photo');
  say('Upload your photo', `Choose the photograph for your ${esc(state.ed.reward.name)} creation in ${SERIES_NAME[state.series]}. It goes through the same photo check as every Studio creation.`,
    `${message || ''}<label class="rw-drop"><input type="file" accept="image/*" aria-label="Choose a photo"><strong>Choose a photo</strong><span>or drop it here</span></label>`);
  const drop = panel.querySelector('.rw-drop'), input = panel.querySelector('input');
  input.onchange = () => input.files[0] && take(input.files[0]);
  ['dragover', 'dragenter'].forEach(t => drop.addEventListener(t, ev => { ev.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('is-over')));
  drop.addEventListener('drop', ev => { ev.preventDefault(); const f = ev.dataTransfer.files[0]; if (f) take(f); });
  panel.onclick = null;
}

/* The photograph is scaled to what the engines need (long side 1600px) and carried as JPEG, the way the Studio does. */
function shrink(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, 1600 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      const data = c.toDataURL('image/jpeg', .9); resolve({ url: data, b64: data.split(',')[1] });
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('unreadable')); };
    img.src = url;
  });
}

async function take(file) {
  if (!/^image\//.test(file.type)) return photoStep(note('That file is not a picture. Please choose a photo.', true));
  busy('Looking at your photograph…');
  let shot;
  try { shot = await shrink(file); } catch (_) { return photoStep(note('That photo could not be read. Please try another.', true)); }
  state.photo = shot.url; state.b64 = shot.b64;
  let res, data = {};
  try {
    res = await fetch(`/api/v1/${state.series}/analyze`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state.series === 'groups' ? { source_images_b64: [shot.b64] } : { source_image_b64: shot.b64 }) });
    data = await res.json().catch(() => ({}));
  } catch (_) { return photoStep(note('The photo check could not be reached. Please try again.', true)); }
  if (res.status === 401) return say('Sign in to continue', 'Your reward belongs to your account.', '<div class="rw-row"><a class="rw-btn is-gold" href="/account">Sign in</a></div>');
  if (res.status === 403 || data.code === 'age_restricted') return photoStep(note('This photograph appears to show someone under 18. Liten and Co crafts images of adults only. Please choose a different photo.', true));
  if (!res.ok || data.ok === false) return photoStep(note(state.series === 'groups' ? 'We could not find people in that photo. Please choose a group photo.' : 'That photo could not be used. Please choose another.', true));
  state.analysis = data;
  /* The engine's own advice about whether this photo suits this Series: the customer may keep it or choose another. */
  const decision = data.routing && data.routing.decisions && data.routing.decisions[state.series];
  if (decision && !decision.match) return redirectNote(decision);
  shapeStep();
}

function redirectNote(decision) {
  say('Is this the right photo?', esc(decision.userMessage || 'This photo may suit another Series better.'),
    `<div class="rw-photo"><img src="${state.photo}" alt="Your photograph"></div><div class="rw-row"><button type="button" class="rw-btn is-quiet" data-act="other">Choose another photo</button><button type="button" class="rw-btn" data-act="keep">${esc(decision.stayLabel || 'Use it anyway')}</button></div>`);
  panel.onclick = ev => { const b = ev.target.closest('[data-act]'); if (!b) return; if (b.dataset.act === 'keep') shapeStep(); else photoStep(); };
}

function allowedShapes() {
  if (state.series !== 'groups') return SHAPES;
  const n = Number(state.analysis && state.analysis.subject_count) || 0;
  const ok = n <= 0 ? ['2:3', '3:2', '1:1', '9:16'] : n <= 3 ? ['9:16', '2:3', '1:1'] : n <= 9 ? ['2:3', '3:2', '1:1'] : ['3:2'];
  return SHAPES.filter(s => ok.includes(s[0]));
}

function shapeStep() {
  step('shape');
  const shapes = allowedShapes();
  if (!shapes.some(s => s[0] === state.aspect)) state.aspect = shapes[0][0];
  say('Choose a Shape', 'The shape of your finished artwork. Every shape the Studio offers for this Series is available.',
    `<div class="rw-photo"><img src="${state.photo}" alt="Your photograph"><button type="button" class="rw-btn is-quiet" data-act="photo">Change photo</button></div>
     <ul class="rw-shapes">${shapes.map(([ratio, name]) => `<li><button type="button" class="rw-shape" data-aspect="${ratio}" aria-pressed="${ratio === state.aspect}"><img src="/assets/shape-chooser/${encodeURIComponent((FILE[state.series] || {})[name] || `${SERIES_NAME[state.series]} - ${name}`)}.png" alt=""><span>${name}</span><small>${ratio.replace(':', ' : ')}</small></button></li>`).join('')}</ul>
     <div class="rw-row"><button type="button" class="rw-btn is-gold" data-act="craft">Craft My Reward</button></div>`);
  panel.onclick = ev => {
    const s = ev.target.closest('[data-aspect]'), a = ev.target.closest('[data-act]');
    if (s) { state.aspect = s.dataset.aspect; panel.querySelectorAll('[data-aspect]').forEach(x => x.setAttribute('aria-pressed', String(x === s))); }
    else if (a && a.dataset.act === 'photo') photoStep();
    else if (a && a.dataset.act === 'craft') craft();
  };
}

const REFUSALS = {
  not_earned: 'This achievement has not been earned yet.',
  already_redeemed: 'The complimentary creation for this achievement has already been used.',
  already_in_progress: 'Your reward is already being crafted. You will find it in My Collection.',
  rewards_unavailable: 'Reward creation is not open yet. Your achievement is safe and stays earned.',
  shape_not_allowed: 'That shape is not available for this photo. Please choose another.',
  auth_required: 'Please sign in to create your reward.',
};

async function craft() {
  step('craft');
  busy(`Crafting your ${esc(state.ed.reward.name)}…`);
  let res, data = {};
  try {
    res = await fetch('/api/v1/sets/rewards', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ setId, edition, series: state.series, sourceImageRef: state.b64, aspect_ratio: state.aspect, requestId: state.requestId }) });
    data = await res.json().catch(() => ({}));
  } catch (_) { return failed('The reward service could not be reached. Nothing was used. Please try again.'); }
  if (!res.ok || !data.portfolioId) return failed(REFUSALS[data.error] || 'Your reward could not be started. Nothing was used. Please try again.', data.error === 'already_in_progress' || data.error === 'already_redeemed');
  /* The same dispatch the Studio uses starts the render; the page then follows its progress. */
  fetch(`/api/v1/portfolios/${encodeURIComponent(data.portfolioId)}/dispatch`, { method: 'POST', credentials: 'same-origin' }).catch(() => {});
  follow(data.portfolioId);
}

function failed(message, toCollection) {
  say('Your reward', '', note(esc(message), true) + `<div class="rw-row">${toCollection ? `<a class="rw-btn is-gold" href="/collection?from=${state.series}">View My Collection</a>` : '<button type="button" class="rw-btn is-gold" data-act="again">Try again</button>'}<a class="rw-btn is-quiet" href="/sets?from=${edition}#set=${setId}">Back to Collection Rewards</a></div>`);
  panel.onclick = ev => { if (ev.target.closest('[data-act=again]')) { state.requestId = crypto.randomUUID(); shapeStep(); } };
}

async function follow(id) {
  const started = Date.now();
  for (;;) {
    await new Promise(r => setTimeout(r, 4000));
    let s = null;
    try { const r = await fetch(`/api/v1/portfolios/${encodeURIComponent(id)}/status`, { credentials: 'same-origin', cache: 'no-store' }); if (r.ok) s = await r.json(); } catch (_) {}
    const item = s && s.items && s.items[0];
    if (item && item.status === 'done') { location.assign(`/collection?from=${state.series}`); return; }
    if (s && (s.status === 'failed' || (item && item.status === 'failed' && !item.recovery))) {
      state.requestId = crypto.randomUUID();
      return failed('Your reward could not be completed, and nothing was used. You can try again.');
    }
    if (Date.now() - started > 9 * 60e3) { location.assign(`/collection?from=${state.series}`); return; }
  }
}

/* ---- Start ---- */
loadSets().then(data => {
  const set = data.sets.find(s => s.id === setId), ed = set && set.editions.find(e => e.edition === edition);
  if (!set || !ed) return say('Reward not found', 'That achievement does not exist.', '<div class="rw-row"><a class="rw-btn" href="/sets">Collection Rewards</a></div>');
  state.set = set; state.ed = { ...ed, reward: set.reward };
  rewardBox.innerHTML = `<span class="rw-kicker">Complimentary reward</span><img src="${esc(rewardArt(set, edition))}" alt="${esc(set.reward.name)}"><strong>${esc(set.reward.name)}</strong><p>${esc(set.reward.description)} One creation, no charge.</p>`;
  if (!data.signedIn) return say('Sign in to continue', 'Your reward belongs to your account.', '<div class="rw-row"><a class="rw-btn is-gold" href="/account">Sign in</a></div>');
  if (!ed.earned) return say(esc(set.name), 'Complete this achievement to create your reward.', `<div class="rw-row"><a class="rw-btn is-gold" href="/sets?from=${edition}#set=${setId}">See what is left</a></div>`);
  if (ed.reward.state === 'redeemed') return say('Your reward', 'You have already created this reward.', `<div class="rw-row"><a class="rw-btn is-gold" href="/collection?from=${edition === 'cross' ? 'portraits' : edition}">View My Reward</a></div>`);
  if (ed.reward.state === 'crafting') return say('Your reward', 'It is being crafted now.', `<div class="rw-row"><a class="rw-btn is-gold" href="/collection?from=${edition === 'cross' ? 'portraits' : edition}">View My Collection</a></div>`);
  if (!data.rewardsEnabled) return say('Reward creation opens soon', 'Your achievement is earned and stays earned. Creating the reward is not open yet.', `<div class="rw-row"><a class="rw-btn" href="/sets?from=${edition}#set=${setId}">Back to Collection Rewards</a></div>`);
  if (state.series) photoStep(); else chooseSeries();
}).catch(() => say('Your reward could not be loaded', 'Please try again.', '<div class="rw-row"><a class="rw-btn" href="/sets">Collection Rewards</a></div>'));
