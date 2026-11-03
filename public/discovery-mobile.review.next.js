/* Discovery-only adapter: existing category, selection and picker handlers remain authoritative. */
(function(){
'use strict';
const phone=matchMedia('(max-width:767px)'),view=document.getElementById('discoveryView'),stage=document.getElementById('stageScroll');
if(!view||!stage)return;
// The registry-built iconNav retains its original jump handlers and observer.
const rail=document.getElementById('iconNav');
rail?.classList.add('creation-silo-rail');
rail?.querySelectorAll('[data-target]').forEach(b=>{b.type='button';b.setAttribute('aria-label',b.textContent.trim());b.title=b.textContent.trim();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'){const box=document.getElementById('pfmSizes');if(box&&!box.hidden){closePickSizes();document.getElementById('optPickForMe')?.focus();}}});
// Restrict the existing silo jump to its gallery so the masthead never scrolls away.
rail?.addEventListener('click',e=>{const b=e.target.closest('[data-target]');if(!b)return;const section=document.getElementById('silo-'+b.dataset.target);if(!section)return;e.stopImmediatePropagation();stage.scrollTo({top:stage.scrollTop+section.getBoundingClientRect().top-stage.getBoundingClientRect().top,behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});},true);


function sync(){
 const on=phone.matches&&!document.body.classList.contains('is-review')&&!document.body.classList.contains('is-format');
 if(document.body.classList.contains('discovery-mobile-match')!==on)document.body.classList.toggle('discovery-mobile-match',on);
 stage.querySelectorAll('.silo-block').forEach(b=>{if(b.hidden)b.hidden=false;});
 rail?.querySelectorAll('[data-target]').forEach(b=>{const v=b.classList.contains('active')?'location':'false';if(b.getAttribute('aria-current')!==v)b.setAttribute('aria-current',v);});

}
let queued=false;function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;sync();});}
new MutationObserver(schedule).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['class']});new ResizeObserver(schedule).observe(stage);phone.addEventListener('change',sync);sync();
requestAnimationFrame(()=>{if(matchMedia('(max-width:1024px)').matches)window.scrollTo(0,0);if(typeof observer!=='undefined'){document.querySelectorAll('.silo-block').forEach(b=>{observer.unobserve(b);observer.observe(b);});}});
})();
