import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {JSDOM} from 'jsdom';
const source=fs.readFileSync('public/gift-wizard/wizard.next.ts','utf8');
const tree=ts.createSourceFile('wizard.ts',source,ts.ScriptTarget.Latest,true);
const names=['matchesSelectedEffect','craftingImage','renderMobileProgress','craftProduct','selectedGeneration','versionGroup','exploreVersions','renderProductGeneration','renderCompositionAcceptance','acceptProductGeneration','renderPivotEffects','giftSiloIcon'];
const code=tree.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.includes(n.name!.text)).map(n=>n.getText(tree)).join('\n');
function setup(initial=1){
 const dom=new JSDOM('<div class="center"><div id="screen"></div></div><aside id="right"></aside><div id="filters"></div><button id="back"></button>',{url:'https://test.invalid'});
 const document=dom.window.document,requests:any[]=[],keys=new Map<string,any>(),storage=new Map<string,string>();
 const s:any={flow:'generations',entrance:'photo',generations:{effectId:'jade',items:[],allowance:{freeRemaining:6,freeTotal:6,next:'free'},versions:{enabled:true,max:6,groups:[]}}};
 const ready=(id:string)=>({generationId:id,effectId:'jade',productId:'mug:11oz',geometryKey:'a2405',status:'ready',url:'https://test.invalid/watermarked-large-'+id,selectionUrl:'https://test.invalid/watermarked-small-'+id,sha256:id,version:s.generations.items.length+1});
 function sync(){const items=s.generations.items.filter((g:any)=>g.status!=='failed');s.generations.versions.groups=[{geometryKey:'a2405',productId:'mug:11oz',effectId:'jade',used:items.length,remaining:6-items.length,generationIds:items.map((g:any)=>g.generationId)}];s.generations.allowance.freeRemaining=6-items.length}
 for(let i=0;i<initial;i++)s.generations.items.push(ready('g'+(i+1)));sync();
 const p={id:'mug',label:'Mug'},o={size:'11oz',retailCents:1999};
 const c:any={view:'generation',Error,photoDraft:null,fixtureSeries:"portraits",sourceURL:"",effectPhoto:()=>"<img>",changeGenerationSelection:()=>{},document,window:dom.window,live:{id:'project',session:s,accept(v:any){this.session=v},api:{}},selectedGenerationId:initial?'g1':'',journeyDemo:false,busy:false,productGenerationPending:false,studioState:{productId:'mug',size:'11oz',copies:1},session:{lines:[],effectIds:['jade']},editId:null,crypto:{randomUUID:()=>`key-${storage.size}-${requests.length}-${Math.random()}`},localStorage:{getItem:(k:string)=>storage.get(k)||null,setItem:(k:string,v:string)=>storage.set(k,v),removeItem:(k:string)=>storage.delete(k)},GiftApiError:class extends Error{},setTimeout:(fn:any)=>{fn();return 1},ownedStudio:()=>s.entrance==='collection',selectedProduct:()=>({p,o}),selectedMugOption:()=>({composition:'panorama',geometryKey:'a2405'}),matchesMugComposition:()=>true,productIntentKey:()=> 'project:jade:mug',applyServer:()=>{},render:()=>{},scheduleProductGenerationRead:()=>{},error:(e:string)=>{c.failure=e},go:(v:string)=>{c.view=v},pivotRail:()=>{},generationPicture:(g:any)=>'<img src="'+g.url+'">',generationDetails:()=>'<p>Mug $19.99</p>',generationPreviewReady:()=>true,selectedFinish:()=>undefined,esc:String,photo:(url:string,label:string)=>'<img src="'+url+'" alt="'+label+'">',secondary:(id:string,label:string)=>'<button id="'+id+'">'+label+'</button>',$:(id:string)=>document.getElementById(id),primary:(label:string,fn:any,disabled=false)=>{document.getElementById('right')!.insertAdjacentHTML('beforeend','<button id="primary">'+label+'</button>');const b=document.getElementById('primary') as HTMLButtonElement;b.disabled=disabled;b.onclick=fn},serverAction:async(fn:any,v:string)=>{if(c.busy)return;c.busy=true;try{await fn();c.view=v}finally{c.busy=false}},renderOwnedProductReview:()=>{c.ownedReview=true},effectFocus:'jade',silo:'first',effects:()=>[{id:'jade',category:'first',label:'Jade'}],registry:()=>({silos:[{id:'first',label:'First'}]}),effectPalette:()=>'<div class="palette"><button data-effect="jade">Jade</button></div>'};
 c.live.api.generateProduct=async(_id:string,body:any)=>{requests.push(body);if(c.failNext){c.failNext=false;throw Error('network_failure')}let g=keys.get(body.idempotencyKey);if(!g){assert(s.generations.items.length<6);g=ready('g'+(s.generations.items.length+1));keys.set(body.idempotencyKey,g);s.generations.items.push(g);sync()}if(c.loseResponse){c.loseResponse=false;throw Error('network_failure')}return {generation:g,session:s}};
 c.live.api.chooseEffect=async()=>{requests.push({effect:true});return s};
 c.live.api.addGenerationToCart=async(_id:string,gid:string,body:any)=>{requests.push({gid,...body});c.session.lines=[{id:'line',productId:'mug',size:'11oz',generationId:gid}];return {session:s}};
 c.mobileGift=()=>false;c.mobileLayout={matches:false};vm.createContext(c);vm.runInContext(ts.transpileModule(code,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,c);
 return {c,s,requests,storage,document,dom};
}
test('effect selection does not generate; an explicit product request generates exactly one panorama',async()=>{
 const {c,requests,s,document,dom}=setup(0);c.renderPivotEffects();document.querySelector<HTMLButtonElement>('[data-effect]')!.click();assert.equal(requests.length,0);document.getElementById('primary')!.click();await new Promise(r=>setImmediate(r));assert.deepEqual(requests,[{effect:true}]);requests.length=0;
 await c.craftProduct();assert.equal(requests.length,1);assert.equal(requests[0].mode,'reuse_or_generate');assert.equal(requests[0].composition,'panorama');assert.equal(s.generations.items.length,1);await c.craftProduct();assert.equal(requests.length,1);dom.window.close();
});
test('explicit clicks create one each up to six, double click and switching do not generate',async()=>{
 const {c,requests,s,document,dom}=setup();c.renderProductGeneration();assert.equal(requests.length,0);
 await Promise.all([c.exploreVersions(),c.exploreVersions()]);assert.equal(requests.length,1);
 for(let n=0;n<4;n++)await c.exploreVersions();assert.equal(s.generations.items.length,6);assert.equal(requests.length,5);
 c.renderProductGeneration();assert.equal((document.getElementById('explore-versions') as HTMLButtonElement).disabled,true);
 assert.equal(document.querySelectorAll('[data-generation]').length,6);document.querySelector<HTMLButtonElement>('[data-generation="g2"]')!.click();assert.equal(c.selectedGenerationId,'g2');await c.exploreVersions();assert.equal(requests.length,5);dom.window.close();
});

test('lost response reuses its key and preserves delivered versions without a fourth generation',async()=>{
 const {c,requests,s,dom}=setup();c.loseResponse=true;await c.exploreVersions();assert.equal(s.generations.items.length,2);assert.equal(c.selectedGenerationId,'g1');assert.equal(c.failure,'network_failure');await c.exploreVersions();assert.equal(requests[0].idempotencyKey,requests[1].idempotencyKey);assert.equal(s.generations.items.length,2);assert.equal(requests.length,2);dom.window.close();
});
test('partial completion retries only the failed request and keeps the first successful variation',async()=>{
 const {c,requests,s,dom}=setup();const generate=c.live.api.generateProduct;let n=0;c.live.api.generateProduct=async(...args:any[])=>{if(++n===2)c.failNext=true;return generate(...args)};await c.exploreVersions();assert.equal(s.generations.items.length,2);await c.exploreVersions();await c.exploreVersions();assert.equal(requests[1].idempotencyKey,requests[2].idempotencyKey);assert.equal(s.generations.items.length,3);dom.window.close();
});
test('with two versions the action requests only one; Collection has no variations',async()=>{
 const {c,requests,s,document,dom}=setup(2);await c.exploreVersions();assert.equal(requests.length,1);s.entrance='collection';c.renderProductGeneration();assert(c.ownedReview);await c.exploreVersions();assert.equal(requests.length,1);dom.window.close();
});
test('one approval action uses add-to-cart once, and switching replaces the same cart line',async()=>{
 const {c,requests,document,dom}=setup(3);c.selectedGenerationId='g2';c.renderProductGeneration();assert.equal(document.getElementById('primary')!.textContent,'Approve & Add to Cart');await Promise.all([c.acceptProductGeneration(),c.acceptProductGeneration()]);assert.equal(requests.length,1);assert.equal(requests[0].gid,'g2');assert.equal(c.view,'cart');c.selectedGenerationId='g3';await c.acceptProductGeneration();assert.equal(c.session.lines.length,1);assert.equal(c.session.lines[0].generationId,'g3');c.renderCompositionAcceptance();assert.equal(c.view,'generation');assert.equal(document.getElementById('primary')!.textContent,'Approve & Add to Cart');dom.window.close();
});

test('202 variation waits for its result before requesting the next version',async()=>{
 const {c,requests,s,dom}=setup();const generate=c.live.api.generateProduct;let restores=0;
 c.live.api.generateProduct=async(...args:any[])=>{const result=await generate(...args);result.generation.status='generating';return result};
 c.live.api.restore=async()=>{restores++;const pending=s.generations.items.find((g:any)=>g.status==='generating');assert(pending);pending.status='ready';return s};
 await c.exploreVersions();assert.equal(requests.length,1);assert.equal(restores,1);assert.equal(s.generations.items.length,2);assert(s.generations.items.every((g:any)=>g.status==='ready'));dom.window.close();
});

test('mug review passes the backend protected panorama to the existing renderer unchanged',async()=>{
 const names=['serverGenerationPicture','generationPreviewKey','beautyCacheKey'];
 const fns=tree.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.includes(n.name!.text)).map(n=>n.getText(tree)).join('\n');
 const g={generationId:'g',sha256:'hash'},p={id:'mug',label:'Mug'},o={size:'11oz',sku:'GLOBAL-MUG-W',label:'11oz'};
 const input={generationId:'g',sha256:'hash',kind:'mug_full_wrap_view',url:'https://test.invalid/protected-panorama',urlExpiresAt:'2099-01-01',width:1335,height:555,aspect:1335/555,placement:{layout:'mug_panorama_21x9',pictureCenterFileX:2069,rollPx:734,viewRectPx:{x:0,y:0,w:1335,h:555}}};
 const value={status:'ready',sku:o.sku,urlExpiresAt:'2099-01-01',beautyInput:input,beauty:{sceneId:'mug',input:{kind:input.kind}}};
 const calls:any[]=[];const context:any={Date,GiftApiError:Error,live:{id:'project',session:{artworkPreviewId:'anchor'},api:{productPreview:async(...args:any[])=>{calls.push(args);return value}}},selectedFinish:()=>undefined,completedGenerationPictures:new Map(),productPreviews:new Map(),scenePictures:new Map(),mugPictures:new Map(),sceneFailures:new Set(),scenePending:new Set(),beautySource:()=>'/existing-mug-photo',isMugSingleLayout:()=>false,mugBeautyViews:async(url:string,maxEdge:number)=>{calls.push({url,maxEdge});return {front:'front',back:'back',wrap:'panorama'}},mugReview:(views:any)=>JSON.stringify(views),view:'generation',render:()=>{},photo:(url:string)=>url,esc:String};
 vm.createContext(context);vm.runInContext(ts.transpileModule(fns,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 context.serverGenerationPicture(g,p,o);await new Promise(r=>setImmediate(r));context.serverGenerationPicture(g,p,o);await new Promise(r=>setImmediate(r));assert.equal(context.serverGenerationPicture(g,p,o),JSON.stringify({front:'front',back:'back',wrap:'panorama'}));assert.equal(calls[0][4],'g');assert.deepEqual(calls[1],{url:input.url,maxEdge:1200});assert.equal(input.placement.rollPx,734);
});


test('mobile progress goes from the shared review to checkout without a second approval step',()=>{
 const {c,s,document,dom}=setup();document.body.insertAdjacentHTML('afterbegin','<ol class="progress">'+['Upload Photo','Choose One Effect','Choose Gift','Gift Details','Personalized Review','Checkout'].map(x=>'<li>'+x+'</li>').join('')+'</ol>');
 c.pivotMode=true;c.view='products';c.stage=()=>3;c.purchased=()=>false;c.favorite=()=>true;s.order={state:'none'};c.session.source={};c.session.batches=[];c.session.lines=[{id:'line'}];c.renderMobileProgress();
 const steps=document.querySelectorAll<HTMLButtonElement>('[data-step]');assert.equal(steps.length,6);steps[5].click();assert.equal(c.view,'checkout');dom.window.close();
});

test('Gift mug display output is capped at 1200 without enlarging, while existing callers keep their dimensions',async()=>{
 const js=fs.readFileSync('public/gift-wizard/mug-beauty.next.js','utf8'),ast=ts.createSourceFile('mug.js',js,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 const output=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='output')!.getText(ast);
 const c:any={ImageData:class{constructor(..._args:any[]){}},URL:{createObjectURL:(blob:any)=>blob.width+'x'+blob.height},document:{createElement:()=>{const canvas:any={width:0,height:0,getContext:()=>({putImageData(){},drawImage(){}}),toBlob:(fn:any)=>fn(canvas)};return canvas}}};c.mobileGift=()=>false;c.mobileLayout={matches:false};vm.createContext(c);vm.runInContext(output,c);
 assert.equal(await c.output(new Uint8ClampedArray(),2048,2048,1200),'1200x1200');assert.equal(await c.output(new Uint8ClampedArray(),1335,555,1200),'1200x499');assert.equal(await c.output(new Uint8ClampedArray(),640,320,1200),'640x320');assert.equal(await c.output(new Uint8ClampedArray(),2048,2048),'2048x2048');
});


test('all review selection actions stay disabled through a pending generation',()=>{
 const {c,s,document,dom}=setup();s.generations.items[0].status='generating';c.view='generation';c.renderProductGeneration();
 assert.equal((document.getElementById('change-generation') as HTMLButtonElement).disabled,true);
 assert.equal((document.getElementById('back') as HTMLButtonElement).disabled,true);
 assert.equal((document.getElementById('primary') as HTMLButtonElement).disabled,true);
 dom.window.close();
});
test('photographic mug review uses server composites and protected wrap without client recomposition',async()=>{
 const names=['serverGenerationPicture','generationPreviewKey','beautyCacheKey'];
 const fns=tree.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.includes(n.name!.text)).map(n=>n.getText(tree)).join('\n');
 const g={generationId:'g',sha256:'hash'},p={id:'mug',label:'Mug'},o={size:'11oz',sku:'GLOBAL-MUG-W',label:'11oz'};
 const input={generationId:'g',sha256:'hash',kind:'mug_full_wrap_view',url:'https://test.invalid/protected-panorama',urlExpiresAt:'2099-01-01',width:1335,height:555,aspect:1335/555,placement:{layout:'mug_panorama_21x9',pictureCenterFileX:2069,rollPx:734,viewRectPx:{x:0,y:0,w:1335,h:555}}};
 const value={status:'ready',sku:o.sku,urlExpiresAt:'2099-01-01',beautyInput:input,beauty:{sceneId:'mug',input:{kind:input.kind}},mugViews:{front:'photo-front',back:'photo-handle',watermarked:false}};
 const calls:any[]=[];const context:any={Date,GiftApiError:Error,live:{id:'project',session:{artworkPreviewId:'anchor'},api:{productPreview:async(...args:any[])=>{calls.push(args);return value}}},selectedFinish:()=>undefined,completedGenerationPictures:new Map(),productPreviews:new Map(),scenePictures:new Map(),mugPictures:new Map(),sceneFailures:new Set(),scenePending:new Set(),beautySource:()=>'/existing-mug-photo',isMugSingleLayout:()=>false,mugBeautyViews:async(url:string,maxEdge:number)=>{calls.push({url,maxEdge});return {front:'front',back:'back',wrap:'panorama'}},mugReview:(views:any)=>JSON.stringify(views),view:'generation',render:()=>{},photo:(url:string)=>url,esc:String};
 vm.createContext(context);vm.runInContext(ts.transpileModule(fns,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 context.serverGenerationPicture(g,p,o);await new Promise(r=>setImmediate(r));context.serverGenerationPicture(g,p,o);await new Promise(r=>setImmediate(r));assert.equal(context.serverGenerationPicture(g,p,o),JSON.stringify({front:'photo-front',back:'photo-handle',wrap:input.url,approved:true}));assert.equal(calls[0][4],'g');assert.equal(calls.length,1);assert.equal(input.placement.rollPx,734);
});
