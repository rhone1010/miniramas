const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const source=fs.readFileSync('public/mobile-ux.next.js','utf8').split('/* Mobile composition only:')[0];
const context={};vm.runInNewContext(source,context);
for(const file of ['discovery-consolidated-draft.html','pets.html','groups.html']){
 const html=fs.readFileSync('public/'+file,'utf8');
 const sizes=JSON.parse(html.match(/var VALID_SIZES = (\[[^;]+\]);/)[1]);
 test(file+' guidance follows existing selection sizes',()=>{
  for(let n=0;n<=Math.max(...sizes);n++){
   const g=context.creationSelectionGuidance(n,sizes);
   assert.equal(g.valid,sizes.includes(n));
   if(sizes.includes(n)){assert.equal(g.label,'Continue ('+n+')');assert.equal(g.message,'');}
   else {const next=sizes.find(v=>v>n);assert.equal(g.label,'Select '+(next-n)+' More');assert.ok(g.message.includes('continue with '+next));}
  }
  assert.equal(context.creationSelectionGuidance(3,sizes).message,'Choose 1 more to continue with 4, or remove 2 to continue with 1.');
 });
}
