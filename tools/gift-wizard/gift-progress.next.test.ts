import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {giftProgress,mountGiftProgress,savedGiftContext,giftContextTitle} from '../../public/gift-wizard/gift-progress.next.js';

test('new and resumed contexts use one strip; photo/effect replacement removes stale URLs',()=>{
 const dom=new JSDOM('<nav class="progress"></nav>');globalThis.document=dom.window.document;
 const anchor=document.querySelector('nav');
 for(const photo of ['/new.jpg','/restored.jpg']){mountGiftProgress(anchor,{photo,effectImage:'/effect-a.jpg',seriesLabel:'Groups',effectLabel:'Art Deco'});assert.equal(document.querySelectorAll('#gift-context').length,1);assert.equal(document.querySelector('img')?.getAttribute('src'),photo)}
 mountGiftProgress(anchor,{photo:'/changed.jpg',effectImage:'/effect-b.jpg',seriesLabel:'Pets',effectLabel:'Marionettes'});
 assert.equal(document.querySelectorAll('#gift-context img').length,2);assert.ok(!document.body.innerHTML.includes('effect-a.jpg'));assert.ok(document.querySelector('#gift-context')?.textContent?.includes('Pets · Marionettes'));
 mountGiftProgress(anchor,null);assert.equal(document.querySelector('#gift-context'),null);
});
test('saved progression always has three labeled squares and never substitutes another image',()=>{
 for(const context of [{},{photo:'/photo.jpg'},{photo:'/photo.jpg',effectImage:'/reference.jpg'},{photo:'/photo.jpg',effectImage:'/reference.jpg',productImage:'/mug.jpg'}]){
  const dom=new JSDOM(giftProgress(context,{product:true}));
  assert.deepEqual([...dom.window.document.querySelectorAll('figcaption')].map(x=>x.textContent),['Photo','Effect','Product']);
  assert.equal(dom.window.document.querySelectorAll('figure').length,3);
  assert.equal(dom.window.document.querySelectorAll('img').length,Object.keys(context).length);
  assert.equal(dom.window.document.querySelectorAll('[aria-label$="not selected"]').length,3-Object.keys(context).length);
 }
});
test('saved context follows approved line generation and resolves reference art, not generated artwork',()=>{
 const detail={source:{series:'groups',photoUrl:'/source.jpg'},lines:[{generationId:'approved',productId:'mug:11oz'}],generations:{effectId:'new',items:[{generationId:'approved',effectId:'chosen',productId:'mug:11oz',url:'/customer-art.jpg'},{generationId:'other',effectId:'new',productId:'canvas:8x8'}]},batches:[]};
 const registry={groups:{effects:[{id:'chosen',label:'Chosen effect'},{id:'new',label:'Other effect'}]}};
 const ctx=savedGiftContext(detail,[{id:'mug',label:'11 oz Ceramic Mug'}],registry,()=> 'Groups',id=>'/references/'+id+'.jpg');
 assert.equal(ctx.effectImage,'/references/chosen.jpg');assert.equal(ctx.photo,'/source.jpg');assert.equal(ctx.product?.id,'mug');assert.equal(giftContextTitle(ctx),'Groups · Chosen effect');
 const empty=savedGiftContext({source:{series:'groups'},lines:[],batches:[]},[],registry,()=> 'Groups',()=> '/wrong.jpg');
 assert.equal(empty.effectImage,null);assert.equal(empty.product,undefined);
});
test('thumbnail output escapes customer-controlled strings',()=>{
 assert.ok(!giftProgress({photo:'" onerror="alert(1)'}).includes('src="" onerror='));
});

test('saved reference lookup uses its own series and gender rather than the open gift',async()=>{
 const fs=await import('node:fs'),vm=await import('node:vm'),ts=await import('typescript');
 const source=fs.readFileSync('public/gift-wizard/wizard.next.ts','utf8');const tree=ts.createSourceFile('wizard.ts',source,ts.ScriptTarget.Latest,true);
 const fn=tree.statements.find(n=>ts.isFunctionDeclaration(n)&&n.name?.text==='thumb')!.getText(tree);
 const context:any={session:{source:{series:'portraits'}},fixtureSeries:'portraits',live:{session:{source:{subjectGender:'male'}}},photoDraft:null,layoutReview:false,manifest:{pets:{base:'/pets/',effects:{pet:{neutral:'pet.jpg'}}},portraits:{base:'/portraits/',effects:{portrait:{man:'man.jpg',woman:'woman.jpg'}}}},originalPortraitManifest:{base:'/neutral/',effects:{portrait:{neutral:'neutral.jpg'}}}};
 vm.createContext(context);vm.runInContext(ts.transpileModule(fn,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText,context);
 assert.equal(context.thumb('group','groups',null),'/previews/groups/groups_group.jpg');
 assert.equal(context.thumb('pet','pets',null),'/pets/pet/pet.jpg');
 assert.equal(context.thumb('portrait','portraits','female'),'/portraits/portrait/woman.jpg');
 assert.equal(context.thumb('portrait','portraits',null),'/neutral/portrait/neutral.jpg');
});
