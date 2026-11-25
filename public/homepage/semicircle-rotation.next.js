/* Opacity-only layered crossfade. No timer starts until every artwork slot is supplied. */
window.LitenWedgeRotation = function ({element, layers, images, offsetMs, intervalMs=8000, transitionMs=1200}) {
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let index=0,front=0,timer=null,settle=null,stopped=false,paused=false,due=0,remaining=intervalMs+offsetMs,loaded=false;
  const preload=src=>{const image=new Image();image.src=src;return image.decode();};
  function schedule(delay){clearTimeout(timer);remaining=delay;if(stopped||paused||motion.matches||document.hidden||!loaded)return;due=performance.now()+delay;timer=setTimeout(advance,delay);}
  async function advance(){
    const next=(index+1)%images.length,back=1-front;
    try{await preload(images[next].src);}catch{schedule(intervalMs);return;}
    if(stopped)return;
    if(paused||motion.matches||document.hidden){remaining=0;return;}
    layers[back].src=images[next].src;layers[back].style.objectPosition=images[next].position;
    layers[front].style.zIndex='0';layers[back].style.zIndex='1';
    layers[back].style.transition='none';layers[back].style.opacity='0';void layers[back].offsetWidth;
    layers[back].style.transition='opacity '+transitionMs+'ms ease';layers[back].style.opacity='1';
    const old=front;front=back;index=next;
    settle=setTimeout(()=>{layers[old].style.transition='none';layers[old].style.opacity='0';},transitionMs);
    schedule(intervalMs);
  }
  function pause(){remaining=timer?Math.max(0,due-performance.now()):remaining;clearTimeout(timer);timer=null;paused=true;}
  function resume(){paused=false;schedule(remaining);}
  function leave(){if(!element.matches(':hover')&&!element.contains(document.activeElement))resume();}
  function visibility(){if(document.hidden){remaining=timer?Math.max(0,due-performance.now()):remaining;clearTimeout(timer);timer=null;}else schedule(remaining);}
  function reduce(){clearTimeout(timer);clearTimeout(settle);if(motion.matches&&loaded){index=0;front=0;layers.forEach((layer,i)=>{layer.style.transition='none';layer.style.opacity=i?'0':'1';});layers[0].src=images[0].src;layers[0].style.objectPosition=images[0].position;}else schedule(intervalMs+offsetMs);}
  function destroy(){stopped=true;clearTimeout(timer);clearTimeout(settle);element.removeEventListener('mouseenter',pause);element.removeEventListener('mouseleave',leave);element.removeEventListener('focusin',pause);element.removeEventListener('focusout',leave);document.removeEventListener('visibilitychange',visibility);motion.removeEventListener('change',reduce);removeEventListener('pagehide',destroy);}
  element.addEventListener('mouseenter',pause);element.addEventListener('mouseleave',leave);element.addEventListener('focusin',pause);element.addEventListener('focusout',leave);document.addEventListener('visibilitychange',visibility);motion.addEventListener('change',reduce);addEventListener('pagehide',destroy);
  if(images.length===4&&images.every(image=>image.src))Promise.all(images.map(image=>preload(image.src))).then(()=>{if(stopped)return;loaded=true;layers[0].src=images[0].src;layers[0].style.objectPosition=images[0].position;layers[0].style.opacity='1';layers[1].style.opacity='0';schedule(intervalMs+offsetMs);}).catch(()=>{element.dataset.assetError='true';});
  return {destroy};
};
