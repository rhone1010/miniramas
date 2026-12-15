/* Homepage promotion of Sets, directly below the hero (below the fold on phones). Discovery is open to everyone: every achievement and reward can be explored
   signed out. Personal progress and creating a reward need an account, and that is asked for on Collection Rewards, not here. */
import { medal } from './medal.next.js';
import { mountDeck } from './deck.next.js';
import { loadSets, escapeText as esc, detailUrl, firstEdition } from './words.next.js';

const FEATURED = ['mineralogist', 'glassmaker', 'metallurgist', 'master-curator', 'triple-crown'];

const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = '/sets/promo.next.css'; document.head.append(style);
const section = document.createElement('section');
section.className = 'sets-promo'; section.setAttribute('aria-labelledby', 'sets-promo-title');
section.innerHTML = `<div class="sets-promo__intro"><p class="sets-promo__eyebrow">Collection Rewards</p>
<h2 id="sets-promo-title">Collect artwork. Unlock exclusive effects for free.</h2>
<p class="sets-promo__copy">Each medallion is a themed collection of effects. Create artwork in the qualifying effects, fill the medallion, and receive an exclusive effect on us.</p>
<ul class="sets-promo__medals"></ul>
<a class="sets-promo__cta" href="/sets">See the Rewards</a></div>
<div class="sets-promo__deck" aria-label="Exclusive rewards"></div>`;

function place() {
  /* Phones and tablets show the Series composition instead of the hero: the section follows it, below the first screen. */
  const series = matchMedia('(max-width:1023px)').matches && (document.querySelector('.m-intro') || document.querySelector('.m-series'));
  const hero = document.querySelector('.tri-hero');
  const anchor = series || hero || document.getElementById('groups-hero');
  if (anchor && anchor.nextElementSibling !== section) anchor.after(section);
}
place();
/* The desktop hero is mounted and removed as the window crosses its breakpoint. */
new MutationObserver(place).observe(document.body, { childList: true, subtree: true });
addEventListener('resize', place);

loadSets().then(data => {
  const sets = data.sets;
  section.querySelector('.sets-promo__medals').innerHTML = FEATURED.map(id => sets.find(s => s.id === id)).filter(Boolean).map(set => {
    const e = set.editions.find(x => x.edition === firstEdition(set));
    return `<li><a href="${detailUrl(set.id, e.edition)}" aria-label="${esc(set.name)} achievement">${medal({ id: set.id, name: set.name, count: e.count, required: e.required, earned: e.earned, series: e.series, edition: e.edition, size: 'md' })}</a></li>`;
  }).join('');
  mountDeck(section.querySelector('.sets-promo__deck'), sets.map(s => ({ id: s.id, name: s.reward.name, art: s.reward.art, label: `${s.reward.name}, reward for ${s.name}` })),
    { initial: 4, label: 'Exclusive rewards', onOpen: it => { const set = sets.find(s => s.id === it.id); location.assign(detailUrl(set.id, firstEdition(set))); } });
}).catch(() => { section.querySelector('.sets-promo__deck').remove(); section.style.gridTemplateColumns = '1fr'; });
