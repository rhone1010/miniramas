import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {JSDOM} from 'jsdom';
const adapter=fs.readFileSync('public/gift-wizard/mobile-styling.next.js','utf8').replace('export function','function');
function page(html:string){const dom=new JSDOM(html);const scope:any={document:dom.window.document};vm.createContext(scope);vm.runInContext(adapter,scope);return {doc:scope.document as Document,style:scope.styleGiftMobile}}
test('photo mat retains the uploaded image and Change Photo handler on repeated draws',()=>{
 const {doc,style}=page('<div id="screen"><h2>Your Photo</h2><img src="blob:customer"></div><aside id="right"><button id="change-photo">Change Photo</button></aside>');
 const img=doc.querySelector('img'),button=doc.getElementById('change-photo')!;let calls=0;button.onclick=()=>calls++;
 style({view:'photo',photoUrl:'blob:customer'});style({view:'photo',photoUrl:'blob:customer'});
 assert.equal(doc.querySelectorAll('.frame').length,1);assert.equal(doc.querySelector('.frame img'),img);
 assert.equal(doc.querySelector('.frame .center button'),button);button.click();assert.equal(calls,1);
});
test('upload action delegates once to the existing photo chooser',()=>{
 const {doc,style}=page('<div id="screen"><h2>Upload</h2><div id="drop"><button id="choose-photo">Choose a Photo</button></div></div><aside id="right"></aside><button id="primary" hidden disabled></button>');
 let calls=0;doc.getElementById('choose-photo')!.onclick=()=>calls++;
 style({view:'photo',photoUrl:''});const action=doc.getElementById('primary') as HTMLButtonElement;
 assert.equal(action.hidden,false);assert.equal(action.disabled,false);action.click();assert.equal(calls,1);
});
test('analysis displays the actual candidate photo without invented completed checks',()=>{
 const {doc,style}=page('<div id="screen"><h2>Upload</h2><div class="analysis-feedback"></div></div><aside id="right"></aside>');
 style({view:'photo',analyzing:true,photoUrl:'blob:actual-candidate'});
 assert.equal(doc.querySelector('img')!.getAttribute('src'),'blob:actual-candidate');
 assert.equal(doc.querySelectorAll('[role="status"]').length,1);assert.equal(doc.querySelector('.check'),null);
});
test('category tabs retain catalog prices and use the existing product selection action',()=>{
 const {doc,style}=page('<div id="screen"><div class="product-studio" data-step="product"><div class="studio-panel"><h2>Choose a Product</h2><div class="studio-products">'+['mug','canvas','card'].map(id=>'<article class="studio-product-choice"><button data-feature="'+id+'" aria-pressed="'+(id==='mug')+'">'+id+'<small>$catalog-price</small></button></article>').join('')+'</div></div></div></div><aside id="right"></aside>');
 let chosen='';doc.querySelectorAll<HTMLButtonElement>('[data-feature]').forEach(b=>b.onclick=()=>{chosen=b.dataset.feature!});
 style({view:'products'});style({view:'products'});
 assert.equal(doc.querySelectorAll('.tabs2').length,1);assert.equal(doc.querySelectorAll('.studio-product-choice:not([hidden])').length,1);
 (doc.querySelectorAll<HTMLElement>('[role="tab"]')[2]).click();assert.equal(chosen,'card');
 assert.equal(doc.querySelectorAll('small').length,3);
});
test('saved versions move below preview without replacing version or approval handlers',()=>{
 const {doc,style}=page('<div id="screen"><div class="mug-review"></div></div><aside id="right"><button id="primary">Approve &amp; Add to Cart</button><button id="explore-versions">Explore Two More Versions</button><section class="saved-compositions"><button data-generation="existing">Version</button></section></aside>');
 const approval=doc.getElementById('primary');let selected=0;const version=doc.querySelector<HTMLButtonElement>('[data-generation]')!;version.onclick=()=>selected++;
 style({view:'generation'});version.click();assert.equal(selected,1);assert.equal(doc.querySelector('#right #primary'),approval);
 assert.equal(doc.querySelector('#screen .saved-compositions button'),version);
});
