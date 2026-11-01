// Presentation adapter for Rich's approved litenco-mobile-styling.html.
// Existing controls retain their handlers; no session or commerce requests here.
export function styleGiftMobile({view,analyzing,photoUrl}){
 const screen=document.getElementById('screen'),right=document.getElementById('right');
 if(view==='photo'&&!screen.querySelector('.frame')){
  const frame=document.createElement('div');frame.className='frame';
  frame.innerHTML='<div class="ornament">✦</div><h1 class="heading"></h1>';
  frame.querySelector('h1').textContent=analyzing?'Preparing Your Photo':photoUrl?'Your Photo':'A Photo Worth Giving';
  if(!photoUrl||analyzing){const sub=document.createElement('p');sub.className='sub';sub.textContent=analyzing?'Checking image quality and suitability.':'It starts with someone special.';frame.append(sub)}
  const image=screen.querySelector(':scope>img');
  if(photoUrl){const actual=image||document.createElement('img');actual.src=photoUrl;actual.alt='Your uploaded photograph';actual.classList.add('big');frame.append(actual)}
  const upload=document.getElementById('drop');if(upload&&!analyzing)frame.append(upload);
  const change=document.getElementById('change-photo');
  if(change&&!analyzing){const center=document.createElement('div');center.className='center';change.classList.add('second');center.append(change);frame.append(center)}
  if(analyzing){const progress=document.createElement('div');progress.className='progress';progress.setAttribute('role','status');progress.setAttribute('aria-label','Preparing Your Photo');frame.append(progress)}
  screen.querySelectorAll(':scope>h2,.analysis-feedback').forEach(x=>x.remove());screen.append(frame);
  const primary=document.getElementById('primary'),choose=document.getElementById('choose-photo');
  if(primary&&!photoUrl&&!analyzing&&choose){primary.hidden=false;primary.disabled=choose.disabled;primary.textContent='Choose a Photo';primary.onclick=()=>choose.click()}
 }
 if(view==='generation'){
  const versions=right.querySelector('.saved-compositions'),explore=document.getElementById('explore-versions');
  if(versions)screen.append(versions);
  if(explore)screen.append(explore);
 }
 const studio=screen.querySelector('.product-studio[data-step="product"]');
 if(studio&&!studio.querySelector('.tabs2')){
  const panel=studio.querySelector('.studio-panel'),tabs=document.createElement('div');
  tabs.className='tabs2';tabs.setAttribute('role','tablist');
  tabs.innerHTML='<span>Mugs</span><span>Wall Art</span><span>Cards</span>';
  const category=id=>id==='mug'?0:id==='card'?2:1;
  const selected=panel.querySelector('[data-feature][aria-pressed="true"]');
  const active=category(selected?.dataset.feature);
  [...tabs.children].forEach((tab,index)=>{
   tab.setAttribute('role','tab');tab.setAttribute('aria-selected',String(active===index));tab.tabIndex=0;
   const select=()=>{const first=[...panel.querySelectorAll('[data-feature]')].find(b=>category(b.dataset.feature)===index);if(first)first.click()};
   tab.onclick=select;tab.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select()}};
  });
  panel.querySelectorAll('.studio-product-choice').forEach(card=>{card.hidden=category(card.querySelector('[data-feature]').dataset.feature)!==active});
  panel.querySelector('h2')?.remove();panel.prepend(tabs);
  studio.dataset.category=String(active);
 }
}
