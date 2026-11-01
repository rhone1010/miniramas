import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {JSDOM} from 'jsdom';
const source=fs.readFileSync('public/gift-wizard/wizard.next.ts','utf8');
const tree=ts.createSourceFile('wizard.ts',source,ts.ScriptTarget.Latest,true);
function functions(names:string[]){return ts.transpileModule(tree.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.includes(n.name!.text)).map(n=>n.getText(tree)).join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText}

test('centered panorama full-wrap retains every pixel; legacy view unrolling remains distinct',async()=>{
 const text=fs.readFileSync('public/gift-wizard/mug-beauty.next.js','utf8');
 const ast=ts.createSourceFile('mug.js',text,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
 const fn=ast.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='mugBeautyViews')!.getText(ast).replace('export ','').replace('import.meta.url',"'https://test.invalid/mug.js'");
 const w=267,h=111,data=new Uint8ClampedArray(w*h*4);for(let i=0;i<data.length;i++)data[i]=(i*13+Math.floor(i/4))%251;
 const surfaces:any[]=[];
 const c:any={URL,JSON,Math,Uint8ClampedArray,cache:new Map(),MUG:{wrap:{w:2670,h:1110},faceCentersX:[598,2069],mockupFaceCenterX:2069},pixels:async(url:any)=>String(url)==='art'?{width:w,height:h,data}:{width:1,height:1,data:new Uint8ClampedArray(4)},fetch:async()=>({ok:true,json:async()=>({})}),mugSurface:(params:any)=>{surfaces.push(params);return new Uint8ClampedArray(4)},output:async(d:any)=>Array.from(d)};
 vm.createContext(c);vm.runInContext(fn,c);
 const centered=await c.mugBeautyViews('art',1200,{layout:'mug_panorama_21x9_centered'});
 assert.deepEqual(centered.wrap,Array.from(data));
 assert.equal(surfaces[0].centerX,2069/2670);assert.equal(surfaces[1].centerX,598/2670);
 assert.equal(surfaces[0].repeatWrap,false);assert.equal(surfaces[1].repeatWrap,false);
 const legacy=await c.mugBeautyViews('art',1200,{layout:'mug_panorama_21x9'});
 assert.equal(surfaces[2].centerX,.5);assert.equal(surfaces[3].centerX,.5+(598-2069)/2670);
 assert.equal(surfaces[2].repeatWrap,true);assert.equal(surfaces[3].repeatWrap,true);
 assert.notDeepEqual(legacy.wrap,centered.wrap);assert.equal(legacy.wrap.length,centered.wrap.length);
});

test('cart advances after authoritative approval even while optional mockups remain pending',async()=>{
 const frames:any[]=[];let accept:(x:any)=>void=()=>{};
 const c:any={live:{accept:()=>{}},busy:false,serverMutation:0,view:'generation',pivotMode:true,session:{batches:[]},applyServer:()=>{},loadMockups:()=>new Promise(()=>{}),render:()=>frames.push([c.view,c.busy]),GiftApiError:class extends Error{},error:()=>{throw Error('unexpected failure')}};
 vm.createContext(c);vm.runInContext(functions(['serverAction']),c);
 const request=c.serverAction(()=>new Promise(r=>{accept=r}),'cart');
 assert.deepEqual(frames,[['generation',true]]);assert.equal(c.view,'generation');
 accept({});await request;assert.equal(c.view,'cart');assert.equal(c.busy,false);assert.deepEqual(frames.at(-1),['cart',false]);
});

test('receipt uses verified order totals and address, escapes data, and does not add another approval',()=>{
 const dom=new JSDOM('<ol class="progress"></ol><main id="workspace"><aside id="left"></aside><div id="screen"></div><aside id="right"></aside></main>');
 const document=dom.window.document,c:any={document,innerHeight:1080,session:{lines:[]},products:[],setPivotProgress:()=>{},esc:(s:any)=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;'),money:(n:number)=>'$'+(n/100).toFixed(2),$:(id:string)=>document.getElementById(id),location:{},sessionStorage:{}};
 vm.createContext(c);vm.runInContext(functions(['renderReceipt']),c);
 c.renderReceipt({order:{orderId:'order-1',state:'approved',totalCents:2662,receipt:{paidAt:'2026-10-30T12:00:00Z',shippingAddress:{name:'<script> Example',line1:'Test address',city:'Test city',countryCode:'US'},shippingMethod:'Standard',shippingCents:663,items:[{copies:1,retailCents:1999,sku:'mug'}]}}});
 assert(document.body.classList.contains('gift-receipt'));assert.equal(document.querySelectorAll('script').length,0);
 assert.match(document.body.textContent!,/Test address/);assert.match(document.body.textContent!,/\$26.62/);assert.match(document.body.textContent!,/\$19.99/);assert.doesNotMatch(document.body.textContent!,/Review Your Gifts|After final approval|4242/);dom.window.close();
});


test('switching product never paints the previous product while the new request is pending',()=>{
 const old={effectId:'same',generationId:'print',productId:'fine_art:12x18',status:'ready',url:'print'};
 const mug={effectId:'same',generationId:'mug',productId:'mug:11oz',status:'generating'};
 const c:any={journeyDemo:false,view:'generation',productGenerationPending:false,selectedGenerationId:'print',studioState:{productId:'mug',size:'11oz'},matchesMugComposition:()=>true,live:{session:{generations:{effectId:'same',items:[old]}}}};
 vm.createContext(c);vm.runInContext(functions(['matchesSelectedEffect','selectedGeneration','craftingImage']),c);
 assert.equal(c.selectedGeneration(),undefined);
 c.productGenerationPending=true;assert.equal(c.craftingImage(),true);assert.equal(c.selectedGeneration(),undefined);
 c.live.session.generations.items.push(mug);c.productGenerationPending=false;
 assert.equal(c.selectedGeneration(),mug);assert.equal(c.craftingImage(),true);
 mug.status='ready';assert.equal(c.craftingImage(),false);
});

test('crafting locks photo, effect, product and Back controls together',()=>{
 const dom=new JSDOM('<aside id="left"><h1></h1><button id="back"></button></aside><div id="right"></div>');
 const c:any={document:dom.window.document,$:(id:string)=>dom.window.document.getElementById(id),view:'generation',busy:false,craftingImage:()=>true,ownedStudio:()=>false,sourceURL:'photo',layoutReview:false,startOverGift:()=>{},requestAnimationFrame:()=>{},fitStage:()=>{},params:new URLSearchParams()};
 vm.createContext(c);vm.runInContext(functions(['sharedStageLayout']),c);c.sharedStageLayout();
 assert.equal((c.$('pivot-start') as HTMLButtonElement).disabled,true);
 assert.equal((c.$('change-effect') as HTMLButtonElement).disabled,true);
 dom.window.close();
});

test('standalone account contains existing cards and no Portraits workshop',()=>{
 const html=fs.readFileSync('public/account.next.html','utf8');
 assert.match(html,/acCardPurchases/);assert.match(html,/acCardActivity/);
 assert.doesNotMatch(html,/id="curator"|id="mycoll"|Back to the workshop|openMyCollection|onAuthButton/);
 assert.match(html,/url.origin===location.origin/);
 assert.match(fs.readFileSync('middleware.ts','utf8'),/'\/account': '\/account.next.html'/);
});

test('centered mockup stops at artwork edges without repeating; legacy sampling stays periodic',()=>{
 const source=fs.readFileSync('public/gift-wizard/mug-surface.next.js','utf8').replace('export ','');
 const c:any={Uint8ClampedArray,Math};vm.createContext(c);vm.runInContext(source,c);
 const base=new Uint8ClampedArray(4*4*4).fill(255),mask=new Uint8ClampedArray(base),wrap=new Uint8ClampedArray([10,20,30,255,80,90,100,255,150,160,170,255]);
 const original=Array.from(wrap),params={base,mask,wrap,width:4,height:4,wrapWidth:3,wrapHeight:1,geometry:{body:{centerX:.5,radiusX:.5,top:{edgeY:0,ellipseDepth:0},bottom:{edgeY:1,ellipseDepth:0}},lightingSampleY:0,wrapAngleRadians:2*Math.PI}};
 const pixel=(p:any)=>Array.from(c.mugSurface({...params,...p}).slice((2*4+2)*4,(2*4+2)*4+3));
 assert.deepEqual(pixel({centerX:-.1,repeatWrap:false}),[255,255,255]);
 assert.deepEqual(pixel({centerX:1.1,repeatWrap:false}),[255,255,255]);
 assert.notDeepEqual(pixel({centerX:1,repeatWrap:false}),pixel({centerX:0,repeatWrap:false}));
 assert.deepEqual(pixel({centerX:1}),pixel({centerX:0}));
 assert.deepEqual(Array.from(wrap),original);
});

test('a different effect cannot reuse an earlier product generation',()=>{
 const old={generationId:'old',effectId:'old-effect',productId:'mug:11oz',status:'ready'};
 const current={...old,generationId:'current',effectId:'new-effect'};
 const c:any={live:{session:{generations:{effectId:'new-effect',items:[old]}}},journeyDemo:false,productGenerationPending:false,studioState:{productId:'mug',size:'11oz'},selectedGenerationId:'old',matchesMugComposition:()=>true};
 vm.createContext(c);vm.runInContext(functions(['matchesSelectedEffect','selectedGeneration']),c);
 assert.equal(c.selectedGeneration(),undefined);
 c.live.session.generations.items.push(current);assert.equal(c.selectedGeneration().generationId,'current');
 assert.equal(c.matchesSelectedEffect(old),false);assert.equal(c.matchesSelectedEffect(current),true);
});
