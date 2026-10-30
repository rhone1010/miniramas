import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=fs.readFileSync('public/gift-wizard/wizard.next.ts','utf8');
const tree=ts.createSourceFile('wizard.ts',source,ts.ScriptTarget.Latest,true);
const names=['upload','requestProductPreview','restorePhotoDraft'];
const code=ts.transpileModule(tree.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.includes(n.name!.text)).map(n=>n.getText(tree)).join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText;
function setup(){
 const requests:any[]=[],saved=new Map<string,any>();let signedIn=false;
 class ApiError extends Error{constructor(public code:string,public status:number){super(code)}}
 const api={create:async(b64:string)=>{requests.push(['create',b64]);if(!signedIn)throw new ApiError('signin_required',401);return {sessionId:'server-project'}},restore:async(id:string)=>{requests.push(['restore',id]);return {sessionId:id}},chooseEffect:async(id:string,effect:string)=>{requests.push(['effect',effect]);return {sessionId:id}}};
 const c:any={Error,File,URL:class extends URL{static createObjectURL(){return 'blob:photo'}static revokeObjectURL(){}},Image:class{decode(){return Promise.resolve()}},structuredClone,crypto:{randomUUID:()=> 'draft-id'},fetch:async(url:string)=>{requests.push(['fetch',url]);return {ok:true,json:async()=>url.includes('intake')?{status:'ok',routing:{classification:{subjectType:'person_single'}},gender:'f'}:{user:signedIn?{id:'user'}:null}}},window:{MS_UPLOADER:{readFileAsBase64:async()=>({b64:'real-photo-bytes'})},LitenAuth:{open:(url:string)=>requests.push(['signin',url])},history:{replaceState:(_:any,__:any,url:URL)=>requests.push(['url',url.href])}},location:{href:'https://preview.invalid/gift-wizard.next.html?newGift=1',search:'?newGift=1'},params:new URLSearchParams('newGift=1'),photoDraft:null,photoDraftId:'',sourceURL:'',session:{lines:[],batches:[],effectIds:[]},studioState:{productId:'mug',size:'11oz',step:'size',copies:2,drafts:{}},frameDrafts:{'framed:8x10':'black'},live:null,serverMode:true,busy:false,productGenerationPending:false,analyzingSource:false,limit:3380000,fail:'',newSession:()=>({source:null,effectIds:[],lines:[],batches:[]}),purchased:()=>false,render:()=>{},syncCatalog:async()=>{},applyServer:()=>{c.session.effectIds=[]},photoDraftStore:async(action:string,id:string,value:any)=>{if(action==='put')saved.set(id,structuredClone(value));else if(action==='delete')saved.delete(id);else return structuredClone(saved.get(id))},GiftBackend:class{constructor(){return api}},GiftApiError:ApiError,LiveGift:class{id:string;api:any;session:any;constructor(a:any,id:string){this.api=a;this.id=id}accept(s:any){this.session=s}},generationPackRequired:()=>false,selectedProduct:()=>({p:{available:true},o:{compatible:true}}),craftProduct:async()=>{requests.push(['generate']);assert.equal(c.busy,false)},error:(message:string)=>requests.push(['error',message]),history:[],effectFocus:'',silo:'all',view:'photo',restorationComplete:false,paymentState:'pending',pivotMode:true};
 vm.createContext(c);vm.runInContext(code,c);return {c,requests,saved,api,signIn:()=>{signedIn=true}};
}
test('photo selection uses anonymous intake, retains photo, and makes no Gift session or sign-in request',async()=>{
 const {c,requests}=setup();await c.upload(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));assert.equal(c.view,'effects');assert.equal(c.sourceURL,'blob:photo');assert.equal(c.session.source.series,'portraits');assert.equal(c.session.source.fixture,false);assert.equal(c.photoDraft.b64,'real-photo-bytes');assert.deepEqual(requests,[['fetch','/api/v1/foyer/intake']]);
});
test('explicit preview request persists photo and exact configuration before asking for sign-in; double-click is inert',async()=>{
 const {c,requests,saved}=setup();await c.upload(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));c.session.effectIds=['jade'];await Promise.all([c.requestProductPreview(),c.requestProductPreview()]);const draft=saved.get('draft-id');assert.equal(draft.b64,'real-photo-bytes');assert.equal(draft.effectId,'jade');assert.equal(draft.studio.copies,2);assert.equal(draft.finishes['framed:8x10'],'black');assert.equal(requests.filter(r=>r[0]==='create').length,1);assert.equal(requests.filter(r=>r[0]==='generate').length,0);assert.deepEqual(requests.at(-1),['signin','/gift-wizard.next.html?newGift=1&photoDraft=draft-id']);assert.equal(c.view,'products');assert.equal(c.sourceURL,'blob:photo');
});
test('sign-in return restores the draft and resumes one requested generation, then removes local photo',async()=>{
 const {c,requests,saved,signIn}=setup();await c.upload(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));c.session.effectIds=['jade'];await c.requestProductPreview();c.photoDraft=null;c.sourceURL='';c.params.set('photoDraft','draft-id');signIn();assert.equal(await c.restorePhotoDraft(),true);assert.equal(c.sourceURL,'blob:photo');assert.equal(c.studioState.productId,'mug');assert.equal(c.studioState.copies,2);assert.equal(requests.filter(r=>r[0]==='generate').length,1);assert.deepEqual(requests.find(r=>r[0]==='effect'),['effect','jade']);assert.equal(saved.size,0);assert.equal(c.photoDraft,null);assert.equal(c.params.get('sessionId'),'server-project');
});
test('cancelled sign-in restores selections without generating or reopening sign-in',async()=>{
 const {c,requests}=setup();await c.upload(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));c.session.effectIds=['jade'];await c.requestProductPreview();c.params.set('photoDraft','draft-id');requests.length=0;await c.restorePhotoDraft();assert.equal(c.view,'products');assert.deepEqual(Array.from(c.session.effectIds),['jade']);assert.deepEqual(requests,[['fetch','/api/v1/auth/me']]);
});
test('failure after session creation keeps the draft and retries the same session',async()=>{
 const {c,requests,saved,api,signIn}=setup();await c.upload(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));c.session.effectIds=['jade'];signIn();const choose=api.chooseEffect;api.chooseEffect=async()=>{throw Error('network_failure')};await c.requestProductPreview();assert.equal(saved.get('draft-id').sessionId,'server-project');assert.deepEqual(Array.from(c.session.effectIds),['jade']);api.chooseEffect=choose;await c.requestProductPreview();assert.equal(requests.filter(r=>r[0]==='create').length,1);assert.equal(requests.filter(r=>r[0]==='restore').length,1);assert.equal(requests.filter(r=>r[0]==='generate').length,1);
});
test('existing authenticated and Print Shop paths do not use the anonymous draft store',async()=>{
 const {c,requests}=setup();c.photoDraftStore=()=>{throw Error('unexpected draft')};await c.requestProductPreview();assert.deepEqual(requests,[['generate']]);c.params.set('ownedArtwork','owned');assert.equal(await c.restorePhotoDraft(),false);
});
test('anonymous Gift catalog includes launched priced mugs without changing Print Shop selectability or server holds',async()=>{
 const fn=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name!.text==='syncCatalog')!;
 const entry=(id:string,status='launch',retailCents:number|null=1900)=>({productId:id+':11oz',family:id,status,retailCents,selectable:false,size:'11oz',attributes:{},requirements:{picturePx:{w:2000,h:1000},finalPx:{w:2000,h:1000},ppi:300}});
 const catalog={products:[entry('mug'),entry('card','disabled'),entry('matted','launch',null)]};let availability:any=null;
 const c:any={photoDraft:{},catalogWarmup:null,catalogInputs:async()=>[catalog,availability],productAvailability:new Map(),unavailableCatalogOptions:new Map(),productPhotography:new Map(),live:null,products:[{id:'mug'},{id:'card'},{id:'matted'}]};
 vm.createContext(c);vm.runInContext(ts.transpileModule(fn.getText(tree),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,c);
 await c.syncCatalog();assert.equal(c.products[0].available,true);assert.equal(c.products[0].options[0].compatible,true);assert.equal(c.products[1].available,false);assert.equal(c.products[2].available,false);assert.equal(catalog.products[0].selectable,false);
 c.photoDraft=null;await c.syncCatalog();assert.equal(c.products[0].available,false);
 c.photoDraft={};availability={products:[{productId:'mug:11oz',purchasable:false}]};await c.syncCatalog();assert.equal(c.products[0].available,false);
});

test('matching rate-limited photo continues straight to the requested preview without navigation',async()=>{
 const {c,requests,api}=setup();await c.upload(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));c.session.effectIds=['jade'];
 api.create=async()=>{const e=new c.GiftApiError('rate_limited',429);e.details={resumeSessionId:'existing-gift',samePhoto:true};throw e};
 api.restore=async()=>({sessionId:'existing-gift',flow:'generations',generations:{effectId:'jade'},order:{state:'none'}} as any);
 await c.requestProductPreview();assert.equal(c.studioState.productId,'mug');assert.equal(requests.filter(r=>r[0]==='generate').length,1);assert.equal(requests.filter(r=>r[0]==='error'||r[0]==='navigate').length,0);
});

test('an exhausted allowance leaves the configured product ready for the existing purchase action',async()=>{
 const {c,requests,signIn}=setup();await c.upload(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));c.session.effectIds=['jade'];signIn();c.generationPackRequired=()=>true;
 await c.requestProductPreview();assert.equal(requests.filter(r=>r[0]==='generate').length,0);assert.equal(c.live.id,'server-project');assert.equal(c.studioState.productId,'mug');
});

test('rate limits with no valid recovery session keep the draft and do not invent a resume destination',async()=>{
 for(const details of [undefined,{}, {resumeSessionId:'https://invalid.example'}]){
  const {c,requests,saved,api}=setup();c.$=()=>{throw Error('Unexpected recovery control')};
  await c.upload(new File(['photo'],'photo.jpg',{type:'image/jpeg'}));c.session.effectIds=['jade'];
  api.create=async()=>{const e=new c.GiftApiError('rate_limited',429);e.details=details;throw e};await c.requestProductPreview();
  assert.equal(saved.get('draft-id').b64,'real-photo-bytes');assert.deepEqual(requests.at(-1),['error','rate_limited']);assert.equal(requests.filter(r=>r[0]==='generate').length,0);
 }
});
