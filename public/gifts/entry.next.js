import {GiftBackend,GiftApiError} from '../gift-wizard/backend.next.js';
import {beautyPhoto} from '../gift-wizard/beauty-scenes.next.js';
import {betaReady} from '../free-beta.next.js';
import {mountPreviewOnlyNotice} from '../gift-wizard/preview-only.next.js';

void betaReady.then(mode=>mountPreviewOnlyNotice(mode,'entry'));

const api=new GiftBackend((url,init)=>fetch(url,init));
const element=id=>document.getElementById(id);
const registries={};
const paidGift=s=>!!s.order.orderId&&!['none','checkout_open','cancelled'].includes(s.order.state);
const resumeURL=id=>'/gift-wizard.next.html?sessionId='+encodeURIComponent(id);

export function sessionCards(latest,details,products,registry,seriesLabels){
 const recent=[...latest.recent];
 if(latest.current&&!recent.some(g=>g.sessionId===latest.current.sessionId))recent.unshift({sessionId:latest.current.sessionId,lastActivityAt:'',series:latest.current.source.series});
 return recent.sort((a,b)=>Date.parse(b.lastActivityAt||b.createdAt||'')-Date.parse(a.lastActivityAt||a.createdAt||'')).flatMap(g=>{
  const d=details.get(g.sessionId);if(!d||paidGift(d))return [];
  const generation=d.generations?.items.find(x=>x.generationId===d.lines[0]?.generationId)||d.generations?.items.filter(x=>x.status==='ready'&&x.url).at(-1);
  const preview=d.batches.flatMap(b=>b.previews).find(p=>p.previewId===d.artworkPreviewId);
  const effectId=d.generations?.effectId||preview?.effectId;
  const series=seriesLabels[d.source.series],effect=registry[d.source.series]?.effects.find(e=>e.id===effectId)?.label;
  const productId=d.lines[0]?.productId||d.generations?.items.at(-1)?.productId;
  const product=products.find(p=>p.id===productId?.split(':')[0]);
  return [{id:g.sessionId,title:[series,effect].filter(Boolean).join(' · '),product:product?.label,thumbnail:generation?.selectionUrl||generation?.url||preview?.url||d.source.photoUrl,href:resumeURL(g.sessionId)}];
 });
}
function renderCards(cards){
 const list=element('gift-session-list');list.replaceChildren();
 for(const card of cards){
  const article=document.createElement('article');article.className='gift-session-card';
  if(card.thumbnail){const img=document.createElement('img');img.src=card.thumbnail;img.alt=card.title;img.loading='lazy';article.append(img)}
  const title=document.createElement('h3');title.textContent=card.title;article.append(title);
  if(card.product){const product=document.createElement('p');product.textContent=card.product;article.append(product)}
  const link=document.createElement('a');link.className='hp-cta';link.href=card.href;link.textContent='Continue Gift';article.append(link);list.append(article);
 }
 element('gift-sessions').hidden=!cards.length;
 element('continue-link').href=cards.length?'#gift-sessions':'/gift-wizard.next.html';
}
async function loadSessions(products){
 element('gift-recovery').hidden=true;
 try{
  const latest=await api.restoreLatest(),details=new Map();
  if(latest.current)details.set(latest.current.sessionId,latest.current);
  await Promise.all(latest.recent.filter(g=>!details.has(g.sessionId)).map(async g=>{try{details.set(g.sessionId,await api.restore(g.sessionId))}catch{}}));
  // Series labels are read from the existing shared masthead's navigation registry.
  const labels=Object.fromEntries(['portraits','groups','pets'].map(id=>[id,document.querySelector('.liten-masthead a[href="/'+id+'"]')?.textContent.trim()]));
  renderCards(sessionCards(latest,details,products,registries,labels));
 }catch(error){
  element('gift-recovery').hidden=false;
  const button=element('gift-signin');
  if(error instanceof GiftApiError&&error.status===401){button.textContent='Sign in';button.onclick=()=>window.LitenAuth.open('/gifts.next.html#gift-sessions');element('continue-link').href='#gift-recovery'}
  else{button.textContent='Try again';button.onclick=()=>void loadSessions(products)}
 }
}
async function start(){
 const response=await fetch('/gift-wizard/catalog.next.json');if(!response.ok)throw Error('catalog_unavailable');const {products}=await response.json();
 const grid=element('gift-product-grid');
 for(const product of products){const figure=document.createElement('figure'),img=document.createElement('img'),label=document.createElement('figcaption');img.src=beautyPhoto(product);img.alt=product.label;img.width=400;img.height=400;img.loading='lazy';label.textContent=product.label;figure.append(img,label);grid.append(figure)}
 for(const [series,path] of [['portraits','/effect-registry.js'],['groups','/groups-registry.js'],['pets','/pets-registry.js']]){await import(path);registries[series]=window.EFFECT_REGISTRY}
 await loadSessions(products);
}
void start().catch(()=>{element('gift-recovery').hidden=false;const button=element('gift-signin');button.textContent='Try again';button.onclick=()=>location.reload()});
