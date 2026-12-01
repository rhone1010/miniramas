/* Desktop-only composition; supplied PNG alpha masks are used unchanged. */
(()=>{
 const config=window.LitenSemicircleAssets,desktop=matchMedia('(min-width:1025px)');
 const original=document.getElementById('groups-hero');if(!config||!original)return;
 let hero=null,rotations=[];
 function mount(){
  if(!desktop.matches||hero)return;
  hero=document.createElement('section');hero.className='semicircle-hero';hero.setAttribute('aria-labelledby','semicircle-title');
  const graphic=document.createElement('div');graphic.className='semicircle-composition';
  config.series.forEach(series=>{
   const wedge=document.createElement('div');wedge.className='semicircle-wedge semicircle-'+series.id;
   const envelope=document.createElement('div');envelope.className='semicircle-envelope';wedge.append(envelope);
   const border=document.createElement('div');border.className='semicircle-mask';border.style.setProperty('--mask','url("'+series.mask+'")');
   const art=document.createElement('div');art.className='semicircle-art';
   const layers=[document.createElement('img'),document.createElement('img')];layers.forEach((image,i)=>{image.alt='';image.style.opacity=i?'0':'1';image.src=series.images[0].src;image.style.objectPosition=series.images[0].position;art.append(image)});border.append(art);envelope.append(border);graphic.append(wedge);
   const link=document.createElement('a');link.href=series.href;link.className='semicircle-link semicircle-link-'+series.id;link.setAttribute('aria-label',series.label);
   link.innerHTML='<svg viewBox="0 0 300 110" aria-hidden="true"><defs><path id="hero-button-'+series.id+'" d="M42 40 Q150 70 258 40"/><linearGradient id="hero-button-fill-'+series.id+'" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="110"><stop stop-color="#4b0811"/><stop offset="1" stop-color="#230003"/></linearGradient></defs><use class="semicircle-button-edge" href="#hero-button-'+series.id+'"/><use class="semicircle-button-face" href="#hero-button-'+series.id+'" stroke="url(#hero-button-fill-'+series.id+')"/><text dy="13"><textPath href="#hero-button-'+series.id+'" startOffset="50%" text-anchor="middle">'+series.label+' ›</textPath></text></svg>';wedge.append(link);
   rotations.push(window.LitenWedgeRotation({element:wedge,layers,images:series.images,offsetMs:series.offsetMs,intervalMs:config.intervalMs,transitionMs:config.transitionMs}));
  });
  const rim=document.createElement('div');rim.className='semicircle-rim';rim.innerHTML='<svg viewBox="0 0 1000 700" aria-hidden="true"><defs><linearGradient id="hero-gold"><stop stop-color="#b77b24"/><stop offset=".45" stop-color="#ffe695"/><stop offset="1" stop-color="#cb902d"/></linearGradient></defs><path d="M4 65 H996 A496 548 0 0 1 4 65 Z" fill="none" stroke="url(#hero-gold)" stroke-width="7"/></svg>';graphic.append(rim);
  const medallion=document.createElement('div');medallion.className='semicircle-medallion';const logo=document.createElement('img');logo.src=config.logo;logo.alt='LITEN & Co';medallion.append(logo);graphic.append(medallion);
  const title=document.createElement('h1');title.id='semicircle-title';title.textContent=config.headline;
  const copy=document.createElement('p');copy.textContent=config.supportingText;
  hero.append(graphic,title,copy);original.closest('.hp-section').before(hero);document.body.classList.add('semicircle-desktop');
 }
 function unmount(){rotations.forEach(rotation=>rotation.destroy());rotations=[];hero?.remove();hero=null;document.body.classList.remove('semicircle-desktop');}
 function resize(){desktop.matches?mount():unmount();}
 desktop.addEventListener('change',resize);addEventListener('pagehide',()=>{unmount();});addEventListener('pageshow',resize);mount();
  const reveal=()=>document.documentElement.classList.remove('simplified-booting');
  const firsts=hero?[...hero.querySelectorAll('.semicircle-art img:first-child,.semicircle-medallion img')]:[];
  Promise.race([Promise.all(firsts.map(i=>i.decode?i.decode().catch(()=>{}):Promise.resolve())),new Promise(r=>setTimeout(r,2500))]).then(()=>requestAnimationFrame(reveal));
})();
