/* Selection guidance uses the same available sizes as the existing review controls. */
function creationSelectionGuidance(n,sizes){
 const valid=sizes.includes(n),upper=sizes.find(size=>size>n),lower=sizes.filter(size=>size<n).pop();
 const add=upper==null?null:upper-n,remove=lower==null?null:n-lower;
 return {valid,label:!valid&&add!=null?'Select '+add+' More':'Continue ('+n+')',message:valid?'':add!=null?'Choose '+add+' more to continue with '+upper+(remove!=null?', or remove '+remove+' to continue with '+lower+'.':'.'):''};
}
/* Mobile composition only: existing controls are moved, never cloned or rebound. */
(function(){
'use strict';
const media=matchMedia('(max-width:1024px)');
const header=document.querySelector('.masthead,#masthead');
if(!header)return;
const nav=header.querySelector('.masthead__nav,.mh-nav');
const actions=header.querySelector('.masthead__right,.mh-right');
const toggle=document.createElement('button');toggle.type='button';toggle.className='ux-menu-toggle';toggle.setAttribute('aria-label','Menu');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','uxMenu');
toggle.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round"/></svg>';
const panel=document.createElement('div');panel.id='uxMenu';panel.className='ux-menu-panel';panel.hidden=true;
header.append(toggle,panel);
const moved=[nav,actions].filter(Boolean).map(el=>{const mark=document.createComment('mobile menu home');el.before(mark);return {el,mark};});
const labels=[];
for(const id of ['mhAskBtn','mhScarab']){const el=document.getElementById(id);if(!el)continue;const label=document.createElement('span');label.className='ux-action-label';label.textContent=id==='mhAskBtn'?'Ask the Concierge':'Feedback';el.append(label);labels.push(label);}
function closeMenu(){panel.hidden=true;toggle.setAttribute('aria-expanded','false');document.body.classList.remove('ux-menu-open');}
toggle.addEventListener('click',()=>{const opening=panel.hidden;panel.hidden=!opening;toggle.setAttribute('aria-expanded',String(opening));document.body.classList.toggle('ux-menu-open',opening);});
panel.addEventListener('click',e=>{if(e.target.closest('#mhSeriesBtn,#mhIdentity'))return;if(e.target.closest('a,button'))closeMenu();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closeMenu();document.body.classList.remove('ux-groups-curator');}});
document.addEventListener('click',e=>{if(!header.contains(e.target))closeMenu();});
function layout(){
 closeMenu();
 if(media.matches)moved.forEach(({el})=>panel.append(el));
 else moved.forEach(({el,mark})=>mark.after(el));
 labels.forEach(el=>el.hidden=!media.matches);
 if(!media.matches)document.body.classList.remove('ux-overlay','ux-groups-curator');
 const categories=document.querySelector('.ux-categories');if(categories)categories.open=!media.matches;
 viewport();
}
function viewport(){const vv=window.visualViewport;const h=vv?vv.height:innerHeight,top=vv?vv.offsetTop:0;document.documentElement.style.setProperty('--ux-vh',h+'px');document.documentElement.style.setProperty('--ux-top',top+'px');document.body.classList.toggle('ux-keyboard',media.matches&&h<innerHeight*0.78);}
window.visualViewport?.addEventListener('resize',viewport);window.visualViewport?.addEventListener('scroll',viewport);window.addEventListener('resize',viewport);media.addEventListener('change',layout);
const groupRoom=document.querySelector('.room--curator');const groupHome=document.createComment('mobile curator home');if(groupRoom)groupRoom.before(groupHome);
let groupStage=null;
function overlay(){
 if(!media.matches){if(groupRoom&&groupRoom.parentElement===document.body)groupHome.after(groupRoom);return;}
 if(groupRoom){const open=(innerWidth<768||(innerWidth<=1024&&innerHeight<500))&&document.body.classList.contains('ux-groups-curator');if(open&&groupRoom.parentElement!==document.body)document.body.append(groupRoom);else if(!open&&groupRoom.parentElement===document.body)groupHome.after(groupRoom);}
 const cx=document.querySelector('.cx-veil');
 const modal=document.querySelector('#signinModal.is-open,.lcf-panel.is-open,.scrim.is-open,.acct.is-open');
 const open=document.body.classList.contains('ux-menu-open')||document.body.classList.contains('rail-open')||document.body.classList.contains('ux-groups-curator')||(cx&&!cx.hidden)||!!modal;
 if(document.body.classList.contains('ux-overlay')!==!!open)document.body.classList.toggle('ux-overlay',!!open);
 const rail=document.getElementById('discoveryRail');
 if(rail&&rail.classList.contains('is-sheet')){
  if(!rail.querySelector('#mcurClose,.ux-rail-close')){const x=document.createElement('button');x.type='button';x.className='ux-rail-close';x.textContent='×';x.setAttribute('aria-label','Close the Curator');x.addEventListener('click',()=>document.body.classList.remove('rail-open'));rail.prepend(x);}
  const utility=rail.querySelector('.mcur__body');
  if(utility){
   let summary=utility.querySelector('.ux-utility-summary');if(!summary){summary=document.createElement('div');summary.className='ux-utility-summary';utility.append(summary);}
   if(typeof SELECTED!=='undefined'&&typeof sizeInfo==='function'){
    const count=SELECTED.length,target=targetBundle(),info=sizeInfo(target);const text=count?count+' selected · '+target+' Crafts · $'+Number(info.price).toFixed(2)+' · '+(INCLUDED_UNLOCKS_BY_SIZE[target]||0)+' included unlocks':'';
    if(summary.textContent!==text)summary.textContent=text;if(summary.hidden!==!count)summary.hidden=!count;
   }
   if(!utility.querySelector('.deep-startover')){const b=document.createElement('button');b.type='button';b.className='deep-startover';b.textContent='Start over';b.addEventListener('click',()=>{if(typeof askStartOver==='function')askStartOver();});utility.append(b);}
  }
 }
 const tray=document.getElementById('lgTray'),cur=document.getElementById('cur');
 if(tray&&cur&&!tray.querySelector('.ux-curator-toggle')){
  const b=document.createElement('button');b.type='button';b.className='ux-curator-toggle';b.textContent='Curator';b.setAttribute('aria-controls','cur');b.addEventListener('click',()=>document.body.classList.add('ux-groups-curator'));tray.prepend(b);
  const x=document.createElement('button');x.type='button';x.className='ux-curator-close';x.textContent='×';x.setAttribute('aria-label','Close the Curator');x.addEventListener('click',()=>document.body.classList.remove('ux-groups-curator'));cur.prepend(x);
  const scrim=document.createElement('div');scrim.className='ux-groups-scrim';scrim.addEventListener('click',()=>document.body.classList.remove('ux-groups-curator'));document.body.append(scrim);
  const dock=document.createElement('div');dock.className='ux-groups-dock';
  const back=document.createElement('button');back.type='button';back.className='ux-back';back.textContent='← Back';back.addEventListener('click',()=>document.getElementById('groupsCartBack')?.click());
  const curator=document.createElement('button');curator.type='button';curator.textContent='Curator';curator.className='revision-curator-icon';curator.setAttribute('aria-label','Curator');curator.addEventListener('click',()=>document.body.classList.add('ux-groups-curator'));
  const forward=document.createElement('button');forward.type='button';forward.className='ux-forward';forward.addEventListener('click',()=>document.getElementById(document.body.classList.contains('groups-shapes')?'groupsShapeCraft':'groupsReviewCraft')?.click());
  dock.append(back,curator,forward);document.body.append(dock);
  const map=document.getElementById('groupsRoomMap');if(map&&!map.classList.contains('creation-silo-rail')){const details=document.createElement('details');details.className='ux-categories';const summary=document.createElement('summary');summary.textContent='Categories';map.before(details);details.append(summary,map);details.addEventListener('click',e=>{if(e.target.closest('button'))document.body.classList.remove('ux-groups-curator');});}

 }
 const forward=document.querySelector('.ux-groups-dock .ux-forward');
 if(forward){const format=document.body.classList.contains('groups-shapes'),real=document.getElementById(format?'groupsShapeCraft':'groupsReviewCraft');if(real){const label=format?real.textContent:creationSelectionGuidance(window.PhoneGroupsState?.().n||0,window.PhoneGroupsState?.().sizes||[]).label;if(forward.textContent!==label)forward.textContent=label;if(forward.disabled!==real.disabled)forward.disabled=real.disabled;}
  const stage=format?'format':document.body.classList.contains('groups-cart')?'review':'discovery';if(stage!==groupStage){groupStage=stage;if((innerWidth<768||(innerWidth<=1024&&innerHeight<500))){document.body.classList.remove('ux-groups-curator');window.scrollTo(0,0);}}
 }
}
new MutationObserver(overlay).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class','hidden','disabled']});
layout();overlay();
})();

/* Mobile creation corrections: retain the existing session and action owners. */
(function(){
'use strict';
const media=matchMedia('(max-width:1024px)');
if(!document.getElementById('discoveryRail')&&!document.getElementById('cur'))return;
const groups=!!document.getElementById('workshop');
let clearing=false,scheduled=false,uploadWasOpen=false;
const moves=[];
function moveControl(el,host){if(el.parentElement===host)return;const mark=document.createComment('creation control home');el.before(mark);moves.push({el,mark});host.append(el);}
function restoreControls(){moves.splice(0).forEach(({el,mark})=>{if(el.isConnected&&mark.isConnected)mark.replaceWith(el);});document.querySelectorAll('.creation-curator-tools,.creation-photo-guidance:not(#creationNextEffect)').forEach(el=>el.remove());}
function text(el,value){if(el&&el.textContent!==value)el.textContent=value;}
function sync(){
 if(!media.matches)return;
 document.body.classList.add('creation-mobile-corrected');
 if(groups){const upload=!!document.querySelector('.rooms.phone-step--upload');if(upload&&!uploadWasOpen)document.body.classList.add('ux-groups-curator');if(!upload&&uploadWasOpen)document.body.classList.remove('ux-groups-curator');uploadWasOpen=upload;}
 text(document.querySelector('#curSlot .cur-slot-t'),'Upload Photo');
 const rail=document.getElementById('discoveryRail');
 if(rail){
  const pick=rail.querySelector('#optPickForMe'),body=rail.querySelector('.mcur__body')||rail;
  if(pick){let tools=body.querySelector('.creation-curator-tools');if(!tools){tools=document.createElement('details');tools.className='creation-curator-tools';const title=document.createElement('summary');title.textContent='Curator';tools.append(title);body.append(tools);}moveControl(pick,tools);const sizes=rail.querySelector('#pfmSizes');if(sizes)moveControl(sizes,tools);}
  rail.querySelectorAll('.photo-stamp .fill span').forEach(el=>text(el,'Upload Photo'));
  const photo=rail.querySelector('.photo-row');if(photo&&!rail.querySelector('.creation-photo-guidance')){const guidance=document.createElement('p');guidance.className='creation-photo-guidance';guidance.textContent='Upload a clear, forward-facing photo to begin.';photo.after(guidance);}
 }
 const review=document.body.classList.contains('is-review');
 if(review){const grid=document.getElementById('reviewGrid');if(grid&&typeof SELECTED!=='undefined'&&!SELECTED.length&&!grid.querySelector('.creation-empty')){const empty=document.createElement('p');empty.className='creation-empty';empty.textContent='Select effects to begin';grid.append(empty);}}
 if(groups){const state=window.PhoneGroupsState?.();if(state?.stage==='review'){text(document.getElementById('groupsReviewClear'),'Clear All');const forward=document.querySelector('.phone-dock .phone-forward');text(forward,creationSelectionGuidance(state.n,state.sizes).label);const actual=document.getElementById('groupsReviewCraft');if(forward&&actual&&forward.disabled!==actual.disabled)forward.disabled=actual.disabled;document.querySelectorAll('#effectFloor .silo-card__add').forEach(el=>{el.removeAttribute('aria-hidden');el.setAttribute('role','button');el.setAttribute('aria-label','Remove');el.tabIndex=0;});}const pick=document.getElementById('curPick4Btn');if(pick){let tools=document.querySelector('#cur .creation-curator-tools');if(!tools){tools=document.createElement('details');tools.className='creation-curator-tools';const title=document.createElement('summary');title.textContent='Curator';tools.append(title);pick.parentElement.before(tools);}moveControl(pick,tools);}}
 if(review&&!groups&&typeof SELECTED!=='undefined'){
  const view=document.getElementById('reviewView');
  if(view&&!document.getElementById('groupsReviewActions'))view.insertAdjacentHTML('afterbegin','<div id="groupsReviewActions"><button type="button" id="groupsReviewClear">Clear Selection</button></div>');
  if(view&&!document.getElementById('consistencyReviewHeading')){const heading=document.createElement('div');heading.id='consistencyReviewHeading';heading.className='consistency-heading crumb';const label=document.createElement('span');label.className='crumb-here';heading.append(label);view.prepend(heading);}

  const heading=document.getElementById('consistencyReviewHeading');if(heading)heading.hidden=false;text(heading?.querySelector('.crumb-here'),'Selected Effects ('+SELECTED.length+')');
  text(document.getElementById('groupsReviewClear'),'Clear All');
  const forward=document.querySelector('.phone-dock .phone-forward');text(forward,creationSelectionGuidance(SELECTED.length,VALID_SIZES).label);text(document.querySelector('.your-collection.is-docked .rail-go'),creationSelectionGuidance(SELECTED.length,VALID_SIZES).label);
  const actual=document.getElementById('groupsReviewCraft')||document.querySelector('#discoveryRail .btn-create');
  if(forward&&actual)forward.disabled=actual.disabled||actual.getAttribute('aria-disabled')==='true'||(actual.classList.contains('btn-create')&&!actual.classList.contains('on'))||SELECTED.length===0;
 }
 document.querySelectorAll('.liten-masthead a[href="/portraits"],.liten-masthead a[href="/pets"],.liten-masthead a[href="/groups"]').forEach(a=>{if(a.querySelector('img'))return;const img=document.createElement('img');img.alt='';img.src='/homepage/assets/heroes/mobile/m_hero_'+a.getAttribute('href').slice(1)+'.jpg';a.prepend(img);a.classList.add('creation-series-card');});
}
document.addEventListener('click',function(e){if(media.matches&&groups&&e.target.closest('.ux-curator-close,.ux-groups-scrim')&&document.querySelector('.rooms.phone-step--upload'))window.__phoneStep?.('work');},true);
document.addEventListener('click',async function(e){
 if(!media.matches||groups||!e.target.closest('#groupsReviewClear')||typeof clearServerSelection!=='function')return;
 e.preventDefault();e.stopImmediatePropagation();if(clearing)return;
 clearing=true;const button=e.target.closest('button');button.disabled=true;
 try{document.querySelector('#reviewView .creation-clear-error')?.remove();await clearServerSelection();SELECTED.length=0;releaseTier();syncDiscoveryChecks();afterSelectionChange();}
 catch(error){const host=document.getElementById('reviewView')||document.getElementById('groupsReviewActions');let note=host?.querySelector('[role="alert"]');if(host&&!note){note=document.createElement('p');note.setAttribute('role','alert');note.className='creation-clear-error';note.textContent='That did not go through. Nothing was cleared — please try again.';host.append(note);}}
 finally{clearing=false;if(button.isConnected)button.disabled=false;schedule();}
},true);
function schedule(){if(scheduled)return;scheduled=true;requestAnimationFrame(()=>{scheduled=false;sync();});}
new MutationObserver(schedule).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
media.addEventListener('change',()=>{document.body.classList.toggle('creation-mobile-corrected',media.matches);if(!media.matches)restoreControls();schedule();});schedule();
})();

/* Silo rail presentation: original controls, registry order, and jump owners. */
(function(){
'use strict';
if(!document.getElementById('discoveryRail')&&!document.getElementById('cur'))return;
const media=matchMedia('(max-width:1024px)'),map=document.getElementById('groupsRoomMap');
const home=map?document.createComment('silo controls home'):null;
if(map)map.before(home);
function railLayout(){
 if(!map)return;
 if(media.matches){document.getElementById('workshop').append(map);map.classList.add('creation-silo-rail');}
 else {home.after(map);map.classList.remove('creation-silo-rail');}
 map.querySelectorAll('button').forEach(b=>{b.setAttribute('aria-label',b.textContent.trim());b.title=b.textContent.trim();});
}
media.addEventListener('change',railLayout);railLayout();
const key='liten_curator_used_v1';let used=false;
try{used=localStorage.getItem(key)==='1';}catch(_){}
function paint(){document.body.classList.toggle('creation-curator-untried',!used);document.body.classList.toggle('creation-curator-used',used);}
let idleTimer;
function idle(){clearTimeout(idleTimer);document.body.classList.remove('creation-curator-idle');if(used&&!document.hidden)idleTimer=setTimeout(()=>document.body.classList.add('creation-curator-idle'),8000);}
function complete(){used=true;try{localStorage.setItem(key,'1');}catch(_){}paint();idle();}
['pointerdown','keydown','scroll'].forEach(type=>document.addEventListener(type,()=>{if(used)idle();},{capture:true,passive:true}));
document.addEventListener('visibilitychange',idle);
document.addEventListener('liten:curator-success',complete);
window.addEventListener('storage',e=>{if(e.key===key&&e.newValue==='1'){used=true;paint();idle();}});
if(typeof window.pickFor==='function'){
 const original=window.pickFor;
 window.pickFor=function(){const result=original.apply(this,arguments);if(typeof COACH!=='undefined'&&COACH.pickDone&&typeof SELECTED!=='undefined'&&SELECTED.length)complete();return result;};
}
paint();idle();
})();

/* Approved November mobile/desktop revisions; preserve original control handlers. */
(function(){
'use strict';
if(!document.getElementById('discoveryRail')&&!document.getElementById('cur'))return;
const mobile=matchMedia('(max-width:1024px)'),groups=!!document.getElementById('workshop');
const series=groups?'Groups':/pets/i.test(location.pathname)?'Pets':'Portraits';
const shapes={portrait:'Portrait',square:'Square',landscape:'Landscape',mobile:'Mobile','2:3':'Portrait','1:1':'Square','4:3':'Landscape','3:2':'Landscape','16:9':'Landscape','9:16':'Mobile'};
let pending=false;
function sync(){
 const row=document.getElementById('aspectRow');
 row?.querySelectorAll('.aspect-opt').forEach(button=>{
  const shape=shapes[button.dataset.aspect],host=button.querySelector('.aspect-shape');if(!shape||!host||host.querySelector('img'))return;
  const img=document.createElement('img');img.alt='';img.src='/assets/shape-chooser/'+encodeURIComponent(series+' - '+(series==='Pets'&&shape==='Mobile'?'Mobilet':shape)+'.png');host.replaceChildren(img);host.classList.add('revision-shape-icon');
 });
 const gallery=document.querySelector('#aspectFloor .aspect-gallery,#groupsShapes .aspect-gallery');
 if(gallery&&!gallery.querySelector('.revision-shape-header')){
  const title=gallery.querySelector('.aspect-gallery__title');
  if(title){const head=document.createElement('div');head.className='revision-shape-header';gallery.prepend(head);head.append(title);title.textContent='Choose a Shape';
   let back=document.getElementById('btnBackAspect');
   if(!back){back=document.createElement('button');back.type='button';back.onclick=()=>document.getElementById('groupsCartBack')?.click();}
   back.classList.add('revision-back');back.textContent='← Back';head.prepend(back);
  }
 }
 if(!mobile.matches)return;
 document.querySelectorAll('.creation-curator-tools').forEach(tools=>{if(!tools.open)tools.open=true;});
 document.querySelectorAll('.deep-startover').forEach(b=>{if(b.textContent!=='Start Over')b.textContent='Start Over';});
 const review=groups?document.body.classList.contains('groups-cart'):document.body.classList.contains('is-review');
 const format=groups?document.body.classList.contains('groups-shapes'):document.body.classList.contains('is-format');
 const dock=groups&&innerWidth>=768?document.querySelector('.ux-groups-dock'):document.querySelector('.phone-dock');
 if(dock){
  let count=dock.querySelector('.revision-selection-count');
  if(!count){count=document.createElement('span');count.className='revision-selection-count';count.setAttribute('aria-live','polite');dock.insertBefore(count,dock.querySelector('.phone-forward,.ux-forward'));}
  const n=groups?window.PhoneGroupsState?.().n:typeof SELECTED!=='undefined'?SELECTED.length:0;
  count.hidden=!(review||format);
 }
 const selection=groups?window.PhoneGroupsState?.():typeof SELECTED!=='undefined'?{n:SELECTED.length,sizes:VALID_SIZES}:null;
 const guidance=selection?creationSelectionGuidance(selection.n,selection.sizes):null;
 const selections=document.getElementById(groups?'effectFloor':'reviewGrid');
 let note=document.getElementById('creationSelectionHelp');
 if(review&&selections&&guidance){
  if(!note){note=document.createElement('div');note.id='creationSelectionHelp';note.className='creation-selection-guidance';const heading=document.createElement('strong');heading.textContent='Choose 1, 4, 8, or 16 Effects';const message=document.createElement('p');message.setAttribute('aria-live','polite');note.append(heading,message);selections.before(note);}
  const message=note.querySelector('p');if(message.textContent!==guidance.message)message.textContent=guidance.message;message.hidden=!guidance.message;
 }
 if(note)note.hidden=!review;
 if(dock){
  const invalid=review&&guidance&&!guidance.valid;
  dock.classList.toggle('creation-selection-invalid',!!invalid);
  const count=dock.querySelector('.revision-selection-count');
  const label=invalid?guidance.message:'Selected Effects ('+(selection?.n||0)+')';
  if(count&&count.textContent!==label)count.textContent=label;
 }
 const reviewHost=groups?document.getElementById('workshop'):document.getElementById('reviewView');
 if(reviewHost&&!reviewHost.querySelector('.revision-review-back')){
  const back=document.createElement('button');back.type='button';back.className='revision-back revision-review-back';back.textContent='← Back';back.onclick=()=>document.querySelector(groups?'#groupsCartBack':'.your-collection.is-docked .rail-back')?.click();reviewHost.prepend(back);
 }
}
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;sync();});}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});mobile.addEventListener('change',schedule);schedule();
})();

/* Approved post-upload guidance; the existing gallery and Curator retain their actions. */
(function(){
'use strict';
if(!document.getElementById('discoveryRail')&&!document.getElementById('cur'))return;
let pending=false;
function syncPhotoGuidance(){
 const group=document.getElementById('cur');
 const photo=group?group.querySelector('.cur-thumb'):Array.from(document.querySelectorAll('#discoveryRail .photo-row,#discoveryRail .dcur__source')).find(el=>el.getClientRects().length);
 if(!photo)return;
 const pick=document.getElementById('optPickForMe');if(pick)for(const node of pick.childNodes){if(node.nodeType===3&&/Pick 4 Me/.test(node.textContent))node.textContent=node.textContent.replace('Pick 4 Me','Pick for Me');}
 const ready=group?!!group.dataset.state&&group.dataset.state!=='empty'&&!!group.querySelector('#curThumb')?.getAttribute('src'):!!photo.querySelector('.photo-stamp img');
 let note=document.getElementById('creationNextEffect');
 if(!note){note=document.createElement('div');note.id='creationNextEffect';note.className='creation-photo-guidance';note.setAttribute('aria-live','polite');
 const go=document.createElement('button');go.type='button';go.className='btn-review';go.textContent='Now Choose an Effect';
 go.onclick=()=>{document.body.classList.remove('rail-open','ux-groups-curator');document.getElementById('lgGoOn')?.click();const target=document.querySelector('#effectFloor,#stageScroll');target?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});};
 const copy=document.createElement('p');copy.textContent='Explore the effects below, or tap “Pick for Me” for a surprise.';note.append(go,copy);photo.after(note);}
 if(note.previousElementSibling!==photo)photo.after(note);
 if(note.hidden===ready)note.hidden=!ready;
 document.querySelectorAll('.creation-photo-guidance').forEach(el=>{if(el!==note&&el.hidden!==ready)el.hidden=ready;});
 document.querySelectorAll('[data-tip="photo"]').forEach(el=>{if(ready){if(!el.hasAttribute('data-upload-tip')){el.setAttribute('data-upload-tip','photo');el.removeAttribute('data-tip');}}});
 if(!ready)document.querySelectorAll('[data-upload-tip]').forEach(el=>{el.setAttribute('data-tip',el.getAttribute('data-upload-tip'));el.removeAttribute('data-upload-tip');});
}
function schedule(){if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;syncPhotoGuidance();});}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['src','data-state','class']});schedule();
})();

/* Pick for Me feedback observes the existing selection operation only. */
(function(){
'use strict';
const mobile=matchMedia('(max-width:1024px)');
const count=()=>window.PhoneGroupsState?window.PhoneGroupsState().n:typeof SELECTED!=='undefined'?SELECTED.length:0;
const scroll=el=>el?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'center'});
document.addEventListener('click',event=>{
 if(!mobile.matches)return;
 const trigger=event.target.closest('#optPickForMe,#curPick4Btn,#pfmSizes [data-pfm],#curPackages .buy-block');
 if(!trigger||trigger.disabled)return;
 const before=count();
 let feedback=document.getElementById('creationPickFeedback');
 if(!feedback){feedback=document.createElement('p');feedback.id='creationPickFeedback';feedback.className='creation-photo-guidance';feedback.setAttribute('role','status');}
 trigger.after(feedback);feedback.textContent='Pick for Me…';trigger.setAttribute('aria-busy','true');
 requestAnimationFrame(()=>requestAnimationFrame(()=>{
 trigger.removeAttribute('aria-busy');
 const after=count();
 if(after<=before){feedback.textContent='Pick for Me';const choices=document.querySelector('#pfmSizes:not([hidden]),#curPackages');if(choices&&choices.getClientRects().length)scroll(choices);return;}
 document.body.classList.remove('rail-open','ux-groups-curator');
 const cards=Array.from(document.querySelectorAll('#stageScroll .card,#effectFloor .silo-card')).filter(el=>el.classList.contains('is-selected')||el.querySelector('.card__badge.checked'));
 document.querySelectorAll('.creation-picked-feedback,.creation-next-feedback').forEach(el=>el.classList.remove('creation-picked-feedback','creation-next-feedback'));
 cards.forEach(el=>el.classList.add('creation-picked-feedback'));
 feedback.textContent='Selected Effects ('+after+')';
 const next=document.querySelector('.phone-dock .phone-forward,.ux-groups-dock .ux-forward,#btnGoReview');
 next?.classList.add('creation-next-feedback');
 if(!cards.length&&window.PhoneGroupsState){next?.click();requestAnimationFrame(()=>{const selected=document.querySelector('#effectFloor .silo-card');selected?.classList.add('creation-picked-feedback');scroll(selected||next);});}else scroll(cards[0]||next);
 document.dispatchEvent(new Event('liten:curator-success'));
 }));
},true);
})();
