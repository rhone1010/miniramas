import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
const html=fs.readFileSync('public/gifts.next.html','utf8');
const source=fs.readFileSync('public/gifts/entry.next.js','utf8');
const dom=new JSDOM(html);
const c:any={Date,Map,document:dom.window.document,element:(id:string)=>dom.window.document.getElementById(id),paidGift:(s:any)=>!!s.order.orderId&&!['none','checkout_open','cancelled'].includes(s.order.state),resumeURL:(id:string)=>'/gift-wizard.next.html?sessionId='+encodeURIComponent(id)};
vm.createContext(c);vm.runInContext(source.slice(source.indexOf('export function sessionCards'),source.indexOf('async function loadSessions')).replace('export function','function'),c);
const products=JSON.parse(fs.readFileSync('public/gift-wizard/catalog.next.json','utf8')).products;
const registry={portraits:{effects:[{id:'jade',label:'Carved Jade'}]},pets:{effects:[{id:'bronze',label:'Bronze'}]}};
const details=(series='portraits',effectId='jade',productId:string|undefined='mug:11oz')=>({source:{series,photoUrl:'https://test.invalid/photo'},order:{state:'none'},lines:productId?[{productId}]:[],generations:{effectId,items:[]},batches:[]});
test('saved cards use registry labels, selected family and most recent activity; paid sessions are excluded',()=>{
 const latest={current:null,recent:[{sessionId:'old',lastActivityAt:'2026-10-01'},{sessionId:'new',lastActivityAt:'2026-10-29'},{sessionId:'paid',lastActivityAt:'2026-10-30'}]};
 const paid=details();paid.order={state:'paid',orderId:'order'} as any;
 const rows=c.sessionCards(latest,new Map([['old',details()],['new',details('pets','bronze',undefined)],['paid',paid]]),products,registry,{portraits:'Portraits',pets:'Pets'});
 assert.deepEqual(Array.from(rows,(r:any)=>r.id),['new','old']);assert.equal(rows[0].title,'Pets · Bronze');assert.equal(rows[1].title,'Portraits · Carved Jade');assert.equal(rows[1].product,products.find((p:any)=>p.id==='mug').label);assert.equal(rows[0].href,'/gift-wizard.next.html?sessionId=new');
 c.renderCards(rows);assert.equal(dom.window.document.querySelectorAll('.gift-session-card').length,2);assert.equal(dom.window.document.getElementById('gift-sessions')!.hidden,false);
 c.renderCards([]);assert.equal(dom.window.document.getElementById('gift-sessions')!.hidden,true);
});
test('missing sessions do not become example cards; unselected product is omitted',()=>{
 const d=details();d.lines=[];const rows=c.sessionCards({current:null,recent:[{sessionId:'valid'},{sessionId:'unavailable'}]},new Map([['valid',d]]),products,registry,{portraits:'Portraits'});assert.equal(rows.length,1);assert.equal(rows[0].product,undefined);c.renderCards(rows);assert.equal(dom.window.document.querySelectorAll('.gift-session-card p').length,0);
});
test('Start a Gift uses the existing explicit new-gift action and navigation has actual destinations',()=>{
 const links=[...dom.window.document.querySelectorAll<HTMLAnchorElement>('.gift-navigation a')];assert.equal(links.length,6);assert.equal(links[0].getAttribute('href'),'/gift-wizard.next.html?newGift=1');assert.equal(dom.window.document.querySelector('.gift-start-button')!.getAttribute('href'),links[0].getAttribute('href'));assert.equal(links[2].getAttribute('href'),'/help.html#questions');assert.equal(links[4].getAttribute('href'),'/information.next.html?page=shipping');assert(html.includes('Their Favorite People. Their New Favorite Gift.'));
});
test('eight existing product-family photographs exist; rail creates informational figures, not controls',()=>{
 const mapping={fine_art:'fine_art_print_square',premium:'fine_art_print_square',framed:'framed_print_square',matted:'matted_frame_square',canvas:'wrapped_canvas_square',framed_canvas:'framed_canvas_square',mug:'mug',card:'greeting_card'};
 assert.equal(products.length,8);for(const p of products){const n=mapping[p.id as keyof typeof mapping];assert(fs.existsSync('public/gift-wizard/beauty-scenes/'+n+'/product_beauty_'+n+'.jpeg'))}assert(source.includes("document.createElement('figure')"));
});
test('approved holiday files retain their supplied SHA-256 hashes',()=>{
 const approved=[["hero.png","386ee8fb2635955d99b9106ec5bb6032cc6ee8a12d56ffe1f42cfc7d1592aa45"],["start.png","10fb47dde3f3f6260f43e6654da745720f439308af01d49fb8f472ae96ad1b33"],["canvas.png","ae0e9df8ee1be986e0dd86e4f9a0b21be894a7e46b354f91941c27628de44d55"],["card.png","a0bb3d2888848aa36f52d4ecb6632c8e3e10b5a320f1d9984f1b375cd00087ce"],["matted.png","e0727407c47a84f102de69a1776549f0a4f843e21159a616251c0196c1c8b5c0"],["mug.png","7f1258757ee44e4ec5f65e406025b5faaaece95d6faf3e622c611df2391cda59"]];
 for(const [file,hash] of approved)assert.equal(createHash('sha256').update(fs.readFileSync('public/gifts/holiday/'+file)).digest('hex'),hash);
});
test('selected product remains labelled while its generation is pending',()=>{const d=details();d.lines=[];d.generations.items=[{productId:'mug:11oz',status:'pending'}] as any;const rows=c.sessionCards({current:d,recent:[]},new Map([[undefined,d]]),products,registry,{portraits:'Portraits'});assert.equal(rows[0].product,products.find((p:any)=>p.id==='mug').label);assert.equal(rows[0].thumbnail,d.source.photoUrl)});

test('responsive artwork retains supplied bytes and every CTA uses the existing new-gift action',()=>{
 const approved=[["hero-mobile.png","ed6a8e125c9103323e37dbf6f9bb661fabc49dcaeaf599bee1781ff2a8e1d9d2"],["hero-tablet.png","9f0b403e006e822f767aa18df08db6e51b17148fea5ffabd2fc561375356f51c"],["hero-desktop.png","2eb651f062c393ed47b1693af3fc2013e546a18ceb716f1f75d9a26b0b266dc0"]];
 for(const [file,hash] of approved)assert.equal(createHash('sha256').update(fs.readFileSync('public/gifts/holiday/'+file)).digest('hex'),hash);
 const picture=dom.window.document.querySelector('.gift-artwork picture')!;
 assert.equal(picture.querySelectorAll('source').length,3);
 assert.equal(picture.querySelector('source[media="(max-width: 1100px)"]')!.getAttribute('srcset'),'/gifts/holiday/hero.png');
 assert.equal(dom.window.document.querySelector('.gift-artwork-cta')!.getAttribute('href'),'/gift-wizard.next.html?newGift=1');
 assert.equal(dom.window.document.querySelector('.gift-mobile-tags'),null);
});
