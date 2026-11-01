import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
const source=fs.readFileSync('public/gift-wizard/wizard.next.ts','utf8');
function code(start:string,end:string){return ts.transpileModule(source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start))),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText}
function rig(){
 const requests:any[]=[],stored=new Map<string,string>();let failed=false;
 const scope:any={busy:false,productGenerationPending:false,selectedGenerationId:'one',crypto:{randomUUID:()=>`key-${requests.length}`},render:()=>{},scheduleProductGenerationRead:()=>{},applyServer:()=>{},error:()=>{},GiftApiError:Error,
 selectedGeneration:()=>({generationId:'one',status:'ready',geometryKey:'a667'}),versionGroup:()=>({remaining:5}),selectedProduct:()=>({p:{id:'fine_art'},o:{size:'12x18'}}),productIntentKey:()=> 'session-effect-product',
 localStorage:{getItem:(k:string)=>stored.get(k),setItem:(k:string,v:string)=>stored.set(k,v),removeItem:(k:string)=>stored.delete(k)}};
 scope.live={id:'session',accept:()=>{},api:{generateProduct:async(_:string,req:any)=>{requests.push(req);if(failed)throw Error('lost response');return {session:{},generation:{generationId:'version-'+requests.length,status:'ready'}}}}};
 vm.createContext(scope);vm.runInContext(code('async function exploreVersions()', 'function selectedProduct()'),scope);
 return {scope,requests,stored,fail:(value:boolean)=>failed=value};
}
test('each click requests exactly one version; completed clicks get distinct keys',async()=>{
 const r=rig();for(let i=1;i<=5;i++){await r.scope.exploreVersions();assert.equal(r.requests.length,i);assert.equal(r.scope.selectedGenerationId,'version-'+i)}
 assert.equal(new Set(r.requests.map(r=>r.idempotencyKey)).size,5);assert.equal(r.stored.size,0);
 r.scope.versionGroup=()=>({remaining:0});await r.scope.exploreVersions();assert.equal(r.requests.length,5);
});
test('lost response retries the same key, and concurrent clicks do not dispatch',async()=>{
 const r=rig();r.fail(true);await r.scope.exploreVersions();r.fail(false);await r.scope.exploreVersions();assert.equal(r.requests[0].idempotencyKey,r.requests[1].idempotencyKey);
 r.scope.busy=true;await r.scope.exploreVersions();assert.equal(r.requests.length,2);
});
test('changing effects navigates only, retaining existing state',()=>{
 const scope:any={go:(where:string)=>scope.destination=where};vm.createContext(scope);vm.runInContext(code('function changeGenerationSelection()', 'function ownedCompositionPicture('),scope);scope.changeGenerationSelection();assert.equal(scope.destination,'effects');
});
test('switching a prepared version uses cached markup without requesting an API',()=>{
 const scope:any={live:{id:'session',session:{artworkPreviewId:'anchor'},api:{productPreview:()=>{throw Error('unexpected API')}}},view:'generation',selectedFinish:()=>undefined,generationPreviewKey:()=> 'key',completedGenerationPictures:new Map([['key','<img src="blob:local-preview">']])};
 vm.createContext(scope);vm.runInContext(code('function serverGenerationPicture(', 'function generationPicture('),scope);
 assert.equal(scope.serverGenerationPicture({generationId:'saved'}, {id:'mug'}, {size:'11oz'}),'<img src="blob:local-preview">');
});
