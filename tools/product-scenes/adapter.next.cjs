// Server-side scene placement only. No entitlement, composition generation, approval or production-file authority.
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const {replaceScene}=require('../catalog-samples/scene-replacement-review.next.cjs');
const mugFiles=['public/gift-wizard/mug-surface.next.js','public/gift-wizard/beauty-scenes/mug/product_beauty_mug.jpeg','public/gift-wizard/beauty-scenes/mug/artwork-mask.svg','public/gift-wizard/beauty-scenes/mug/surface.next.json'];
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const root=()=>process.env.GIFT_MOCKUP_TOOLS_DIR||path.resolve(__dirname,'../..');
function describeScene(sceneId){
 if(typeof sceneId!=='string'||!/^[a-z0-9-]+$/.test(sceneId))throw Error('bad_scene_id');
 const base=root(),inventory=JSON.parse(fs.readFileSync(path.join(base,'public/gift-wizard/mockup-scenes/inventory.next.json')));
 if(!inventory.scenes.some(s=>s.id===sceneId))throw Error('unknown_scene');
 const m=JSON.parse(fs.readFileSync(path.join(base,'public/gift-wizard/mockup-scenes',sceneId,'scene.next.json'))),b=m.maskBounds;
 return {sceneId,family:m.family,width:sceneId==='ceramic-mug'?2048:m.dimensions[0],height:sceneId==='ceramic-mug'?2048:m.dimensions[1],inputAspect:m.mapping?2670/1110:(b.x1-b.x0)/(b.y1-b.y0),inputKind:m.mapping?'rolled-full-wrap':'scene-composition',productionGeometry:false};
}
function revision(sceneId){
 describeScene(sceneId);
 const files=['tools/product-scenes/adapter.next.cjs','tools/catalog-samples/scene-replacement-review.next.cjs','tools/product-mockup/compositor.next.cjs','public/gift-wizard/mockup-scenes/inventory.next.json'];
 const dir='public/gift-wizard/mockup-scenes/'+sceneId;
 for(const f of fs.readdirSync(path.join(root(),dir)).sort())files.push(dir+'/'+f);
 if(sceneId==='ceramic-mug')files.push(...mugFiles);
 return sha(files.map(f=>f+':'+sha(fs.readFileSync(path.join(root(),f)))).join('|'));
}
async function renderScene({sceneId,productFamily,artworkId,artwork}){
 const d=describeScene(sceneId);
 if(d.family!==productFamily)throw Error('scene_family_mismatch');
 if(typeof artworkId!=='string'||!artworkId||!Buffer.isBuffer(artwork))throw Error('invalid_scene_input');
 const templateRevision=revision(sceneId);
 const r=sceneId==='ceramic-mug'?await beautyMug(artwork):await replaceScene({sceneId,artwork,assetRoot:root()});
 return {png:r.png,width:d.width,height:d.height,templateRevision,visualizationKey:sha(JSON.stringify({sceneId,productFamily,artworkId,artworkSha256:sha(artwork),templateRevision})),metadata:r.metadata};
}
async function beautyMug(artwork){
 const sharp=require('sharp'),{pathToFileURL}=require('url');
 const {mugSurface}=await import(pathToFileURL(path.join(root(),mugFiles[0])).href);
 const [base,mask,wrap]=await Promise.all([sharp(path.join(root(),mugFiles[1])).ensureAlpha().raw().toBuffer({resolveWithObject:true}),sharp(path.join(root(),mugFiles[2])).ensureAlpha().raw().toBuffer({resolveWithObject:true}),sharp(artwork).ensureAlpha().raw().toBuffer({resolveWithObject:true})]);
 if(Math.abs(wrap.info.width/wrap.info.height/(2670/1110)-1)>.003)throw Error('mug_wrap_shape_mismatch');
 const geometry=JSON.parse(fs.readFileSync(path.join(root(),mugFiles[3])));
 const rendered=mugSurface({base:base.data,mask:mask.data,wrap:wrap.data,width:base.info.width,height:base.info.height,wrapWidth:wrap.info.width,wrapHeight:wrap.info.height,geometry,centerX:.5});
 const out=Buffer.from(base.data);
 for(let i=0;i<out.length;i+=4){const k=mask.data[i]/255*mask.data[i+3]/255;for(let c=0;c<3;c++)out[i+c]=Math.round(base.data[i+c]*(1-k)+rendered[i+c]*k)}
 return {png:await sharp(out,{raw:{width:base.info.width,height:base.info.height,channels:4}}).png().toBuffer(),metadata:{sceneId:'ceramic-mug',photograph:'product_beauty_mug.jpeg',displayOnly:true}};
}
module.exports={describeScene,revision,renderScene};
