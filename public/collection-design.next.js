/* Shared Collection presentation. Ownership, redemption and checkout remain server-authoritative. */
(function(){
'use strict';
if(!document.documentElement.classList.contains('shared-collection-entry')||!window.mycoll)return;
const grid=document.getElementById('mycollGrid'), root=document.getElementById('mycoll');
// Collection contains all three series; its legacy host registry is Pets-only.
window.LitenCollectionRegistries={pets:window.PETS_REGISTRY||window.EFFECT_REGISTRY};
void (async()=>{for(const [series,url] of [['portraits','/effect-registry.js'],['groups','/groups-registry.js']]){const original=window.EFFECT_REGISTRY;try{await import(url);window.LitenCollectionRegistries[series]=window.EFFECT_REGISTRY;}finally{window.EFFECT_REGISTRY=original;}}if(window.FEATURED){const name=document.querySelector('.mc-artwork-name');if(name)name.textContent=pieceDisplayName(window.FEATURED);}})().catch(()=>{});
let sort='newest',pendingKey=null,fullKey=null,fullSource=null,fullToken=0;
let mobileView=null;
{try{mobileView=JSON.parse(sessionStorage.getItem('liten_collection_mobile_view')||'null');if(mobileView){if(['all','preview','purchased'].includes(mobileView.state))MC_STATE=mobileView.state;if(['all','Portraits','Groups','Pets'].includes(mobileView.series))MC_SERIES=mobileView.series;if(['newest','oldest'].includes(mobileView.sort))sort=mobileView.sort;}}catch(_){} }
function retainMobileView(){try{sessionStorage.setItem('liten_collection_mobile_view',JSON.stringify({state:MC_STATE,series:MC_SERIES,sort,scroll:grid.scrollTop}));}catch(_){} }
addEventListener('pagehide',retainMobileView);

let collectionSignedOut=false,collectionAuthPending=true,collectionLoaded=!!window.REAL_PIECES,collectionLoadFailed=false,collectionRequest=null;
const originalCollectionGrid=window.renderMyCollectionGrid,originalCollectionLoad=window.renderCollection;
function showCollectionSignin(){
 grid.replaceChildren();
 const empty=document.createElement('div');empty.className='mycoll__empty';
 const message=document.createElement('p');message.textContent='Sign in or create an account to see your created images';
 const button=document.createElement('button');button.type='button';button.className='mc-primary';button.textContent='Sign in';
 button.onclick=()=>window.LitenAuth?window.LitenAuth.open():window.openSignin();
 empty.append(message,button);grid.append(empty);
}
function paintCollectionState(){
 const loading=collectionAuthPending||(!collectionSignedOut&&!collectionLoaded&&!collectionLoadFailed);
 grid.setAttribute('aria-busy',String(loading));
 if(loading){grid.innerHTML='<div class="mc-collection-loading" role="status" aria-label="My Collection">'+MC_MARK_HTML+'</div>';return;}
 if(collectionSignedOut){showCollectionSignin();return;}
 if(collectionLoadFailed&&!collectionLoaded){grid.innerHTML='<div class="mycoll__empty"><p>That action could not be completed. Please try again.</p><button class="mc-primary" type="button">Try again</button></div>';grid.querySelector('button').onclick=()=>window.renderCollection();return;}
 return originalCollectionGrid.apply(window,arguments);
}
window.renderMyCollectionGrid=paintCollectionState;
window.renderCollection=function(){
 if(collectionRequest)return collectionRequest;
 collectionLoadFailed=false;paintCollectionState();
 collectionRequest=Promise.resolve().then(()=>originalCollectionLoad.apply(window,arguments)).then(result=>{if(result!==null||window.REAL_PIECES){collectionLoaded=true;}else collectionLoadFailed=true;return result;},error=>{collectionLoadFailed=true;throw error;}).finally(()=>{collectionRequest=null;paintCollectionState();});
 return collectionRequest;
};
paintCollectionState();
fetch('/api/v1/auth/me',{credentials:'same-origin',cache:'no-store'}).then(r=>r.status===401?{user:null}:r.ok?r.json():null).then(result=>{collectionAuthPending=false;if(!result){collectionLoadFailed=true;paintCollectionState();return;}collectionSignedOut=!result.user;if(!collectionSignedOut&&!collectionLoaded){window.renderCollection().catch(()=>{});}else paintCollectionState();}).catch(()=>{collectionAuthPending=false;collectionLoadFailed=true;paintCollectionState();});
const busy=new Set();
const svg=(paths)=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths+'</svg>';
const icons={filter:svg('<path d="M3 4h18l-7 8v8l-4-2v-6z"/>'),download:svg('<path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/>'),share:svg('<circle cx="5" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8 10 7-4M8 14l7 4"/>'),post:svg('<rect x="3" y="3" width="18" height="18"/><circle cx="8" cy="8" r="1"/><path d="m4 18 6-6 4 4 3-3 4 5"/>'),print:svg('<path d="M6 6V3h14v14h-3M3 9V6h14v14h-3"/><rect x="6" y="9" width="15" height="13"/><path d="m7 20 4-5 3 3 3-4 4 6"/>')};
function makeDialog(id,cls,title,body){const d=document.createElement('dialog');d.id=id;d.className='mc-design-dialog '+cls;d.setAttribute('aria-labelledby',id+'Title');d.innerHTML=body;document.body.append(d);let focus=null;d.addEventListener('close',()=>{if(focus?.isConnected)focus.focus();if(!document.querySelector('.mc-design-dialog[open]'))document.body.classList.remove('mc-dialog-open');});d.addEventListener('click',e=>{if(e.target===d||e.target.closest('[data-close]'))d.close();});d.openFor=()=>{if(d.open)return;focus=document.activeElement;document.body.classList.add('mc-dialog-open');d.showModal();};return d;}
const close='<button class="mc-design-close" type="button" data-close aria-label="Close">×</button>';
const head=document.createElement('header');head.className='mc-design-head';head.innerHTML='<h1>My Collection</h1><button type="button" class="mc-filter-open" aria-haspopup="dialog">'+icons.filter+'<span>Filter</span><span aria-hidden="true">⌄</span></button>';root.prepend(head);const restoredFilterCount=(MC_STATE!=='all'?1:0)+(MC_SERIES!=='all'?1:0)+(sort!=='newest'?1:0);paintFilterButton(restoredFilterCount);
function paintFilterButton(count){const b=head.querySelector('.mc-filter-open');b.classList.toggle('is-active',count>0);b.setAttribute('aria-label',count?'Filter · '+count+' active':'Filter');b.setAttribute('title',count?'Filter · '+count+' active':'Filter');}
const mobileBack=document.createElement('button');mobileBack.type='button';mobileBack.className='mc-mobile-back';mobileBack.setAttribute('aria-label','Back');mobileBack.textContent='←';
head.prepend(mobileBack);
const collectionRail=document.getElementById('discoveryRail'),railParent=collectionRail?.parentElement,railNext=collectionRail?.nextSibling;
function placeCollectionRail(){if(!collectionRail)return;if(matchMedia('(max-width:1023px)').matches){if(collectionRail.parentElement!==root)head.after(collectionRail);}else if(collectionRail.parentElement!==railParent){railParent.insertBefore(collectionRail,railNext?.parentElement===railParent?railNext:null);}}
placeCollectionRail();addEventListener('resize',placeCollectionRail);
mobileBack.onclick=()=>{retainMobileView();try{const ref=new URL(document.referrer);if(ref.origin===location.origin&&ref.pathname!=='/collection'&&history.length>1){history.back();return;}}catch(_){}closeMyCollection();};

const collectionMasthead=document.querySelector('.liten-masthead,.masthead,#masthead');
function alignCollectionHeader(){if(!collectionMasthead)return;const nav=document.querySelector('.elastic-nav'),bottom=Math.max(collectionMasthead.getBoundingClientRect().bottom,nav?nav.getBoundingClientRect().bottom:0)+'px';root.style.setProperty('--collection-masthead-bottom',bottom);document.body.style.setProperty('--collection-stage-top',bottom);}
if(collectionMasthead){
 const layoutObserver=new ResizeObserver(alignCollectionHeader);
 layoutObserver.observe(collectionMasthead);
 let consentBanner=null;
 function observeConsentLayout(){const banner=document.querySelector('.lc-consent');if(banner!==consentBanner){if(consentBanner)layoutObserver.unobserve(consentBanner);consentBanner=banner;if(banner)layoutObserver.observe(banner);}alignCollectionHeader();}
 new MutationObserver(observeConsentLayout).observe(document.body,{childList:true});
 addEventListener('liten:consentchange',()=>requestAnimationFrame(alignCollectionHeader));
 addEventListener('resize',alignCollectionHeader);
 observeConsentLayout();
 new MutationObserver((_,o)=>{const nav=document.querySelector('.elastic-nav');if(nav){layoutObserver.observe(nav);alignCollectionHeader();o.disconnect();}}).observe(document.body,{childList:true,subtree:true});
 alignCollectionHeader();
}
function active(){document.body.classList.toggle('mc-designed',root.classList.contains('is-open'));alignCollectionHeader();}
new MutationObserver(active).observe(root,{attributes:true,attributeFilter:['class']});active();
const filters=makeDialog('mcDesignFilters','mc-filter-dialog','Filter','<h2 id="mcDesignFiltersTitle">Filter</h2><p>Refine what you see in your collection.</p><fieldset><legend>Status</legend><div class="mc-filter-options" data-group="state"></div></fieldset><fieldset><legend>Series</legend><div class="mc-filter-options" data-group="series"></div></fieldset><fieldset><legend>Sort</legend><div class="mc-filter-options" data-group="sort"></div></fieldset><button type="button" class="mc-primary" data-apply>Apply</button>');
const choices={state:[['all','All'],['preview','Previews'],['purchased','Owned']],series:[['all','All'],['Portraits','Portraits'],['Groups','Groups'],['Pets','Pets']],sort:[['newest','Newest First'],['oldest','Oldest First']]};let draft;
function paintFilters(){for(const [group,values]of Object.entries(choices)){const box=filters.querySelector('[data-group="'+group+'"]');box.replaceChildren(...values.map(([value,label])=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',String(draft[group]===value));b.onclick=()=>{draft[group]=value;paintFilters();};return b;}));}}
head.querySelector('.mc-filter-open').onclick=()=>{draft={state:MC_STATE,series:MC_SERIES,sort};paintFilters();filters.openFor();};
filters.querySelector('[data-apply]').onclick=()=>{MC_STATE=draft.state;MC_SERIES=draft.series;sort=draft.sort;const count=(MC_STATE!=='all'?1:0)+(MC_SERIES!=='all'?1:0)+(sort!=='newest'?1:0);paintFilterButton(count);renderMyCollectionGrid();filters.close();};
const oldVisible=window.mcVisible;
window.mcVisible=function(){const list=oldVisible();const indexed=list.map((p,i)=>({p,i,date:Date.parse(p.createdAt||p.created_at||PORTFOLIO_MADE[p.portfolioId]||'')||0}));return indexed.sort((a,b)=>a.date&&b.date&&a.date!==b.date?(sort==='oldest'?a.date-b.date:b.date-a.date):(sort==='oldest'?b.i-a.i:a.i-b.i)).map(x=>x.p);};
if(mobileView)renderMyCollectionGrid();
function piece(key){return PIECES.find(p=>p.key===key);}
/* Desktop: the rail's artwork controls are present as soon as there is finished artwork; clicking another tile moves them. */
function ensureFeatured(){if(!matchMedia('(min-width:1024px)').matches)return;const cards=[...grid.querySelectorAll('.card[data-piece]')];if(!cards.length||cards.some(c=>c.classList.contains('is-featured')))return;const ready=cards.map(c=>piece(c.dataset.piece)).find(p=>p&&!p.locked&&!p.crafting&&!p.failed);if(ready)featurePiece(ready);}
function decorate(){queueMicrotask(ensureFeatured);if(mobileView&&grid.querySelector('.card')){grid.scrollTop=mobileView.scroll||0;mobileView=null;}grid.querySelectorAll('.card[data-piece]').forEach(card=>{const p=piece(card.dataset.piece);if(!p)return;card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-label',(typeof pieceDisplayName==='function'?pieceDisplayName(p):p.name)+(p.locked?' — locked':' — unlocked'));});}
new MutationObserver(decorate).observe(grid,{childList:true});decorate();
const unlock=makeDialog('mcDesignConfirm','mc-compact','Use 1 Unlock',close+'<h2 id="mcDesignConfirmTitle">Use 1 Unlock?</h2><p>This will use one of your available unlocks for this image.</p><p class="mc-design-note" aria-live="polite"></p><button type="button" class="mc-primary" data-redeem>Use 1 Unlock</button><button type="button" class="mc-cancel" data-close>Cancel</button>');
const buy=makeDialog('mcDesignBuy','mc-compact','Buy Unlocks',close+'<h2 id="mcDesignBuyTitle">Buy Unlocks</h2><p class="mc-buy-copy">Unlock beautiful artwork, remove watermarks, and access all features.</p><div role="radiogroup" aria-label="Unlock packages" class="mc-design-offers"></div><p class="mc-design-note" aria-live="polite"></p><button type="button" class="mc-primary" data-checkout>Continue to Checkout</button><button type="button" class="mc-cancel" data-close>Cancel</button>');
const coin='<svg class="mc-coins" viewBox="0 0 32 40" fill="currentColor" aria-hidden="true"><ellipse cx="16" cy="9" rx="12" ry="5"/><path d="M4 14q12 9 24 0v5q-12 9-24 0zm0 10q12 9 24 0v5q-12 9-24 0z"/></svg>';
function paintBuy(){const offers=MC_UNLOCK_REVIEW?.offers||[];const box=buy.querySelector('.mc-design-offers');box.replaceChildren(...offers.map(o=>{const b=document.createElement('button');b.type='button';b.className='mc-offer';b.setAttribute('role','radio');b.setAttribute('aria-checked',String(MC_UNLOCK_CHOICE===String(o.count)));b.innerHTML=coin+'<span><span class="offer-name"></span><strong></strong><small></small></span>'+(o.count===3?'<em>Popular</em>':o.count===10?'<em>Best Value</em>':'');b.querySelector('.offer-name').textContent=o.count+' Unlock'+(o.count===1?'':'s');b.querySelector('strong').textContent=mcUnlockMoney(o.cents);b.querySelector('small').textContent=mcUnlockMoney(Math.round(o.cents/o.count))+' per image';b.onclick=()=>{MC_UNLOCK_CHOICE=String(o.count);paintBuy();};return b;}));buy.querySelector('[data-checkout]').disabled=!offers.some(o=>String(o.count)===MC_UNLOCK_CHOICE);buy.querySelector('.mc-design-note').textContent=offers.length?'':'Unlock packages are unavailable. Please try again.';}
async function openBuy(){if(!MC_UNLOCK_REVIEW)await mcUnlockRefresh();paintBuy();buy.openFor();}
window.mcUnlockShow=()=>openBuy();
buy.querySelector('[data-checkout]').onclick=async()=>{buy.close();await mcUnlockCheckout(MC_UNLOCK_CHOICE);};
const full=makeDialog('mcDesignFull','','Full-size artwork',close+'<img class="mc-full-art" alt=""><div class="mc-full-meta"><h2 id="mcDesignFullTitle"></h2><p class="mc-full-context"></p><div class="mc-full-actions"></div><p class="mc-design-note" aria-live="polite"></p></div>');
// Fit the dialog to the loaded artwork, retaining the approved viewport bounds.
function fitFullArtwork(){
 if(!full.open)return;
 const img=full.querySelector('.mc-full-art');
 if(!img.naturalWidth||!img.naturalHeight)return;
 if(innerWidth<768){full.style.removeProperty('width');return;}
 const ratio=img.naturalWidth/img.naturalHeight;
 const bounds=getComputedStyle(full),maxWidth=Math.min(innerWidth*.92,1000);
 const maxHeight=parseFloat(bounds.maxHeight);
 full.style.width=maxWidth+'px';
 for(let i=0;i<3;i++){
  const meta=full.querySelector('.mc-full-meta').getBoundingClientRect().height;
  const artHeight=Math.max(0,Math.min(innerHeight*.64,maxHeight-meta-2));
  const actions=full.querySelector('.mc-full-actions'),style=getComputedStyle(full.querySelector('.mc-full-meta'));
  const labelWidth=Math.max(...Array.from(actions.querySelectorAll('button>span:last-child'),el=>el.getBoundingClientRect().width));
  const minimumWidth=labelWidth*4+parseFloat(getComputedStyle(actions).columnGap)*3+parseFloat(style.paddingLeft)+parseFloat(style.paddingRight)+2;
  full.style.width=Math.min(maxWidth,Math.max(minimumWidth,artHeight*ratio+2))+'px';
 }
}
full.querySelector('.mc-full-art').addEventListener('load',fitFullArtwork);
addEventListener('resize',fitFullArtwork);
const names={download:'Download',share:'Share',post:'Post to Wall',print:'Print Shop'};
for(const [action,label]of Object.entries(names)){const b=document.createElement('button');b.type='button';b.dataset.action=action;b.innerHTML='<span class="mc-action-circle">'+icons[action]+'</span><span>'+label+'</span>';full.querySelector('.mc-full-actions').append(b);}
async function cleanSource(p){if(!p||p.locked)throw Error('Artwork is locked.');if(p.previewId){let bytes=UNLOCKED_ART[p.previewId];if(!bytes&&p.portfolioId){const r=await fetch('/api/v1/portfolios/'+encodeURIComponent(p.portfolioId)+'/art/'+encodeURIComponent(p.previewId),{credentials:'include'});if(!r.ok)throw Error('The full-size image could not be loaded. Please try again.');const blob=await r.blob();const data=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);});bytes=String(data).split(',')[1];UNLOCKED_ART[p.previewId]=bytes;}if(!bytes){const r=await fetch('/api/v1/portraits/unlock',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',body:JSON.stringify({preview_id:p.previewId})});const d=await r.json();if(!r.ok||!d.image_b64)throw Error('The full-size image could not be loaded. Please try again.');bytes=d.image_b64;UNLOCKED_ART[p.previewId]=bytes;}return 'data:image/png;base64,'+bytes;}if(!p.art)throw Error('The full-size image is unavailable.');return p.art;}
function fullNote(message){full.querySelector('.mc-design-note').textContent=message;}
async function openFull(p){if(!p||p.locked||p.crafting||p.failed)return;const token=++fullToken;fullKey=p.key;fullSource=null;full.style.removeProperty('width');const img=full.querySelector('img');img.removeAttribute('src');img.alt=p.name||'Crafted artwork';full.querySelector('h2').textContent=pieceDisplayName(p);const made=p.createdAt||p.created_at||PORTFOLIO_MADE[p.portfolioId];const date=made&&!isNaN(Date.parse(made))?new Date(made).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):'';full.querySelector('.mc-full-context').textContent=canonicalSeries(p.series)+(date?' • Crafted '+date:'');fullNote('Loading full-size image…');full.querySelectorAll('[data-action]').forEach(b=>b.disabled=true);full.openFor();try{const src=await cleanSource(p);if(token!==fullToken||!full.open)return;fullSource=src;img.src=src;fullNote('');full.querySelectorAll('[data-action]').forEach(b=>b.disabled=false);}catch(e){if(token===fullToken)fullNote(e.message);}}
full.addEventListener('close',()=>{fullToken++;fullSource=null;fullKey=null;full.querySelector('img').removeAttribute('src');});
async function openPiece(key){const p=piece(key);if(!p||p.locked||p.crafting||p.failed)return;return openFull(p);}
window.openPieceDetail=openPiece;window.openFeatured=p=>p&&openPiece(p.key);
grid.addEventListener('click',e=>{const card=e.target.closest('.card[data-piece]');if(card){e.preventDefault();e.stopImmediatePropagation();const selected=piece(card.dataset.piece);if(selected){featurePiece(selected);if(e.detail===2)openPiece(card.dataset.piece);}}},true);
grid.addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.matches('.card[data-piece]')){e.preventDefault();e.stopImmediatePropagation();const selected=piece(e.target.dataset.piece);if(selected)featurePiece(selected);}},true);
unlock.querySelector('[data-redeem]').onclick=async()=>{const p=piece(pendingKey);if(!p||busy.has(p.key)||!p.previewId)return;if(!p.locked){unlock.close();return openFull(p);}busy.add(p.key);const b=unlock.querySelector('[data-redeem]');b.disabled=true;unlock.querySelector('.mc-design-note').textContent='Unlocking…';unlock.close();try{const result=await requestUnlock(p.previewId,p.key);if(result==='unlocked'){unlock.close();await openFull(piece(p.key));}else if(result==='needs_payment'){unlock.close();await openBuy();}else {unlock.openFor();unlock.querySelector('.mc-design-note').textContent=result==='cancelled'?'No unlock was used.':'The unlock could not be completed. Please try again.';}}catch(_){unlock.openFor();unlock.querySelector('.mc-design-note').textContent='The unlock could not be completed. Please try again.';}finally{busy.delete(p.key);b.disabled=false;}};
full.querySelector('.mc-full-actions').addEventListener('click',async e=>{const b=e.target.closest('[data-action]'),p=piece(fullKey);if(!b||!p||p.locked||!fullSource)return;const action=b.dataset.action;b.disabled=true;try{if(action==='download'){const ok=await downloadPiece(p);if(!ok)fullNote('The download could not be prepared. Please try again.');}else if(action==='share'){const blob=await(await fetch(fullSource)).blob();const file=new File([blob],safeFileName(pieceTitle(p)),{type:blob.type});if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:pieceDisplayName(p)});}else fullNote('File sharing is unavailable in this browser. Use Download to share the saved image.');}else if(action==='print'){if(!p.previewId){fullNote('This artwork is not available for the Print Shop yet.');return;}location.assign('/gift-wizard.next.html?ownedArtwork='+encodeURIComponent(p.previewId));}else if(action==='post'){if(typeof window.openPostToCommunity==='function'&&(p.serverId||p.previewId)){const selected={...p,art:fullSource};full.close();window.openPostToCommunity(selected);}else fullNote('Post to Wall is not available for this artwork yet.');}}catch(e){if(e.name!=='AbortError')fullNote('That action could not be completed. Please try again.');}finally{b.disabled=false;}});
})();
