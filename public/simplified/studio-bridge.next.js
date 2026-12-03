/* Presentation adapter over the existing Portraits/Pets engine. No generation,
   eligibility, source-photo, entitlement or payment implementation lives here. */
(() => {
  if (window.LitenDiscoveryConfig?.mode !== 'simplified') return;
  const registry = window.EFFECT_REGISTRY;
  let acceptedSource = null;
  window.LitenDiscoveryBridge = {
    registry,
    rememberPhoto() {
      acceptedSource={photo:uploadedPhotoDataUrl,b64:SRC_B64,mime:SRC_MIME,analysis:ANALYZE_RESULT,
        subject:SUBJECT,detected:SUBJECT_DETECTED,forced:SUBJECT_FORCED,aspect:ASPECT,aspectForced:ASPECT_FORCED,
        session:SESSION_ID,asset:SOURCE_ASSET_ID,routing:LitenSubjectGate.routing,skipRedirect:LitenSubjectGate.skipRedirect};
    },
    restorePhoto() {
      if(LitenSubjectGate.pending || LitenSubjectGate.blocked || document.getElementById('ageGate')?.classList.contains('is-open'))return;
      if(!acceptedSource){setUploadState('error',UPLOAD_ERROR || 'Photo analysis failed. Please try again.');return;}
      const held=acceptedSource;
      uploadedPhotoDataUrl=held.photo;SRC_B64=held.b64;SRC_MIME=held.mime;ANALYZE_RESULT=held.analysis;
      SUBJECT=held.subject;SUBJECT_DETECTED=held.detected;SUBJECT_FORCED=held.forced;
      ASPECT=held.aspect;ASPECT_FORCED=held.aspectForced;SESSION_ID=held.session;SOURCE_ASSET_ID=held.asset;
      SRC.b64=held.b64;SRC.dataUrl=held.photo;LitenSubjectGate.routing=held.routing;LitenSubjectGate.skipRedirect=held.skipRedirect;
      holdActiveSource(held.photo,held.analysis);setUploadState('ready');
    },
    forgetPhoto() { acceptedSource = null; },
    /* The customer closed the engine's wrong-Series note. The declined photograph is dropped; an earlier accepted one comes back. */
    declinePhoto() {
      LitenSubjectGate.reset();
      if (acceptedSource) { this.restorePhoto(); return; }
      uploadedPhotoDataUrl = null; SRC_B64 = null; ANALYZE_RESULT = null; SRC.b64 = null; SRC.dataUrl = null;
      if (typeof clearActiveSource === 'function') clearActiveSource();
      setUploadState('idle');
    },
    uploadInput: () => photoFileInput,
    uploadFiles(files) {
      const transfer = new DataTransfer(); for (const file of files) transfer.items.add(file);
      photoFileInput.files = transfer.files; photoFileInput.dispatchEvent(new Event('change', {bubbles:true}));
    },
    photoReady: () => !!uploadedPhotoDataUrl && UPLOAD_STATE === 'ready' && !LitenSubjectGate.pending && !LitenSubjectGate.blocked && !!SRC_B64,
    uploadFeedback: () => UPLOAD_ERROR || document.querySelector('.up-state')?.textContent || '',
    uploadFailed: () => UPLOAD_STATE === 'error',
    renderShape: () => { renderAspects(); renderAspectRail(); },
    returnToGallery: () => hideAspect(),
    craft: () => { saveResume(); return startCheckout(); },
    busy: () => !!document.getElementById('btnCraft')?.disabled,
    craftControl: () => document.getElementById('btnCraft'),
    persist: () => saveResume(),
    shapeChosen: () => ASPECT_FORCED && ASPECT,
    photo: () => uploadedPhotoDataUrl,
    selected: () => SELECTED.map(item => registry.tileOf?.(item.baseId || item.key) || item.baseId || item.key),
    preview(id, large = false) {
      const source = previewUrlFor(id, SUBJECT);
      if (!large || !source || !window.PREVIEWS?.effects?.[id]) return source;
      const filename = source.slice(source.lastIndexOf('/') + 1);
      const retina = filename.replace(/(\.[^.]+)$/, '@2x$1');
      return PREVIEWS.effects[id].all?.includes(retina)
        ? source.slice(0, source.lastIndexOf('/') + 1) + retina : source;
    },
    choosePhoto: () => document.querySelector('.photo-stamp')?.click(),
    select(id) {
      const effect = registry.byId(id);
      if (!effect || effect.body !== 'live' || registry.isVariant(id)) return false;
      if (!uploadedPhotoDataUrl) { this.choosePhoto(); return false; }
      const key = resolveEffectId(id, SUBJECT);
      if (SELECTED.length === 1 && SELECTED[0].key === key) return true;
      // Use the existing selection operation; preserve its sync and validation.
      FILL_MODE = false;
      SELECTED.slice().forEach(item => {
        toggleSelect(item.key, item.name, item.siloName, document.createElement('span'), null);
      });
      const card = document.createElement('div'); card.dataset.baseId = id;
      const silo = registry.silos.find(item => item.id === effect.category);
      toggleSelect(key, effect.label, silo?.label || silo?.name || effect.category,
        document.createElement('span'), card);
      return SELECTED.some(item => item.key === key);
    }
  };
})();
