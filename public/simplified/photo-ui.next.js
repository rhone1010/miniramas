/* Approved upload/drawer presentation. All files enter the original series handler. */
window.LitenPhotoUI = function ({root, bridge, onAccepted, onExit, focusGallery}) {
  const host = document.createElement('div'); host.className = 'sc-photo-ui';
  host.innerHTML = `
    <div class="sc-upload-layer" hidden>
      <section id="sc-upload-panel" class="sc-upload-panel" role="region" aria-labelledby="sc-upload-title" tabindex="-1">
        <header><img src="/homepage/liten-and-co.png" alt="LITEN & Co"><button type="button" data-photo="close-upload" aria-label="Close">×</button></header>
        <div class="sc-upload-body"><h2 id="sc-upload-title">Start Your Creation</h2><img class="sc-inline-thumbnail" alt="Your uploaded photo" hidden>
          <p class="sc-upload-intro">Upload your photo or take a new picture</p>
          <button type="button" class="sc-drop" data-photo="browse"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 16l4.5-4.5 3.5 3.5 3-3L20 17"/><circle cx="15.5" cy="8.5" r="1.5"/></svg><i class="sc-analysis-spinner" aria-hidden="true" hidden></i><strong>Upload Photo</strong><span>Or drag and drop your image here</span></button>
          <div class="sc-photo-or"><span>Or</span></div>
          <button type="button" data-photo="camera" class="sc-camera-button">Take Photo</button>
          <div class="sc-camera" hidden><video autoplay muted playsinline></video><img alt="Camera preview" hidden><div><button type="button" data-photo="capture">Take Photo</button><button type="button" data-photo="retake" hidden>Retake</button><button type="button" data-photo="use" hidden>Use Photo</button></div></div>
          <div class="sc-analysis" hidden><div class="sc-analysis__frame"><img alt="Your uploaded photo"><svg class="sc-analysis__lens" viewBox="0 0 32 32" aria-hidden="true"><circle cx="13" cy="13" r="9"/><path d="m20 20 9 9"/></svg></div><p class="sc-analysis__text" role="status" aria-live="polite">Analyzing your photo&hellip;</p></div>
          <p class="sc-upload-status" role="status" aria-live="polite"></p><button type="button" data-photo="retry" hidden>Try again</button>
        </div>
      </section>
    </div>
    <aside class="sc-photo-drawer" aria-labelledby="sc-photo-title" hidden><div class="sc-photo-interior"><header><h2 id="sc-photo-title">Your Photo</h2><button type="button" data-photo="collapse" aria-label="Close photo drawer">×</button></header><img class="sc-drawer-image" alt="Your uploaded photo"><button type="button" data-photo="change">Change Photo</button><button type="button" data-photo="explore" class="sc-photo-primary">Explore Effects →</button></div></aside>
    <button type="button" class="sc-photo-tab" data-photo="expand" aria-label="Your Photo" aria-expanded="false" hidden><img alt="Your uploaded photo"><span aria-hidden="true">›</span></button>`;
  (root.querySelector('.sc-inline-photo') || document.body).append(host);
  host.classList.add('sc-photo-inline');
  const layer=host.querySelector('.sc-upload-layer'), panel=host.querySelector('.sc-upload-panel');
  const inlineParent=host.parentElement;
  const drawer=host.querySelector('.sc-photo-drawer'), tab=host.querySelector('.sc-photo-tab');
  const dock=document.createElement('div');dock.className='sc-photo-ui sc-photo-tab-row';dock.hidden=true;
  root.querySelector('.sc-collection')?.after(dock);dock.append(tab);
  const navigation=root.querySelector('.sc-tabs');
  tab.onclick=()=>{expanded=true;paintDrawer();drawer.querySelector('button').focus();};
  const status=host.querySelector('.sc-upload-status'), camera=host.querySelector('.sc-camera');
  const retry=host.querySelector('[data-photo=retry]');
  let lastFiles=null;
  const video=camera.querySelector('video'), still=camera.querySelector('img');
  const mobileCamera=document.createElement('input'); mobileCamera.type='file';mobileCamera.accept='image/*';mobileCamera.setAttribute('capture','environment');mobileCamera.hidden=true;host.append(mobileCamera);
  let gallery=false, expanded=false, shownPhoto=null, acceptedPhoto=null, replacing=false;
  let stream=null, shot=null, cameraRequest=0, poll=null, returnFocus=null, pending=false, observedBusy=false;
  /* While a photograph is being analysed the window shows that photograph, the moving magnifying glass and the words, and nothing to press.
     Shown only while an analysis is really under way (pending), never otherwise. */
  const analysis=host.querySelector('.sc-analysis'), analysisImage=analysis.querySelector('img');
  let previewUrl=null;
  function preview(file){if(previewUrl)URL.revokeObjectURL(previewUrl);previewUrl=file?URL.createObjectURL(file):null;if(previewUrl)analysisImage.src=previewUrl;else analysisImage.removeAttribute('src');}
  function showAnalysis(){const on=pending&&!isOpen('uploadRoutingModal')&&!isOpen('ageGate');analysis.hidden=!on;analysisImage.hidden=!previewUrl;host.classList.toggle('sc-analysing',on);}
  function stopCamera(){cameraRequest++;stream?.getTracks().forEach(track=>track.stop());stream=null;video.srcObject=null;camera.hidden=true;shot=null;}
  let closingUpload=null;
  function closeUpload(){
    if(closingUpload)return;
    clearInterval(poll);poll=null;stopCamera();
    const finish=()=>{
      closingUpload=null;host.classList.remove('sc-photo-modal');host.classList.add('sc-photo-inline');
      inlineParent.append(host);panel.setAttribute('role','region');panel.removeAttribute('aria-modal');
      layer.hidden=!gallery;root.inert=false;returnFocus?.focus({preventScroll:true});
    };
    if(host.classList.contains('sc-photo-modal')&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
      closingUpload=layer.animate([{opacity:1},{opacity:0}],{duration:150,easing:'ease-out'});
      closingUpload.finished.then(finish,()=>{});
    }else finish();
  }
  /* options.modal: show the Start Your Creation window on any screen size (an effect was chosen before a photograph). */
  function openUpload(options){
    if(closingUpload){closingUpload.cancel();closingUpload=null;}
    const asWindow=!!(options&&options.modal);
    if(pending&&!asWindow){panel.focus();return;}
    returnFocus=document.activeElement;
    if(!pending){replacing=!!acceptedPhoto;status.textContent='';retry.hidden=true;}
    if(asWindow||matchMedia('(max-width:1023px)').matches){
      host.classList.remove('sc-photo-inline');host.classList.add('sc-photo-modal');document.body.append(host);
      panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
    }
    layer.hidden=false;root.inert=false;panel.focus();
    clearInterval(poll);poll=setInterval(update,200);
  }
  function paintDrawer(){
    drawer.hidden=true;tab.hidden=true;if(!host.classList.contains('sc-photo-modal'))layer.hidden=!gallery;
    const thumbnail=host.querySelector('.sc-inline-thumbnail');thumbnail.hidden=!acceptedPhoto;
    if(acceptedPhoto)thumbnail.src=acceptedPhoto;
    host.querySelector('.sc-drop strong').textContent=acceptedPhoto?'Change Photo':'Upload Photo';
    root.classList.toggle('sc-has-photo-tab',!tab.hidden);
    dock.hidden=tab.hidden;
    
    tab.setAttribute('aria-expanded',String(expanded));
    host.querySelector('.sc-drawer-image').src=acceptedPhoto||'';tab.querySelector('img').src=acceptedPhoto||'';
  }
  function collapse(){expanded=false;paintDrawer();focusGallery();}
  function update(){
    settleNotes();
    const ready=bridge.photoReady(), photo=bridge.photo();
    if(pending && !ready)observedBusy=true;
    if(pending && pendingSince && Date.now()-pendingSince>90000){release('This is taking longer than expected. Please try again.',true);bridge.restorePhoto?.();}
    host.querySelector('.sc-analysis-spinner').hidden=!pending;
    host.querySelectorAll('[data-photo=browse],[data-photo=camera]').forEach(button=>{button.disabled=pending;});
    if(pending && (bridge.uploadFailed?.() || window.LitenUploadTiming?.failed)) {
      const message=bridge.uploadFeedback()||'Photo analysis failed. Please try again.', again=bridge.retryable?bridge.retryable():true;
      bridge.restorePhoto?.();release(message,again);
    }
    if(pending){
      status.textContent=bridge.uploadFeedback?.() || 'Analyzing your photo\u2026';
      panel.setAttribute('aria-busy','true');
    } else panel.removeAttribute('aria-busy');
    if(ready && !window.LitenUploadTiming?.failed && !bridge.uploadFailed?.() && photo && (photo!==acceptedPhoto || (pending && observedBusy))){
      acceptedPhoto=photo;bridge.rememberPhoto?.();pending=false;panel.removeAttribute('aria-busy');const wasOpen=!layer.hidden;
      closeUpload();status.textContent='';if(wasOpen)onAccepted(replacing);
      if(gallery && shownPhoto!==photo){shownPhoto=photo;expanded=true;}
      paintDrawer();
    }
    host.querySelector('.sc-analysis-spinner').hidden=!pending;
    host.querySelectorAll('[data-photo=browse],[data-photo=camera]').forEach(button=>{button.disabled=pending;});
    showAnalysis();
  }
  /* Eligibility notes (the age gate and the wrong-Series note) belong to the series engine. They are only watched here, so the
     window can hand its controls back once the engine has said no. Nothing here accepts a photograph. */
  const AGE_MESSAGE='Choose a different photograph to continue.';
  const SERIES_MESSAGE='Choose another photograph, or take a new one.';
  const isOpen=id=>!!document.getElementById(id)?.classList.contains('is-open');
  let asked=false, gateSeen=false, pendingSince=0, dispatching=false;
  function release(message,canRetry){
    pending=false;observedBusy=false;pendingSince=0;panel.removeAttribute('aria-busy');status.textContent=message;
    retry.hidden=!canRetry;if(!canRetry)lastFiles=null;showAnalysis();
  }
  function settleNotes(){
    const gate=isOpen('ageGate'), asking=isOpen('uploadRoutingModal');
    if(gate && !gateSeen && pending){
      /* Refused: the photograph is gone, and nothing earlier is put back in its place. */
      release(AGE_MESSAGE,false);acceptedPhoto=null;shownPhoto=null;bridge.forgetPhoto?.();
      host.querySelector('.sc-inline-thumbnail').removeAttribute('src');paintDrawer();
      document.getElementById('ageGateGo')?.focus();
    }
    gateSeen=gate;
    if(asking){if(!asked)document.getElementById('uploadRoutingX')?.focus();asked=true;pendingSince=Date.now();return;}
    if(!asked)return;
    asked=false;
    if(pending && window.LitenSubjectGate?.blocked){
      bridge.declinePhoto?.();release(SERIES_MESSAGE,false);
      if(!layer.hidden)panel.focus();
    }
  }
  function submit(files){
    if(pending||!files?.length)return;
    const images=Array.from(files).filter(file=>file && file.size>0 && (!file.type||/^image\//.test(file.type)));
    if(!images.length){status.textContent='Choose an image file to continue.';return;}
    files=images;lastFiles=images;preview(images[0]);if(window.LitenUploadTiming){window.LitenUploadTiming.failed=false;window.LitenUploadTiming.started=performance.now();}retry.hidden=true;pending=true;observedBusy=false;pendingSince=Date.now();clearInterval(poll);poll=setInterval(update,200);status.textContent='Analyzing your photo…';
    dispatching=true;try{bridge.uploadFiles(files);}finally{dispatching=false;}update();}
  function browse(){if(pending)return;clearInterval(poll);poll=setInterval(update,200);const input=bridge.uploadInput();if(input){input.value='';input.click();}else bridge.choosePhoto();}
  async function startCamera(){
    if(pending)return;
    stopCamera();status.textContent='';
    if(matchMedia('(pointer:coarse)').matches){mobileCamera.click();return;}
    if(!navigator.mediaDevices?.getUserMedia){status.textContent='Camera unavailable';return;}
    const request=cameraRequest;
    try{
      const acquired=await navigator.mediaDevices.getUserMedia({video:true,audio:false});
      if(request!==cameraRequest||layer.hidden){acquired.getTracks().forEach(track=>track.stop());return;}
      stream=acquired;video.srcObject=stream;camera.hidden=false;video.hidden=false;still.hidden=true;
      camera.querySelector('[data-photo=capture]').hidden=false;camera.querySelector('[data-photo=retake]').hidden=true;camera.querySelector('[data-photo=use]').hidden=true;
      await video.play();
    }catch(error){stopCamera();status.textContent=error.name==='NotAllowedError'?'Camera permission denied':'Camera unavailable';}
  }
  host.addEventListener('click',async event=>{
    const action=event.target.closest('[data-photo]')?.dataset.photo;
    if(action==='retry'){pending=false;submit(lastFiles);}
    if(action==='browse')browse();
    if(action==='close-upload'){const leave=!acceptedPhoto;closeUpload();if(leave)onExit();}
    if(action==='camera')startCamera();
    if(action==='change')openUpload();
    if(action==='collapse'||action==='explore')collapse();
    if(action==='expand'){expanded=true;paintDrawer();drawer.querySelector('button').focus();}
    if(action==='capture'&&video.videoWidth){
      const canvas=document.createElement('canvas');canvas.width=video.videoWidth;canvas.height=video.videoHeight;canvas.getContext('2d').drawImage(video,0,0);
      shot=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg'));still.src=canvas.toDataURL('image/jpeg');still.hidden=false;video.hidden=true;
      camera.querySelector('[data-photo=capture]').hidden=true;camera.querySelector('[data-photo=retake]').hidden=false;camera.querySelector('[data-photo=use]').hidden=false;
    }
    if(action==='retake'){shot=null;still.hidden=true;video.hidden=false;camera.querySelector('[data-photo=capture]').hidden=false;camera.querySelector('[data-photo=retake]').hidden=true;camera.querySelector('[data-photo=use]').hidden=true;}
    if(action==='use'&&shot){const file=new File([shot],'camera.jpg',{type:'image/jpeg'});stopCamera();submit([file]);}
  });
  mobileCamera.onchange=()=>{submit(mobileCamera.files);mobileCamera.value='';};
  const drop=host.querySelector('.sc-drop');
  drop.ondragover=event=>{event.preventDefault();event.dataTransfer.dropEffect='copy';};
  drop.ondrop=event=>{event.preventDefault();submit(event.dataTransfer.files);};
  bridge.uploadInput()?.addEventListener('change',event=>{
    if(!event.target.files.length)return;
    /* One analysis at a time: a second file chosen while the first is being read is ignored. */
    if(pending && !dispatching){event.stopImmediatePropagation();event.target.value='';return;}
    lastFiles=Array.from(event.target.files);preview(lastFiles[0]);retry.hidden=true;pending=true;observedBusy=false;pendingSince=Date.now();status.textContent='Analyzing your photo…';
    setTimeout(update,0);
  },true);
  drawer.addEventListener('keydown',event=>{if(event.key==='Escape')collapse();});
  panel.addEventListener('keydown',event=>{
    if(!host.classList.contains('sc-photo-modal')||isOpen('ageGate')||isOpen('uploadRoutingModal'))return;
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();const leave=!acceptedPhoto;closeUpload();if(leave)onExit();return;}
    if(event.key==='Tab'){
      const buttons=[...panel.querySelectorAll('button,input,[tabindex]')].filter(el=>!el.disabled&&el.tabIndex>=0&&el.getClientRects().length);
      const i=buttons.indexOf(document.activeElement);
      if(!buttons.length){event.preventDefault();panel.focus();}
      else if(i<0||(!event.shiftKey&&i===buttons.length-1)||(event.shiftKey&&i===0)){event.preventDefault();buttons[event.shiftKey?buttons.length-1:0].focus();}
    }
  });
  let touchY=null;
  drawer.addEventListener('touchstart',event=>{touchY=event.touches[0].clientY;},{passive:true});
  drawer.addEventListener('touchend',event=>{if(innerWidth<768&&touchY!==null&&event.changedTouches[0].clientY-touchY>60)collapse();touchY=null;},{passive:true});
  addEventListener('pagehide',()=>{clearInterval(poll);stopCamera();});
  return {
    openUpload,closeUpload,update,pending:()=>pending,element:host,
    canBrowse(){update();return true;},
    setGallery(value){gallery=value;update();if(value&&acceptedPhoto&&shownPhoto!==acceptedPhoto){shownPhoto=acceptedPhoto;expanded=true;}paintDrawer();},
    start(){update();}
  };
};

