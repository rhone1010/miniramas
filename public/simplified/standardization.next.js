/* Bind approved shared treatments to existing controls without replacing handlers. */
(() => {
 'use strict';
 const gift=/^\/gift/.test(location.pathname);
 document.body.dataset.environment=gift?'gift-shop':/information|help/.test(location.pathname)?'editorial':'studio';
 document.body.dataset.surface='light';
 if(/\/(gallery|community)\.next\.html$/.test(location.pathname))document.body.classList.add('november-auxiliary');
 const style=document.createElement('link');style.rel='stylesheet';style.href='/simplified/standardization.next.css';document.head.append(style);
 const feedback=document.getElementById('lcfPanel');
 if(feedback){let prior=null,opened=false;import('/simplified/modal-focus.next.js').then(({containDialog})=>containDialog(feedback,()=>document.getElementById('lcfX')?.click()));new MutationObserver(()=>{const now=feedback.classList.contains('open');if(now===opened)return;opened=now;if(now){prior=document.activeElement;feedback.classList.add('is-open');}else{feedback.classList.remove('is-open');if(prior?.isConnected)prior.focus();}}).observe(feedback,{attributes:true,attributeFilter:['class']});}
 const primary='.mc-primary,.mc-artwork-view,#signinSend,#signinGoogle,#signinDone,.sc-camera-button,.sc-photo-primary,.gift-primary,[data-action="start-gift"],.native-continue,.phone-forward,#btnCraft,#groupsShapeCraft,.ux-groups-dock .ux-forward,body[data-environment="gift-shop"] #primary,body[data-environment="gift-shop"] button.primary';
 const secondary='.mc-artwork-secondary button,.sc-support a,.mc-filter-open,.ac-out,body[data-environment="gift-shop"] button.secondary';
 function bind(){
  document.querySelectorAll(primary+','+secondary).forEach(el=>{el.classList.add('ui-button');el.dataset.variant=el.matches(primary)?'primary':'secondary';});
  document.querySelectorAll('input:not([type=file]):not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=range]):not([type=color]),select').forEach(el=>el.classList.add('ui-input'));
  document.querySelectorAll('textarea').forEach(el=>el.classList.add('ui-textarea'));
  document.querySelectorAll('.native-gender-bar .agetog').forEach(el=>el.classList.add('ui-segmented'));
  document.querySelectorAll('#discoveryRail [data-curator-room]').forEach(el=>el.classList.add('ui-category'));
  const scan=document.querySelector('.native-photo-prompt .native-analysis-art'),drop=document.querySelector('.sc-drop');
  if(scan&&drop&&!drop.querySelector('.native-analysis-art'))drop.append(scan.cloneNode(true));
  document.querySelectorAll('#signinSend,#signinDone').forEach(el=>{el.setAttribute('role','button');el.tabIndex=0;});
  document.querySelectorAll('#signinErr,.signin-err').forEach(el=>{el.setAttribute('role','alert');el.setAttribute('aria-live','polite');});
  const email=document.getElementById('signinEmail'),emailError=document.getElementById('signinErr');
  if(email&&emailError){email.setAttribute('aria-describedby','signinErr');email.setAttribute('aria-invalid',String(emailError.textContent==='That does not look like an email address.'));if(!email.dataset.validationBound){email.dataset.validationBound='true';email.addEventListener('input',()=>{if(emailError.textContent==='That does not look like an email address.'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())){emailError.textContent='';email.setAttribute('aria-invalid','false');}});email.addEventListener('blur',()=>{if(email.value.trim()&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim())){emailError.textContent='That does not look like an email address.';email.setAttribute('aria-invalid','true');}});}}
  const oldReview=document.querySelector('#lcfWhere [data-where="review"]');if(oldReview&&oldReview.textContent!=='Shape')oldReview.textContent='Shape';
 }
 let queued=false;
 new MutationObserver(()=>{if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;bind();});}).observe(document.body,{subtree:true,childList:true});
 bind();
 document.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('#signinDone')){event.preventDefault();event.target.click();}});
})();
