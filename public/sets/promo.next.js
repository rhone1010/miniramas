/* Homepage invitation to My Sets, placed directly below the hero. Discovery is open to everyone; progress asks for sign-in on /sets. */
import { medallion } from './medallion.next.js';

const FEATURED = [['mineralogist', '#2f6b57'], ['glassmaker', '#1f5f7a'], ['triple-crown', '#7a5a14'], ['metallurgist', '#6b3f2a'], ['naturalist', '#3f5a24']];

const style = document.createElement('link'); style.rel = 'stylesheet'; style.href = '/sets/promo.next.css'; document.head.append(style);
const section = document.createElement('section');
section.className = 'sets-promo'; section.setAttribute('aria-labelledby', 'sets-promo-title');
section.innerHTML = `<p class="sets-promo__eyebrow">The Art of Collecting</p>
<h2 id="sets-promo-title">Every Creation Brings a New Discovery</h2>
<p class="sets-promo__copy">Explore artistic worlds, complete collectible sets and earn beautiful achievement badges. Every completed set rewards you with an exclusive complimentary effect.</p>
<ul class="sets-promo__medals" aria-hidden="true">${FEATURED.map(([id, enamel]) => `<li>${medallion({ id, enamel, count: 1, required: 1, earned: true })}</li>`).join('')}</ul>
<a class="sets-promo__cta" href="/sets">Discover the Sets</a>`;

function place() {
  /* Phones and tablets show the Series composition instead of the hero: the invitation follows it, below the first screen. */
  const series = matchMedia('(max-width:1023px)').matches && document.querySelector('.m-series');
  const hero = document.querySelector('.semicircle-hero');
  const anchor = series || hero || document.getElementById('groups-hero');
  if (anchor && anchor.nextElementSibling !== section) anchor.after(section);
}
place();
/* The desktop hero is mounted and removed as the window crosses its breakpoint. */
new MutationObserver(place).observe(document.body, { childList: true, subtree: true });
addEventListener('resize', place);
