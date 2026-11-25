(function(){
'use strict';
var query=new URLSearchParams(location.search),key=query.get('page')||'contact',page=window.LitenInformationPages[key],main=document.getElementById('main');
var series=['portraits','pets','groups'].includes(query.get('from'))?query.get('from'):'portraits';
function esc(v){return String(v).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')}
if(!page){document.title='Page not found — LITEN & Co';main.innerHTML='<h1>Page not found</h1><p class="information-intro">This information page is not available.</p><a href="/information.next.html?page=contact">Contact &amp; Support</a>';return}
document.title=page.title+' — LITEN & Co';
main.innerHTML='<p class="information-eyebrow">The studio / Information</p><h1>'+esc(page.title)+'</h1><p class="information-intro">'+esc(page.intro)+'</p>'+(page.review?'<aside class="information-review" aria-label="Policy review status"><strong>Review edition · 25 October 2026</strong><br>Awaiting operational confirmation and legal review. Pending items are identified below; this edition does not confirm that those systems are already operating.</aside>':'')+'<div class="information-columns"><nav class="information-contents" aria-label="On this page"><h2>On this page</h2><ol>'+page.sections.map(function(s){return '<li><a href="#'+s.id+'">'+esc(s.title)+'</a></li>'}).join('')+'</ol></nav><article class="information-article" aria-label="'+esc(page.title)+'">'+page.sections.map(function(s){return '<section id="'+s.id+'" tabindex="-1"><h2>'+esc(s.title)+'</h2>'+s.html+'</section>'}).join('')+'</article></div><aside class="information-help"><h2>Need a hand?</h2><p>Our existing Help and Make It Right services are here when you need them.</p><nav aria-label="Get help"><a href="/help.next.html?from='+series+'">Help &amp; Support</a><a href="/help.next.html?from='+series+'#make-it-right">Make It Right</a><a href="mailto:hello@litenco.com">hello@litenco.com</a></nav></aside>';
main.querySelectorAll('a[href^="/information.next.html?"],a[href^="/help"]').forEach(function(a){var u=new URL(a.href);u.searchParams.set('from',series);a.href=u.pathname+u.search+u.hash});
function focusSection(){var target=document.getElementById(location.hash.slice(1));if(target&&main.contains(target)){target.focus({preventScroll:true});target.scrollIntoView({block:'start'})}}
window.addEventListener('hashchange',focusSection);if(location.hash)requestAnimationFrame(focusSection);
})();
/* Compact mobile reading; full approved policy text remains available. */
(function(){
 const key=new URLSearchParams(location.search).get('page');
 if(!['privacy','artwork','contact','accessibility'].includes(key))return;
 const media=matchMedia('(max-width:700px)');
 const sections=[...document.querySelectorAll('.information-article section')];
 function adapt(){sections.forEach((section,index)=>{
  const existing=section.querySelector(':scope > details');
  if(media.matches&&!existing){const heading=section.querySelector('h2');if(!heading)return;const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent=heading.textContent;details.open=index<Math.max(1,Math.round(sections.length*.3));heading.hidden=true;details.append(summary);while(heading.nextSibling)details.append(heading.nextSibling);section.append(details);}
  else if(!media.matches&&existing){const heading=section.querySelector('h2');heading.hidden=false;existing.querySelector('summary').remove();while(existing.firstChild)section.append(existing.firstChild);existing.remove();}
 });}
 media.addEventListener('change',adapt);adapt();
 addEventListener('hashchange',()=>{const section=document.getElementById(location.hash.slice(1));const detail=section?.querySelector('details');if(detail)detail.open=true;});
})();
(function(){
 if(new URLSearchParams(location.search).get('page')!=='about')return;
 const main=document.getElementById('main'),columns=main.querySelector('.information-columns'),article=main.querySelector('.information-article');
 main.classList.add('information-about');columns.querySelector('.information-contents').remove();
 const figure=document.createElement('figure'),image=document.createElement('img'),caption=document.createElement('figcaption');
 image.src='/homepage/about/rich-hone-designer-vinyl.png';image.alt='Rich Hone in the Designer Vinyl effect';image.width=1024;image.height=1024;
 caption.textContent='Portraits • Crafted Oct 27, 2026';figure.append(image,caption);columns.prepend(figure);article.prepend(main.querySelector('h1'));
 main.querySelector('.information-intro').remove();article.querySelector('section h2').remove();
})();
