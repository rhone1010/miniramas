import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import {JSDOM} from 'jsdom';
const source=fs.readFileSync('public/gift-wizard/wizard.next.ts','utf8');
const tree=ts.createSourceFile('wizard.ts',source,ts.ScriptTarget.Latest,true);
function functions(names:string[]){return ts.transpileModule(tree.statements.filter(n=>ts.isFunctionDeclaration(n)&&names.includes(n.name!.text)).map(n=>n.getText(tree)).join('\n'),{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText}
test('Collection review uses server photographic views and never invokes the legacy mug renderer',()=>{
 const c:any={live:{session:{compositions:[{lineId:'one',compositionId:'composition',previewUrl:'protected',width:100,height:100}]},mockups:new Map([['one',{url:'protected-wrap',mugViews:{front:'photo-front',back:'photo-handle'}}]])},giftOption:()=>({product:{id:'mug'},option:{size:'11oz'}}),products:[],productAvailability:new Map(),beautySource:()=>null,mugReview:(v:any)=>JSON.stringify(v),serverMockup:()=>{throw Error('old mockup')},mugBeautyViews:()=>{throw Error('old renderer')}};
 vm.createContext(c);vm.runInContext(functions(['ownedCompositionPicture']),c);
 assert.deepEqual(JSON.parse(c.ownedCompositionPicture({id:'one'})),{front:'photo-front',back:'photo-handle',wrap:'protected-wrap',approved:true});
});
test('Collection product chooser and details use the current selected artwork',()=>{
 const dom=new JSDOM('<div id="right"></div><button id="back"></button><div id="screen"></div><div id="left"></div>');
 let current={url:'owned-one',label:'Artwork one'},options:any;
 const c:any={document:dom.window.document,$:(id:string)=>dom.window.document.getElementById(id),pivotRail:()=>{},studioState:{step:'product'},products:[],unavailableCatalogOptions:new Map(),mobileGift:()=>false,ownedStudio:()=>true,favorite:()=>current,photo:(url:string,label:string)=>`<img src="${url}" alt="${label}">`,asset:(url:string)=>url,mountStudio:(_:any,o:any)=>{options=o;o.onDraw()},busy:false,generationPackRequired:()=>false,journeyDemo:false};
 vm.createContext(c);vm.runInContext(functions(['renderPivotProducts']),c);c.renderPivotProducts();
 assert.equal(dom.window.document.querySelector('#right img')?.getAttribute('src'),'owned-one');
 current={url:'owned-two',label:'Artwork two'};options.onDraw();
 assert.equal(dom.window.document.querySelector('#right img')?.getAttribute('src'),'owned-two');
 assert.match(options.detailsHtml({},{}),/owned-two/);
});
test('receipt no longer requests approval after the approved purchase',()=>{
 const receipt=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='renderReceipt')!.getText(tree);
 assert.doesNotMatch(receipt,/After final approval/);
 assert.match(receipt,/Your order goes to production/);
});
