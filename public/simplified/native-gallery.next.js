/* Restore the existing engine gallery. Only the requested rail controls change. */
(() => {
  if (window.LitenDiscoveryConfig?.mode !== 'simplified') return;
  if (!new URLSearchParams(location.search).has('gallery')) return;
  const bridge = window.LitenDiscoveryBridge;
  if (!bridge) return;
  document.body.classList.add('native-gallery');
  const groups = window.LitenDiscoverySeries === 'groups';
  import('/simplified/responsive-gallery.next.js');
  import('/simplified/feedback.next.js');
  if (!groups) {
    showReview = function () { closePickSizes(); if (SLOTS.length !== targetBundle()) lockTier(); showAspect(); };
    hideAspect = function () { showDiscovery(); };
    showDiscovery();
  }
  const parameters = new URLSearchParams(location.search);
  const world = parameters.get('world') || 'toys';
  const mapping = window.LitenWorldAssets.series[window.LitenDiscoverySeries].assignments;
  const first = bridge.registry.effects.find(effect => mapping[effect.id] === world);
  const silo = parameters.get('silo') || first?.category || bridge.registry.silos[0].id;
  if (groups) bridge.openGallery(silo);
  function returnToWorlds(){
    bridge.persist();
    const target=new URL(location.href);
    ['gallery','world','silo','effect'].forEach(key=>target.searchParams.delete(key));
    target.searchParams.set('worlds','1');
    location.assign(target);
  }
  document.addEventListener('keydown',event=>{
    if(groups&&event.key==='Escape'&&document.body.classList.contains('ux-groups-curator')){event.preventDefault();event.stopImmediatePropagation();document.body.classList.remove('ux-groups-curator');}
  },true);
  document.addEventListener('click',event=>{
    if(!event.target.closest('.uxphone-back,#groupsCartBack,#btnBackAspect'))return;
    event.preventDefault();event.stopImmediatePropagation();
    if(document.body.classList.contains('is-format')||document.body.classList.contains('groups-shapes'))bridge.returnToGallery(silo);
    else returnToWorlds();
  },true);
  const rail = document.querySelector(groups ? '.room--curator' : '#discoveryRail');
  if (!rail) return;
  const mount = document.createElement('div'); mount.className = 'sc-inline-photo';
  const holder = document.createElement('div'); holder.append(mount);
  let pendingEffect = null;
  const photos = window.LitenPhotoUI({root:holder,bridge,onAccepted:()=>{
    if (pendingEffect && bridge.photoReady()) {
      const id = pendingEffect;
      if (bridge.select(id)) pendingEffect=null;
    }
    place();
  },onExit:()=>{pendingEffect=null;},focusGallery:()=>{}});
  const allowed = new Set(bridge.registry.effects.filter(effect=>mapping[effect.id]===world).map(effect=>effect.id));
  const categories = new Set(bridge.registry.effects.filter(effect=>allowed.has(effect.id)).map(effect=>effect.category));
  window.LitenGallery={categories,categoryName:id=>{const silo=bridge.registry.silos.find(item=>item.id===id);return silo?.label||silo?.name||'';}};
  const controls=document.createElement('div');controls.className='native-selection-controls';
  const selectedImage=document.createElement('img');selectedImage.className='native-selected-effect';selectedImage.hidden=true;controls.append(selectedImage);
  const selectionCard=document.createElement('section');selectionCard.className='native-selection-card';
  const selectionTitle=document.createElement('h3');selectionTitle.textContent='Current Selection';
  const selectionPhotos=document.createElement('div');selectionPhotos.className='native-selection-photos';
  const sourceImage=document.createElement('img');sourceImage.className='native-selected-source';sourceImage.alt='Your Photo';sourceImage.hidden=true;sourceImage.tabIndex=0;sourceImage.setAttribute('role','button');sourceImage.setAttribute('aria-label','Change Photo');sourceImage.onclick=()=>photos.openUpload();sourceImage.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();sourceImage.click();}};
  const selectionName=document.createElement('p');selectionName.className='native-selected-name';
  /* Phone and tablet: this bar is the one place for the photograph and the chosen effect, so it names its empty places too. */
  const extra=(tag,name,text)=>{const el=document.createElement(tag);el.className=name;el.textContent=text;if(tag==='button')el.type='button';return el;};
  const sourceEmpty=extra('button','native-source-empty','Add photo'),effectEmpty=extra('span','native-effect-empty','Effect'),selectedLabel=extra('span','native-selected-label','Selected effect'),sourceChange=extra('button','native-source-change','Add photo');
  sourceEmpty.onclick=sourceChange.onclick=()=>photos.openUpload({modal:true});
  selectionPhotos.append(sourceEmpty,sourceImage,selectedImage,effectEmpty);selectionCard.append(selectionTitle,selectionPhotos,selectedLabel,selectionName,sourceChange);controls.append(selectionCard);
  let selectedCategory=!groups&&bridge.registry.silos.some(item=>item.id===parameters.get('silo'))?parameters.get('silo'):null;
  const originalCards=groups?[]:[...document.querySelectorAll('#stageScroll .card[data-base-id]')];
  const cardSelector=groups?'#effectFloor [data-effect-id]':'#stageScroll .card[data-base-id]';
  /* A chosen effect still waiting for its photograph is shown as chosen (and Continue appears, unavailable) even if the upload modal is closed.
     The real selection is only made once analysis has accepted a photograph. */
  const markWaiting=id=>{document.querySelectorAll(cardSelector).forEach(card=>card.classList.toggle('is-pending',!!id&&(card.dataset.effectId||card.dataset.baseId)===id));document.body.classList.toggle('native-pending',!!id);};
  document.addEventListener('click',event=>{
    const categoryButton=!groups&&event.target.closest('#iconNav [data-target],#discoveryRail [data-curator-room]');
    if(categoryButton){
      event.preventDefault();event.stopImmediatePropagation();
      selectedCategory=categoryButton.dataset.target||categoryButton.dataset.curatorRoom;
      filterWorld();document.getElementById('stageScroll').scrollTop=0;
      const target=new URL(location.href);target.searchParams.set('silo',selectedCategory);history.replaceState(history.state,'',target);
      place();return;
    }
    if(event.target.closest('.phone-curator,.ux-curator-toggle')){event.preventDefault();event.stopImmediatePropagation();photos.openUpload();return;}
    const card=event.target.closest(cardSelector);
    if(!card)return;
    event.preventDefault();event.stopImmediatePropagation();
    const id=card.dataset.effectId||card.dataset.baseId;
    if(!bridge.photoReady()){pendingEffect=id;markWaiting(id);photos.openUpload({modal:true});return;}
    pendingEffect=null;markWaiting(null);bridge.select(id);place();
  },true);
  document.addEventListener('keydown',event=>{
    const card=event.target.closest(cardSelector);
    if(card && (event.key==='Enter'||event.key===' ')){event.preventDefault();card.click();}
  });
  import('/simplified/modal-focus.next.js').then(({containDialog})=>{
    const modal=document.getElementById('signinModal');
    if(modal)containDialog(modal,()=>modal.querySelector('#signinX')?.click());
  });
  if(!groups){
    const firstGrid=document.querySelector('#stageScroll .effect-grid');
    originalCards.forEach(card=>firstGrid.append(card));
    // The unified gallery filters one grid; legacy section scrolling no longer owns navigation.
    window.observer?.disconnect();
    document.querySelectorAll('#stageScroll .silo-block').forEach((block,i)=>{block.hidden=i!==0;if(i)block.style.setProperty('display','none','important');});
    const gender=[...document.querySelectorAll('.agetog')].find(toggle=>categories.has(toggle.dataset.silo)&&!toggle.hidden);
    if(gender){const genderBar=document.createElement('div');genderBar.className='native-gender-bar';genderBar.append(gender);document.getElementById('stageScroll').prepend(genderBar);}
  }

  // Desktop-only polish uses the existing upload entry point and processing mark.
  const photoBody=photos.element.querySelector('.sc-upload-body');
  const photoPrompt=document.createElement('button');photoPrompt.type='button';photoPrompt.className='native-photo-prompt';photoPrompt.setAttribute('aria-label','Upload Photo');
  photoPrompt.innerHTML='<svg class="native-camera-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M8 5l2-2h4l2 2h4a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V7a2 2 0 012-2z"/><circle cx="12" cy="12" r="4"/></svg>' + '<svg class="mc-mark" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><g class="mc-mark__turn"><circle cx="50" cy="50" r="38"/><path d="M50 12L50 4.5"/><path d="M69 17.091L72.75 10.596"/><path d="M82.909 31L89.404 27.25"/><path d="M88 50L95.5 50"/><path d="M82.909 69L89.404 72.75"/><path d="M69 82.909L72.75 89.404"/><path d="M50 88L50 95.5"/><path d="M31 82.909L27.25 89.404"/><path d="M17.091 69L10.596 72.75"/><path d="M12 50L4.5 50"/><path d="M17.091 31L10.596 27.25"/><path d="M31 17.091L27.25 10.596"/></g><circle class="mc-mark__inner" cx="50" cy="50" r="27"/><g class="mc-mark__l" transform="translate(50 50) scale(0.018) translate(-924.5 -554.5)"><path d="M172.56,1026.32c59.81,48.06,167.33,108.29,234.49,43.34,7.51-7.31,14.09-15.71,19.67-24.61,14.26-22.72,27.44-46.14,40.28-69.82,83.98-157.75,157.81-319.91,244.49-476.7C801.63,337.72,965.34,47.14,1154.78,4.06c88.2-19.98,141.96,35.8,143.68,122.23,1.12,95.19-39.97,192.18-84.39,273.81-93.21,165.69-234.35,310.02-411.93,383.69-5.71,2.42-21.1,8.7-27.03,11.13-178.31,73.57-367.14,118.04-552.95,166.23-11.79,3.35-23.39,6.86-34.14,10.6-9.16,3.31-17.04,6.06-24.62,10.66-.25.17-.32.22,0-.08.14-.14.41-.4.72-.77,7.93-8.72,8.56-25.97.32-35.04,14.34,10.4,36.07,17.08,55.77,20.74,34.75,6.27,69.19,6.14,105.17,4.33,176.62-12.72,347.97-58.86,523.64-86.29,130.65-20.98,263.65-37.6,396.19-24.79,49.45,5.65,103.1,14.17,152.36,21.46,97.36,15.3,195.97,32.36,291.93,54.87,24.85,5.93,49.69,12.09,74.04,19.77-12.49-2.61-25.05-4.79-37.62-6.84-50.29-8.14-100.85-14.43-151.47-20.13-62.17-7.05-127.74-13.25-190-18.63-43.03-3.55-89.66-7.6-132.88-10.53-31.08-1.82-62.18-1.67-93.37-.24-151.37,7.7-299.78,41.98-447.26,75.18-99.09,22.36-201.57,47.15-301.96,62.43-86.59,12.25-198.26,24.95-278.16-18.32-12.4-6.79-25.28-16.07-33.28-29.59-10.83-17.98-9.36-40.69,2.8-57.12,7.02-10.09,18.48-18.14,28.49-23.56,10.25-5.6,21.37-10.08,31.7-13.92,57.8-20.47,128.2-36.9,187.44-53.11,139.82-37.08,278.41-79.27,411.88-134.93,163.21-65.41,293.58-197.81,380.71-348.59,34.61-61.51,64.82-128.9,75.25-198.55,2.93-23.14,4.66-49.37-4.84-69.61-3.72-7.21-8.08-10.62-16.07-12.07-12.64-2.13-26.56,1.43-38.98,4.9-88.91,27.75-170.29,121.13-227.41,192.8-155.4,200.75-270.39,428.27-400.72,645.65-30.08,49.42-59.98,99.34-95.82,144.97-74.38,87.72-191.88,22.29-259.39-40.51h0Z"/></g></svg>' + '<span>Upload Photo</span>';
  photoPrompt.onclick=()=>photos.element.querySelector('[data-photo=browse]').click();
  const analysisLabel=document.createElement('span');analysisLabel.className='native-analysis-label';analysisLabel.textContent='Analyzing your photo…';photoPrompt.append(analysisLabel);
  photoBody.querySelector('h2').after(photoPrompt);
  const emptyLabel=document.createElement('span');emptyLabel.className='native-empty-label';emptyLabel.textContent='Upload your photo or take a new picture';photoPrompt.append(emptyLabel);
  const analysisArt=document.createElement('span');analysisArt.className='native-analysis-art';analysisArt.setAttribute('aria-hidden','true');analysisArt.append(photos.element.querySelector('.sc-drop svg').cloneNode(true));photoPrompt.append(analysisArt);
  analysisArt.insertAdjacentHTML('beforeend','<svg class="native-analysis-lens" viewBox="0 0 32 32" aria-hidden="true"><circle cx="13" cy="13" r="9"/><path d="m20 20 9 9"/></svg>');
  /* Photo analysis: the animated magnifying glass and "Analyzing your photo…", centred a third of the way down the usable stage, only while analysis is actually underway (the upload panel's aria-busy). */
  const stageNote=document.createElement('div');stageNote.className='native-analysis-stage';stageNote.setAttribute('role','status');stageNote.setAttribute('aria-live','polite');stageNote.hidden=true;
  stageNote.innerHTML='<span class="native-analysis-stage__art" aria-hidden="true"><svg class="native-analysis-stage__photo" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M8 5l2-2h4l2 2h4a2 2 0 012 2v12a2 2 0 01-2 2H4a2 2 0 01-2-2V7a2 2 0 012-2z"/><circle cx="12" cy="12" r="4"/></svg><svg class="native-analysis-stage__lens" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"><circle cx="13" cy="13" r="9"/><path d="m20 20 9 9"/></svg></span><span class="native-analysis-stage__text">Analyzing your photo…</span>';
  document.body.append(stageNote);
  const stageAnalysis=busy=>{
    if(stageNote.hidden===!busy&&!busy)return;
    stageNote.hidden=!busy;if(!busy)return;
    const host=document.getElementById('discoveryView')||document.querySelector('.stage-col')||document.querySelector('main');
    const r=host?host.getBoundingClientRect():{left:0,right:innerWidth,top:0,bottom:innerHeight};
    const top=Math.max(r.top,0),bottom=Math.min(r.bottom,innerHeight),left=Math.max(r.left,0),right=Math.min(r.right,innerWidth);
    stageNote.style.left=(left+(right-left)/2)+'px';stageNote.style.top=(top+(bottom-top)*.33)+'px';
  };
  const cameraIcon='<svg class="native-filled-photo-icon" viewBox="0 0 32 28" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M10 2h12l2 4h5a3 3 0 013 3v16a3 3 0 01-3 3H3a3 3 0 01-3-3V9a3 3 0 013-3h5l2-4Zm6 7a8 8 0 100 16 8 8 0 000-16Zm0 2.5a5.5 5.5 0 110 11 5.5 5.5 0 010-11Z"/></svg>';
  const uploadIcon='<svg class="native-filled-photo-icon" viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M16 1C7 1 1 7 1 16v8a7 7 0 007 7h16a7 7 0 007-7v-8C31 7 25 1 16 1Zm-1.5 6-7 7 2.2 2.2 4.8-4.8V23h3V11.4l4.8 4.8 2.2-2.2-7-7h-3ZM7 20v6h18v-6h-3v3H10v-3H7Z"/></svg>';
  photos.element.querySelector('[data-photo=camera]').insertAdjacentHTML('afterbegin',cameraIcon);
  photos.element.querySelector('[data-photo=browse]').insertAdjacentHTML('afterbegin',uploadIcon);


  const genderBar=document.querySelector('.native-gender-bar');
  function placeDesktopGender(){if(!genderBar)return;const scroll=document.getElementById('stageScroll');if(matchMedia('(min-width:1025px)').matches){if(genderBar.parentElement===scroll)scroll.before(genderBar);}else if(genderBar.parentElement!==scroll)scroll.prepend(genderBar);if(scroll)scroll.style.setProperty('--native-stage-top',scroll.getBoundingClientRect().top+'px');}
  placeDesktopGender();addEventListener('resize',placeDesktopGender);

  function filterWorld(){
    if(!groups){
      originalCards.forEach(card=>{card.hidden=selectedCategory?bridge.registry.byId(card.dataset.baseId).category!==selectedCategory:!allowed.has(card.dataset.baseId);});
      const activeCategory=selectedCategory||(categories.size===1?[...categories][0]:null);
      document.querySelectorAll('#iconNav [data-target]').forEach(button=>{const active=button.dataset.target===activeCategory;button.classList.toggle('active',active);button.setAttribute('aria-current',active?'location':'false');});
      rail.querySelectorAll('[data-curator-room]').forEach(button=>{const active=button.dataset.curatorRoom===activeCategory;button.classList.toggle('selected',active);button.setAttribute('aria-pressed',String(active));});
    }
    else document.querySelectorAll('#effectFloor [data-effect-id]').forEach(card=>{card.hidden=!allowed.has(card.dataset.effectId);});
    rail.querySelectorAll('[data-curator-room],[data-silo-id]').forEach(button=>{const id=button.dataset.curatorRoom||button.dataset.siloId;button.hidden=!categories.has(id);});
  }
  rail.addEventListener('click',event=>{
    const button=event.target.closest('[data-curator-room]');if(!button)return;
    event.preventDefault();event.stopImmediatePropagation();selectedCategory=button.dataset.curatorRoom;filterWorld();
    rail.querySelectorAll('[data-curator-room]').forEach(item=>item.classList.toggle('selected',item===button));
    document.getElementById('stageScroll').scrollTop=0;
  },true);
  const wired = new WeakSet();
  function place() {
    document.querySelectorAll(cardSelector).forEach(card=>{
      card.tabIndex=0;card.setAttribute('role','button');
      card.setAttribute('aria-pressed',String(bridge.selected().includes(card.dataset.effectId||card.dataset.baseId)));
    });
    const source = rail.querySelector(groups ? '.cur-photo' : '.dcur__source, .mcur__photo, .photo-stamp');
    if (source && !rail.contains(mount)) source.before(mount);
    const button = document.getElementById(groups ? 'curReviewBtn' : 'btnGoReview');
    const container = rail.querySelector('.dcur, .mcur') || rail;
    const small=matchMedia('(max-width:1023px)').matches;
    const tablet=matchMedia('(min-width:768px) and (max-width:1023px)').matches;
    const galleryScroll=document.getElementById('stageScroll')||document.getElementById('effectFloor');
    const selectionContainer=small?(groups?document.getElementById('workshop'):galleryScroll?.parentElement):container;
    if(selectionContainer && controls.parentElement!==selectionContainer)selectionContainer.prepend(controls);
    filterWorld();
    const curatorHeading=rail.querySelector('.curator');
    if(curatorHeading)curatorHeading.remove();
    const firstRoom=rail.querySelector('[data-curator-room]:not([hidden]),[data-silo-id]:not([hidden])');
    if(firstRoom&&!rail.querySelector('.native-effects-list-title')){const h=document.createElement('h3');h.className='native-effects-list-title';h.textContent='Effects List';(firstRoom.parentElement===rail?firstRoom:firstRoom.parentElement).before(h);}
    const selectionHeading=matchMedia('(min-width:1025px)').matches?'Current Selection:':'Current Selection';if(selectionTitle.textContent!==selectionHeading)selectionTitle.textContent=selectionHeading;
    const selected=bridge.selected().at(-1);selectedImage.hidden=!selected;selectionCard.hidden=!selected&&!small;effectEmpty.hidden=!!selected;document.body.classList.toggle('native-has-selection',!!selected);if(selected&&document.body.classList.contains('native-pending'))markWaiting(null);
    const sourcePhoto=photos.element.querySelector('.sc-inline-thumbnail');
    const sourceSrc=sourcePhoto?.getAttribute('src');sourceImage.hidden=!sourceSrc;
    if(sourceSrc && sourceImage.getAttribute('src')!==sourceSrc)sourceImage.src=sourceSrc;
    sourceEmpty.hidden=!!sourceSrc;sourceChange.hidden=!sourceSrc;if(sourceChange.textContent!=='Change photo')sourceChange.textContent='Change photo';
    if(!selected&&selectionName.textContent!=='Choose below')selectionName.textContent='Choose below';
    if(selected){const src=bridge.preview(selected);if(selectedImage.getAttribute('src')!==src)selectedImage.src=src;selectedImage.alt=bridge.registry.byId(selected)?.label||'';if(selectionName.textContent!==selectedImage.alt)selectionName.textContent=selectedImage.alt;}
    if (button) {
      const actionContainer=small?document.body:container;if(button.parentElement !== actionContainer)actionContainer.append(button);
      button.classList.add('native-continue');
      const bounds=rail.getBoundingClientRect();button.style.setProperty('--native-left',(bounds.left+24)+'px');button.style.setProperty('--native-width',(bounds.width-48)+'px');
      controls.style.setProperty('--native-left',(bounds.left+24)+'px');controls.style.setProperty('--native-width',(bounds.width-48)+'px');controls.style.setProperty('--continue-height',button.getBoundingClientRect().height+'px');
      if(button.textContent !== 'Continue →')button.textContent='Continue →';
      if(groups && !wired.has(button)){wired.add(button);button.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();if(bridge.photoReady() && bridge.selected().length)bridge.continueGallery();},true);}
      button.disabled=!bridge.photoReady() || !bridge.selected().length || photos.pending();
    }
    window.LitenResponsiveGallery?.();
  }
  photos.setGallery(true); photos.start();
  addEventListener('resize',place);
  const observer = new MutationObserver(place); observer.observe(rail,{childList:true,subtree:true}); place();

  const stage=document.getElementById('stageScroll');
  if(stage)stage.style.setProperty('--native-stage-top',stage.getBoundingClientRect().top+'px');
  const timer=setInterval(()=>{photos.update();place();
    const mobileForward=document.querySelector('.phone-forward');
    if(mobileForward && !wired.has(mobileForward)){wired.add(mobileForward);mobileForward.addEventListener('click',event=>{
      const shape=document.body.classList.contains('is-format')||document.body.classList.contains('groups-shapes');
      if(shape){event.preventDefault();event.stopImmediatePropagation();if(bridge.photoReady()&&bridge.selected().length&&bridge.shapeChosen()&&!bridge.busy())bridge.craft();}
      else if(groups&&bridge.photoReady()&&bridge.selected().length){event.preventDefault();event.stopImmediatePropagation();bridge.continueGallery();}
    },true);}
    if(mobileForward && !document.body.classList.contains('is-format') && !document.body.classList.contains('groups-shapes')){if(mobileForward.textContent!=='Continue →')mobileForward.textContent='Continue →';mobileForward.disabled=!bridge.photoReady()||!bridge.selected().length;}
    const busy=photos.element.querySelector('.sc-upload-panel').getAttribute('aria-busy')==='true';
    stageAnalysis(busy&&!photos.element.classList.contains('sc-photo-modal'));
    photoPrompt.classList.toggle('is-analyzing',busy);photoPrompt.disabled=busy;
    photoPrompt.classList.toggle('has-photo',bridge.photoReady()&&!busy);
    mount.classList.toggle('native-photo-busy',busy);
    const status=photos.element.querySelector('.sc-upload-status');if(status?.textContent==='Ready'){status.textContent='';}
    if(status && !bridge.photoReady())status.classList.remove('native-photo-ready');
    const upload=photos.element.querySelector('.sc-drop strong');if(upload)upload.textContent='Upload Photo';
  },200);
  const targetEffect=parameters.get('effect');if(targetEffect)requestAnimationFrame(()=>document.querySelector('[data-base-id="'+targetEffect+'"], [data-effect-id="'+targetEffect+'"]')?.scrollIntoView({block:'center',behavior:'instant'}));
  addEventListener('pagehide',()=>{clearInterval(timer);observer.disconnect();});
  dispatchEvent(new Event('liten:gallery'));
  if(!matchMedia('(max-width:1023px)').matches)
  document.documentElement.classList.remove('simplified-booting');
})();
