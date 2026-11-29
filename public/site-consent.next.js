(function(){
'use strict';
if(window.LitenConsent)return;
var key='liten_consent_v1',version=1,choice=null,returnFocus=null;
function read(){try{var v=JSON.parse(localStorage.getItem(key));return v&&v.version===version&&typeof v.analytics==='boolean'&&typeof v.marketing==='boolean'?v:null}catch(_){return null}}
choice=read();
function allowed(category){return !!(choice&&choice[category]===true&&navigator.globalPrivacyControl!==true)}
function clearOptional(){['liten_utm'].forEach(function(n){document.cookie=n+'=;Max-Age=0;Path=/;SameSite=Lax'});try{['liten_sess','liten_sess_ts','liten_seq','liten_gift'].forEach(function(n){sessionStorage.removeItem(n)})}catch(_){}}
function set(analytics,marketing){choice={version:version,analytics:!!analytics,marketing:!!marketing,updatedAt:new Date().toISOString()};if(navigator.globalPrivacyControl===true){choice.analytics=false;choice.marketing=false}try{localStorage.setItem(key,JSON.stringify(choice))}catch(_){}if(!allowed('analytics'))clearOptional();window.dispatchEvent(new CustomEvent('liten:consentchange'));if(banner.open)banner.close();banner.hidden=true;close();}
window.LitenConsent={allows:allowed,open:function(){open()},get:function(){return choice?Object.assign({},choice):null}};
if(!allowed('analytics'))clearOptional();
var css=document.createElement('link');css.rel='stylesheet';css.href='/site-consent.next.css';document.head.append(css);
var banner=document.createElement('dialog');banner.className='lc-consent lc-preferences';banner.setAttribute('aria-label','Cookie preferences');banner.innerHTML='<div><strong>Cookie Preferences</strong><p>Essential technologies support sign-in, your artwork and your cart. Optional analytics measure site use. Choose whether to allow optional technologies.</p></div><div class="lc-actions"><button type="button" data-consent="all">Accept All</button><button type="button" data-consent="none">Reject Optional</button><button type="button" data-consent="manage">Manage Preferences</button></div>';
banner.hidden=!!choice;document.body.append(banner);
var dialog=document.createElement('dialog');dialog.className='lc-preferences';dialog.setAttribute('aria-labelledby','lc-preferences-title');dialog.innerHTML='<h2 id="lc-preferences-title">Cookie Preferences</h2><p>Essential technologies support authentication, artwork restoration and purchasing. They remain enabled.</p><label><input type="checkbox" checked disabled> Essential — always enabled</label><label><input type="checkbox" name="analytics"> Optional analytics</label><p>Measures visits and site use.</p><label><input type="checkbox" name="marketing"> Optional marketing</label><p>No optional marketing scripts are currently enabled.</p><p class="lc-gpc" hidden>Your browser privacy signal keeps optional technologies disabled.</p><div class="lc-actions"><button type="button" data-consent="apply">Apply Preferences</button><button type="button" data-consent="none">Reject Optional</button><button type="button" data-consent="close">Close</button></div>';
document.body.append(dialog);
function open(){if(banner.open)banner.close();returnFocus=document.activeElement;['analytics','marketing'].forEach(function(n){var input=dialog.querySelector('[name="'+n+'"]');input.checked=allowed(n);input.disabled=navigator.globalPrivacyControl===true});dialog.querySelector('.lc-gpc').hidden=navigator.globalPrivacyControl!==true;dialog.showModal();dialog.querySelector('button').focus()}
function close(){if(dialog.open)dialog.close();if(returnFocus&&returnFocus.isConnected)returnFocus.focus();returnFocus=null}
var initialDismissed=false;
function showInitial(){if(choice||initialDismissed||dialog.open)return;var competing=Array.from(document.querySelectorAll('dialog[open],[role=dialog][aria-modal=true],[data-role=modal].is-open')).some(function(el){return el!==banner&&el!==dialog&&el.getClientRects().length});if(competing){if(banner.open)banner.close();return}if(banner.open)return;banner.hidden=false;banner.showModal()}
new MutationObserver(showInitial).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','hidden','aria-modal','class']});
window.addEventListener('load',showInitial,{once:true});
document.addEventListener('load',function(e){if(e.target.tagName==='LINK'&&e.target.rel==='stylesheet')showInitial()},true);
document.addEventListener('transitionend',function(e){if(e.target.matches('.lcf-panel,#signinModal,.mc-design-dialog'))showInitial()});
banner.addEventListener('cancel',function(){initialDismissed=true});
showInitial();
dialog.addEventListener('cancel',function(e){e.preventDefault();close()});
document.addEventListener('click',function(e){var action=e.target.closest('[data-consent]');if(!action)return;e.preventDefault();switch(action.dataset.consent){case 'all':set(true,true);break;case 'none':set(false,false);break;case 'manage':open();break;case 'close':close();break;case 'apply':set(dialog.querySelector('[name="analytics"]').checked,dialog.querySelector('[name="marketing"]').checked);break;}});
window.addEventListener('storage',function(e){if(e.key!==key)return;choice=read();if(choice&&banner.open)banner.close();banner.hidden=!!choice;if(!allowed('analytics'))clearOptional();window.dispatchEvent(new CustomEvent('liten:consentchange'))});
// The footer remains in document flow; no fixed overlay or viewport-height changes.
var footer=document.createElement('footer');footer.className='lc-footer';var from=new URLSearchParams(location.search).get('from');var series=/^\/groups/.test(location.pathname)?'groups':/^\/pets/.test(location.pathname)?'pets':['groups','pets','portraits'].includes(from)?from:'portraits';
footer.innerHTML='<small>© '+new Date().getFullYear()+' LITEN &amp; Co</small><nav aria-label="Footer"><a href="/information.next.html?page=privacy&from='+series+'">Privacy</a><a href="/information.next.html?page=terms&from='+series+'">Terms</a><a href="/information.next.html?page=shipping&from='+series+'">Shipping</a><a href="/information.next.html?page=returns&from='+series+'">Returns</a><a href="/information.next.html?page=artwork&from='+series+'">AI Artwork</a><a href="/information.next.html?page=accessibility&from='+series+'">Accessibility</a><a href="/information.next.html?page=contact&from='+series+'">Contact</a><button type="button" data-consent="manage">Cookie Preferences</button><a href="/help.next.html?from='+series+'">Support</a></nav>';
var old=document.querySelector('.gift-footer');if(old)old.replaceWith(footer);else document.body.append(footer);
var workshop=document.getElementById('workshop');
function placeFooter(){if(!workshop)return;var floors=['effectFloor','siloFloor','poseFloor'].map(function(id){return document.getElementById(id)});var target=floors.find(function(f){return f&&getComputedStyle(f.parentElement).visibility==='visible'&&getComputedStyle(f.parentElement).display!=='none'});if(target&&footer.parentElement!==target)target.append(footer)}
if(workshop){placeFooter();new MutationObserver(placeFooter).observe(workshop,{childList:true,subtree:true,attributes:true,attributeFilter:['class']})}
})();
