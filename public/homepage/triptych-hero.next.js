/* Desktop-only triptych hero. Each panel is one link to its series and cycles through approved effect artwork,
   staggered so the three never change together. Pauses on hover/focus and when hidden; static under reduced motion. */
(()=>{
 const desktop=matchMedia('(min-width:1025px)'),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const original=document.getElementById('groups-hero');if(!original)return;
 const T='/homepage/triptych/';
 const series=[
  {id:'portraits',label:'Portraits',href:'/portraits-simplified.next.html',n:6,alt:'Portrait artwork in a range of effects',pos:'50% 30%'},
  {id:'pets',label:'Pets',href:'/pets-simplified.next.html',n:6,alt:'Pet artwork in a range of effects',pos:'50% 40%'},
  {id:'groups',label:'Groups',href:'/groups-simplified.next.html',n:5,alt:'Group artwork in a range of effects',pos:'50% 40%'}];
 const INTERVAL=7500,STAGGER=[0,2500,5000];
 let hero=null,timers=[];
 function mount(){
  if(!desktop.matches||hero)return;
  hero=document.createElement('section');hero.className='tri-hero';hero.setAttribute('aria-labelledby','tri-title');
  const panels=document.createElement('div');panels.className='tri-panels';
  series.forEach((s,k)=>{
   const a=document.createElement('a');a.className='tri-panel tri-'+s.id;a.href=s.href;a.setAttribute('aria-label',s.label+': explore '+s.label.toLowerCase()+' artwork');
   const layers=[0,1].map(i=>{const im=document.createElement('img');im.alt=i?'':s.alt;if(i)im.setAttribute('aria-hidden','true');im.width=832;im.height=1040;im.decoding='async';im.draggable=false;im.style.objectPosition=s.pos;im.style.opacity=i?'0':'1';a.append(im);return im});
   layers[0].src=T+s.id+'-1.jpg';layers[0].classList.add('is-on');
   const lab=document.createElement('div');lab.className='tri-label';lab.innerHTML=s.label+'<span aria-hidden="true">›</span>';a.append(lab);panels.append(a);
   let idx=1,front=0,paused=false;
   const step=()=>{
    if(!hero||paused||document.hidden||motion.matches)return;
    const next=(idx%s.n)+1,back=1-front,src=T+s.id+'-'+next+'.jpg',pre=new Image();
    pre.onload=()=>{if(!hero)return;layers[back].src=src;layers[back].classList.remove('is-on');void layers[back].offsetWidth;layers[back].style.opacity='1';layers[back].classList.add('is-on');layers[front].style.opacity='0';front=back;idx=next};
    pre.src=src};
   const start=()=>{timers.push(setTimeout(()=>{step();timers.push(setInterval(step,INTERVAL))},STAGGER[k]+INTERVAL))};
   a.addEventListener('mouseenter',()=>paused=true);a.addEventListener('mouseleave',()=>paused=false);
   a.addEventListener('focusin',()=>paused=true);a.addEventListener('focusout',()=>paused=false);
   if(!motion.matches)start();
  });
  const h=document.createElement('h1');h.id='tri-title';h.textContent='Your Photos. Endless Possibilities.';
  const p=document.createElement('p');p.textContent='Transform your favorite photos into extraordinary art, imaginative creations, and personalized gifts.';
  hero.append(panels,h,p);original.closest('.hp-section').before(hero);document.body.classList.add('triptych-desktop');
  const first=[...panels.querySelectorAll('img:first-child')];
  Promise.race([Promise.all(first.map(i=>i.decode?i.decode().catch(()=>{}):0)),new Promise(r=>setTimeout(r,2500))]).then(()=>document.documentElement.classList.remove('simplified-booting'));
 }
 function unmount(){timers.forEach(t=>{clearTimeout(t);clearInterval(t)});timers=[];hero?.remove();hero=null;document.body.classList.remove('triptych-desktop')}
 const resize=()=>desktop.matches?mount():unmount();
 desktop.addEventListener('change',resize);addEventListener('pagehide',unmount);addEventListener('pageshow',resize);mount();
})();
