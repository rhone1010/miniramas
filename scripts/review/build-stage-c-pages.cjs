/* Preserve live engines verbatim. Generate NEW isolated review pages, never .next
   files owned by another task. Test removes these exact additions and byte-compares. */
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const pages = [
  ['portraits', 'discovery-consolidated-draft.html', 'portraits-simplified.next.html'],
  ['pets', 'pets.html', 'pets-simplified.next.html'],
  ['groups', 'groups.html', 'groups-simplified.next.html']
];
const groupBridge = `  /* Stage C adapter: original source, registry and selection operations. */
  if (window.LitenDiscoveryConfig && window.LitenDiscoveryConfig.mode === 'simplified') {
    window.LitenDiscoveryBridge = {
      registry:R,
      openGallery:function(silo){showGroupsDiscovery();showGroupsSilo(silo);},
      returnToGallery:function(silo){hideAspect();showGroupsDiscovery();showGroupsSilo(silo);},
      continueGallery:function(){showAspect();},
      uploadInput:function(){return srcFile;},
      uploadFiles:function(files){if(!ME){pickSource();return;}onSourceFiles(files);},
      photoReady:function(){return !!SRC.dataUrl && !!SRC.analyze && SRC.analyze.subject_count>0 && !(SRC.gate && SRC.gate.status==='nothing_to_craft') && !document.getElementById('ageGate')?.classList.contains('is-open');},
      uploadFeedback:function(){if(!curSay||!SRC.analyze)return '';var copy=curSay.cloneNode(true);copy.querySelectorAll('.sign').forEach(function(el){el.remove();});return copy.textContent;},
      renderShape:function(){renderAspects();},
      craft:function(){
        saveResume();if(!ME){PENDING_CRAFT=true;openSignin();return;}
        var nativeNotice=groupsNotice,lastNotice='';
        groupsNotice=function(){nativeNotice.apply(null,arguments);lastNotice=tbcGoSub.textContent;};
        return window.__runAll().finally(function(){
          groupsNotice=nativeNotice;
          if(lastNotice)tbcGoSub.textContent=lastNotice;
        });
      },
      busy:function(){return BUSY || BETA_STUDIO_PENDING;},
      craftControl:function(){return tbcGo;},
      persist:saveResume,
      shapeChosen:function(){return ASPECT_FORCED && groupsShapeAllowed(SRC.subjectCount,ASPECT) && ASPECT;},
      photo:function(){return SRC.dataUrl;},
      selected:function(){return QUEUE.map(function(q){return q.effectId;});},
      preview:previewFor,
      choosePhoto:pickSource,
      select:function(id){
        var effect=R.byId(id);
        if(!effect || !craftable(effect)) return false;
        if(!hasSource()){pickSource();return false;}
        if(QUEUE.length===1 && QUEUE[0].effectId===id) return true;
        QUEUE.slice().forEach(function(q){removeFromQueue(q.siloId,q.effectId);});
        var selected=addToQueue(effect.category,id);
        if(selected) saveResume();
        return selected;
      }
    };
  }
`;
function additions(series, newline) {
  return {
    head: '<script src="/simplified/upload-timing.next.js"></script>' + newline + '<script src="/simplified/discovery-config.next.js"></script>' + newline + '<link rel="stylesheet" href="/simplified/discovery.next.css">' + newline + '<link rel="stylesheet" href="/simplified/photo-ui.next.css">' + newline + '<link rel="stylesheet" href="/simplified/native-gallery.next.css">' + newline,
    bridge: groupBridge.replace(/\n/g, newline),
    tail: '<script src="/simplified/entry-links.next.js"></script>' + newline + '<script>window.LitenDiscoverySeries=' + JSON.stringify(series) + ';</script>' + newline +
      (series === 'groups' ? '' : '<script src="/simplified/studio-bridge.next.js"></script>' + newline) +
      '<script src="/simplified/world-assets.next.js"></script>' + newline +
      '<script src="/simplified/photo-ui.next.js"></script>' + newline +
      '<script src="/simplified/discovery.next.js"></script>' + newline + '<script src="/simplified/native-gallery.next.js"></script>' + newline
  };
}
function generate(series, source) {
  const newline = source.includes('\r\n') ? '\r\n' : '\n';
  const insert = additions(series, newline);
  let output = source.replace('</head>', insert.head + '</head>');
  if (series === 'groups') {
    if (!output.includes('  window.PhoneGroupsState=function')) throw new Error('Groups bridge anchor missing');
    output = output.replace('  window.PhoneGroupsState=function', insert.bridge + '  window.PhoneGroupsState=function');
  }
  // Only isolated copies return from delivery to the same Simplified series.
  output = output.replace(/sessionStorage.setItem\('liten_collection_return', '[^']+'\)/g,
    "sessionStorage.setItem('liten_collection_return', '/" + series + "-simplified.next.html')");
  output = output.replaceAll('/collection?from=', '/collection-simplified.next.html?from=');
  if (series !== 'groups') {
    output = output.replace('aspect: (typeof ASPECT', 'aspectForced: !!ASPECT_FORCED, aspect: (typeof ASPECT');
    output = output.replace("if (core.aspect && typeof ASPECT !== 'undefined') ASPECT = core.aspect;",
      "if (core.aspect && typeof ASPECT !== 'undefined') { ASPECT = core.aspect; ASPECT_FORCED = !!core.aspectForced; }");
  }
  return output.replace('</body>', insert.tail + '</body>');
}
function generateCollection(source) {
  return source.replaceAll("'/collection'", "'/collection-simplified.next.html'")
    .replaceAll('/collection?from=', '/collection-simplified.next.html?from=')
    .replaceAll("'/discovery'", "'/portraits-simplified.next.html'")
    .replaceAll("'/pets/discovery'", "'/pets-simplified.next.html'")
    .replaceAll("'/groups'", "'/groups-simplified.next.html'");
}
if (require.main === module) for (const [series, source, destination] of pages) {
  const input = fs.readFileSync(path.join(root, 'public', source), 'utf8');
  const output = generate(series, input);
  fs.writeFileSync(path.join(root, 'public', destination), output);
  console.log(series + ': ' + input.split('\n').length + ' -> ' + output.split('\n').length + ' lines');
}
if (require.main === module) fs.writeFileSync(path.join(root, 'public/collection-simplified.next.html'),
  generateCollection(fs.readFileSync(path.join(root, 'public/pets.html'), 'utf8')));
module.exports = { pages, generate, additions, generateCollection };
