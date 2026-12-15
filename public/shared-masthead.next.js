/* Shared interaction feedback (pressed, loading, focus, Craft acknowledgement). */(function(){if(window.__litenInteractionLoader)return;window.__litenInteractionLoader=1;var s=document.createElement('script');s.src='/simplified/interaction.next.js';s.defer=true;(document.head||document.documentElement).appendChild(s)})();
/* One navigation hierarchy for Homepage, Gifts and Gift Wizard. Destinations and
   menu treatment come from the existing Print Shop masthead; no commerce actions. */
(function(){
'use strict';
import('/free-beta.next.js');
var header=document.querySelector('.liten-masthead');if(!header)return;
var responsiveStyle=document.createElement('link');responsiveStyle.rel='stylesheet';responsiveStyle.href='/simplified/responsive.next.css';document.head.append(responsiveStyle);
var standardization=document.createElement('script');standardization.src='/simplified/standardization.next.js';document.head.append(standardization);
var data=[{label:'Craft',href:'/series.next.html'},{label:'Gifts',items:[['Gift Collection','/gifts.next.html'],['Print Shop','/discovery?print_pick=1']]},{label:'My Collection',href:'/collection?from=portraits'},{label:'More',items:[['Gallery','/gallery'],['Community','/community'],['Help','/help.next.html']]},{label:'Account',items:[['Account','/account'],['Paid Gifts','/gift-wizard.next.html?account=gifts'],['Orders','/account','orders'],['Sign in',null,'auth'],['Switch account',null,'switch-account']]}];
var restoredSeries=new URLSearchParams(location.search).get('from');
var series=/^\/groups/.test(location.pathname)?'groups':/^\/pets/.test(location.pathname)?'pets':'portraits';
if(['groups','pets','portraits'].includes(restoredSeries))series=restoredSeries;
data.find(function(item){return item.label==='My Collection'}).href='/collection?from='+series;
data.find(function(item){return item.label==='Gifts'}).items[1][1]='/collection?from='+series;
data.find(function(item){return item.label==='More'}).items[2][1]='/help?from='+series;
data.find(function(item){return item.label==='Account'}).items.forEach(function(item){if(item[1]==='/account')item[1]+='?from='+series;});
var more=data.find(function(item){return item.label==='More'});
more.items=[['Collection Rewards','/sets.next.html?from='+series],['About','/information.next.html?page=about&from='+series],['Help & Support','/help?from='+series],['Shipping & Delivery','/information.next.html?page=shipping&from='+series],['Returns & Refunds','/information.next.html?page=returns&from='+series],['AI Artwork & Likeness','/information.next.html?page=artwork&from='+series],['Contact & Support','/information.next.html?page=contact&from='+series],['Terms','/information.next.html?page=terms&from='+series],['Privacy','/information.next.html?page=privacy&from='+series],['Cookie Preferences',null,'cookies'],['Accessibility','/information.next.html?page=accessibility&from='+series],['Gallery','/gallery'],['Community','/community']];
var giftOrigin=/^\/gift/.test(location.pathname),returnPath=new URLSearchParams(location.search).get('returnTo');
if(giftOrigin){more.items.unshift(['How It Works','/help.html#questions'],['Pricing & Products','/gifts.next.html#gift-products']);}
function localReturn(value){if(!value)return null;try{var u=new URL(value,location.origin);return u.origin===location.origin&&u.pathname.startsWith('/')?u.pathname+u.search+u.hash:null}catch(_){return null}}
returnPath=localReturn(returnPath||'');
var supportPage=/^\/(information|help)\.next\.html$/.test(location.pathname);
if((supportPage||returnPath&&!giftOrigin)&&!document.getElementById('acClose')){
 var back=document.createElement('button');back.type='button';back.className='gift-return';back.textContent='← Back';
 back.onclick=function(){if(returnPath)location.assign(returnPath);else if(document.referrer&&new URL(document.referrer).origin===location.origin)history.back();else location.assign('/gifts.next.html')};
 header.after(back);
}
document.addEventListener('click',function(e){
 if(returnPath&&e.target.closest('#mycollBackRail,#acClose')){e.preventDefault();e.stopImmediatePropagation();location.assign(returnPath);return}
 var a=e.target.closest('a[href]');if(!a||!(giftOrigin||returnPath))return;
 var u=new URL(a.href,location.href);if(u.origin!==location.origin||u.pathname===location.pathname&&!u.search)return;
 if(u.pathname==='/help'||u.pathname==='/help.html')u.pathname='/help.next.html';
 if(u.pathname!==location.pathname||u.search!==location.search){u.searchParams.set('returnTo',location.pathname+location.search+location.hash);a.href=u.pathname+u.search+u.hash}
},true);
if(returnPath){var labelBack=function(){var b=document.getElementById('mycollBackRail');if(b&&b.textContent!=='← Back')b.textContent='← Back'};labelBack();new MutationObserver(labelBack).observe(document.body,{childList:true,subtree:true})}
var consentScript=document.createElement('script');consentScript.src='/site-consent.next.js';document.head.append(consentScript);
var caret='<svg class="caret" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 6.2 8 10.6l4.8-4.4"/></svg>';
header.innerHTML='<a class="masthead__brand" href="/homepage.next.html" aria-label="LITEN &amp; Co homepage"><img class="mh-mark" src="/homepage/liten-and-co.png" alt="LITEN &amp; Co"></a><button class="mh-menu" id="litenMenuBtn" aria-label="Menu" aria-expanded="false" aria-controls="litenDrawer" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke-linecap="round"/></svg></button><nav class="masthead__nav" id="litenDrawer" aria-label="LITEN &amp; Co">'+data.map(function(group,i){if(group.href)return '<a href="'+group.href+'">'+group.label+'</a>';return '<div class="mh-series"><button class="mh-series-btn" type="button" aria-expanded="false" aria-haspopup="menu" aria-controls="liten-menu-'+i+'">'+group.label+' '+caret+'</button><div class="mh-series-menu" id="liten-menu-'+i+'" role="menu" hidden>'+group.items.map(function(item){return item[1]?'<a role="menuitem" href="'+item[1]+'"'+(item[2]?' data-action="'+item[2]+'"':'')+'>'+item[0]+'</a>':'<button type="button" role="menuitem" data-action="'+item[2]+'">'+item[0]+'</button>';}).join('')+'</div></div>';}).join('')+'</nav><span class="preview-note"></span>';
var mobile=matchMedia('(max-width:1023px)'),toggle=header.querySelector('.mh-menu'),nav=header.querySelector('nav'),menus=[];
var info=Array.from(header.querySelectorAll('.mh-series')).find(function(group){return group.querySelector('.mh-series-btn').textContent.trim()==='More'});
if(info)info.classList.add('mh-info');
function close(m,focus){m.panel.hidden=true;m.btn.setAttribute('aria-expanded','false');if(focus)m.btn.focus();}
function closeAll(){menus.forEach(function(m){close(m,false)});}
function drawerClose(focus){closeAll();nav.removeAttribute('data-open');toggle.setAttribute('aria-expanded','false');if(focus)toggle.focus();}
function visibleItems(panel){return Array.from(panel.querySelectorAll('a,button')).filter(function(a){return a.getClientRects().length});}
function open(m,focus){closeAll();m.panel.hidden=false;m.btn.setAttribute('aria-expanded','true');if(focus)visibleItems(m.panel)[0].focus();}
header.querySelectorAll('.mh-series-btn').forEach(function(btn){var m={btn:btn,panel:document.getElementById(btn.getAttribute('aria-controls'))};menus.push(m);btn.onclick=function(){if(m.panel.hidden)open(m,false);else close(m,false)};btn.onkeydown=function(e){if(e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();open(m,true)}};m.panel.onkeydown=function(e){var items=visibleItems(m.panel),i=items.indexOf(document.activeElement);if(['ArrowDown','ArrowUp','Home','End'].includes(e.key)){e.preventDefault();e.stopPropagation();items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:items.length-1))%items.length].focus();}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close(m,true)}};});
toggle.onclick=function(){if(nav.hasAttribute('data-open'))drawerClose(false);else{nav.setAttribute('data-open','');toggle.setAttribute('aria-expanded','true')}};
toggle.onkeydown=function(e){if(e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();nav.setAttribute('data-open','');toggle.setAttribute('aria-expanded','true');visibleItems(nav)[0].focus()}};
header.addEventListener('keydown',function(e){if(e.key==='Escape'){e.preventDefault();var m=menus.find(function(x){return !x.panel.hidden});if(m)close(m,true);else drawerClose(true)}else if(mobile.matches&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)&&nav.contains(e.target)){e.preventDefault();var items=visibleItems(nav),i=items.indexOf(document.activeElement);items[e.key==='Home'?0:e.key==='End'?items.length-1:(i+(e.key==='ArrowDown'?1:items.length-1))%items.length].focus()}});
document.addEventListener('click',function(e){if(!header.contains(e.target))drawerClose(false)});
header.addEventListener('focusout',function(){setTimeout(function(){if(!header.contains(document.activeElement))drawerClose(false)},0)});
mobile.addEventListener('change',function(){drawerClose(false)});
var current=/gift/.test(location.pathname)?'/gifts.next.html':location.pathname;
header.querySelectorAll('a[href]').forEach(function(a){if(a.getAttribute('href')===current)a.setAttribute('aria-current','page')});
var auth=header.querySelector('[data-action="auth"]'),switchAccount=header.querySelector('[data-action="switch-account"]'),signedIn=false;
switchAccount.hidden=true;
var authStatus={set textContent(value){var error=document.getElementById('signinErr');if(error)error.textContent=value;}};
function openSignin(next){drawerClose(false);import('/signin-original.next.js').then(function(modal){modal.open(next||location.pathname+location.search+location.hash);});}
window.LitenAuth={open:openSignin};
fetch('/api/v1/auth/me',{credentials:'same-origin',cache:'no-store'}).then(function(r){return r.ok?r.json():null}).then(function(v){signedIn=!!v?.user;auth.textContent=signedIn?'Sign out':'Sign in';switchAccount.hidden=!signedIn;if(new URLSearchParams(location.search).get('account')==='switch')openSignin('/gift-wizard.next.html');}).catch(function(){});
nav.addEventListener('click',async function(e){var item=e.target.closest('[data-action]');if(!item){if(e.target.closest('a'))drawerClose(false);return}if(item.dataset.action==='cookies'){e.preventDefault();var parentButton=item.closest('.mh-series').querySelector('.mh-series-btn');drawerClose(false);(mobile.matches?toggle:parentButton).focus();if(window.LitenConsent)window.LitenConsent.open();return}if(item.dataset.action==='orders'){try{sessionStorage.setItem('liten_fm_orders','1')}catch(_){}return}e.preventDefault();if(!signedIn){openSignin();return}auth.disabled=true;switchAccount.disabled=true;try{var r=await fetch('/api/v1/auth/signout',{method:'POST',credentials:'same-origin'});var result=await r.json();if(!r.ok||!result.ok)throw Error('sign_out_failed');location.assign('/gift-wizard.next.html?account='+(item.dataset.action==='switch-account'?'switch':'signedout'));}catch(error){auth.disabled=false;switchAccount.disabled=false;openSignin();authStatus.textContent='Sign out could not be completed. Please try again.';}});
})();
