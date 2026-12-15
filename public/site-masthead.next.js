/* Shared interaction feedback (pressed, loading, focus, Craft acknowledgement). */(function(){if(window.__litenInteractionLoader)return;window.__litenInteractionLoader=1;var s=document.createElement('script');s.src='/simplified/interaction.next.js';s.defer=true;(document.head||document.documentElement).appendChild(s)})();
/* Mount the approved shared masthead; retain legacy nodes and handlers for page controls. */
(function(){
'use strict';
document.addEventListener('click',function(e){if(location.pathname!=='/account'||!e.target.closest('#acClose'))return;var returnTo=new URLSearchParams(location.search).get('returnTo');if(returnTo){try{var target=new URL(returnTo,location.origin);if(target.origin===location.origin){e.preventDefault();e.stopImmediatePropagation();location.assign(target.pathname+target.search+target.hash);return}}catch(_){}}var series=new URLSearchParams(location.search).get('from');if(['groups','pets','portraits'].includes(series)){e.preventDefault();e.stopImmediatePropagation();location.assign('/'+series);}},true);
if(document.querySelector('.liten-masthead'))return;
var legacy=document.querySelector('header.mh,header.masthead,header#masthead');if(!legacy)return;
legacy.classList.add('site-legacy-masthead');
var header=document.createElement('header');header.className='liten-masthead';legacy.before(header);
var style=document.createElement('link');style.rel='stylesheet';style.href='/shared-masthead.next.css';document.head.append(style);
var script=document.createElement('script');script.src='/shared-masthead.next.js';document.body.append(script);
})();
