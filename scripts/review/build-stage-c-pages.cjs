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
      renderShape:function(){renderAspects();},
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
    head: '<script src="/simplified/discovery-config.next.js"></script>' + newline + '<link rel="stylesheet" href="/simplified/discovery.next.css">' + newline,
    bridge: groupBridge.replace(/\n/g, newline),
    tail: '<script>window.LitenDiscoverySeries=' + JSON.stringify(series) + ';</script>' + newline +
      (series === 'groups' ? '' : '<script src="/simplified/studio-bridge.next.js"></script>' + newline) +
      '<script src="/simplified/world-assets.next.js"></script>' + newline +
      '<script src="/simplified/discovery.next.js"></script>' + newline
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
  return output.replace('</body>', insert.tail + '</body>');
}
if (require.main === module) for (const [series, source, destination] of pages) {
  const input = fs.readFileSync(path.join(root, 'public', source), 'utf8');
  const output = generate(series, input);
  fs.writeFileSync(path.join(root, 'public', destination), output);
  console.log(series + ': ' + input.split('\n').length + ' -> ' + output.split('\n').length + ' lines');
}
module.exports = { pages, generate, additions };
