import {MUG} from './backend-contracts/print/production-profiles.js';
import {mugSurface} from './mug-surface.next.js';
const cache=new Map();
async function pixels(url){
 const image=new Image();image.crossOrigin='anonymous';image.src=url;await image.decode();
 const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;
 const context=canvas.getContext('2d',{willReadFrequently:true});context.drawImage(image,0,0);
 return {width:canvas.width,height:canvas.height,data:context.getImageData(0,0,canvas.width,canvas.height).data};
}
async function output(data,width,height,maxEdge=Infinity){
 const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
 canvas.getContext('2d').putImageData(new ImageData(data,width,height),0,0);
 const scale=Math.min(1,maxEdge/Math.max(width,height));
 if(scale<1){const limited=document.createElement('canvas');limited.width=Math.round(width*scale);limited.height=Math.round(height*scale);limited.getContext('2d').drawImage(canvas,0,0,limited.width,limited.height);return URL.createObjectURL(await new Promise(resolve=>limited.toBlob(resolve,'image/png')))}
 return URL.createObjectURL(await new Promise(resolve=>canvas.toBlob(resolve,'image/png')));
}
/** Input is CC's watermarked full-wrap VIEW; placement identifies centered or legacy artwork.
 * All three outputs share these exact pixels; only the ceramic photo is mirrored.
 * No composition strategy, source-photo handling, generation or acceptance here.
 */
async function approvedMugViews(wrap,maxEdge){
 const root=new URL('./beauty-scenes/mug/approved/',import.meta.url);
 const [photo,frontMask,handleMask]=await Promise.all([pixels(new URL('mockups.png',root)),pixels(new URL('front-mask.png',root)),pixels(new URL('handle-mask.png',root))]);
 // Pixel landmarks in Rich's supplied photograph, not print dimensions or handle clearance.
 async function view(crop,art,inkMask,centerX){
  const [left,top,width,height]=crop,base=new Uint8ClampedArray(width*height*4),mask=new Uint8ClampedArray(base.length),artworkMask=new Uint8ClampedArray(base.length);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
   const i=(y*width+x)*4,j=((y+top)*photo.width+x+left)*4;
   base.set(photo.data.subarray(j,j+4),i);mask[i+3]=photo.data[j+3];
   const mx=x+left-art[0],my=y+top-art[1];
   if(mx>=0&&mx<inkMask.width&&my>=0&&my<inkMask.height)artworkMask[i+3]=inkMask.data[(my*inkMask.width+mx)*4+3];
  }
  const geometry={body:{centerX:(art[0]-left+inkMask.width/2)/width,radiusX:inkMask.width/2/width,top:{},bottom:{}},lightingSampleY:(130-top)/height,wrapAngleRadians:Math.PI*2};
  return output(mugSurface({base,mask,artworkMask,wrap:wrap.data,width,height,wrapWidth:wrap.width,wrapHeight:wrap.height,geometry,centerX,repeatWrap:false}),width,height,maxEdge);
 }
 const front=await view([130,70,655,750],[145,145],frontMask,.5);
 const back=await view([895,70,860,750],[912,151],handleMask,.75);
 return {front,back,wrap:await output(wrap.data,wrap.width,wrap.height,maxEdge),approved:true};
}
export function mugBeautyViews(inputUrl,maxEdge=Infinity,placement=null){
 const key=inputUrl+'|'+maxEdge+'|'+JSON.stringify(placement);if(cache.has(key))return cache.get(key);
 const job=(async()=>{
  if(placement?.layout==='mug_panorama_21x9_centered'){const wrap=await pixels(inputUrl);if(Math.abs(wrap.width/wrap.height/(MUG.wrap.w/MUG.wrap.h)-1)>.003)throw Error('mug_wrap_shape_mismatch');return approvedMugViews(wrap,maxEdge)}
  const root=new URL('./beauty-scenes/mug/',import.meta.url);
  const [base,mask,wrap,geometry]=await Promise.all([pixels(new URL('product_beauty_mug.jpeg',root)),pixels(new URL('cutout.next.svg',root)),pixels(inputUrl),fetch(new URL('surface.next.json',root)).then(r=>{if(!r.ok)throw Error('mug_geometry_unavailable');return r.json()})]);
  if(Math.abs(wrap.width/wrap.height/(MUG.wrap.w/MUG.wrap.h)-1)>.003)throw Error('mug_wrap_shape_mismatch');
  if(base.width!==mask.width||base.height!==mask.height)throw Error('mug_mask_mismatch');
  const centered=placement?.layout==='mug_panorama_21x9_centered';
  const params={repeatWrap:!centered,base:base.data,mask:mask.data,wrap:wrap.data,width:base.width,height:base.height,wrapWidth:wrap.width,wrapHeight:wrap.height,geometry};
  const front=await output(mugSurface({...params,centerX:centered?MUG.mockupFaceCenterX/MUG.wrap.w:.5}),base.width,base.height,maxEdge);
  const back=await output(mugSurface({...params,centerX:centered?MUG.faceCentersX[0]/MUG.wrap.w:.5+(MUG.faceCentersX[0]-MUG.mockupFaceCenterX)/MUG.wrap.w,mirrorBody:true}),base.width,base.height,maxEdge);
  if(centered)return {front,back,wrap:await output(wrap.data,wrap.width,wrap.height,maxEdge)};
  // Undo only the backend VIEW roll for full-print-layout inspection; preserve all pixels.
  const unrolled=new Uint8ClampedArray(wrap.data.length),shift=Math.round((.5-MUG.mockupFaceCenterX/MUG.wrap.w)*wrap.width);
  for(let y=0;y<wrap.height;y++)for(let x=0;x<wrap.width;x++){
   const sx=((x+shift)%wrap.width+wrap.width)%wrap.width;
   unrolled.set(wrap.data.subarray((y*wrap.width+sx)*4,(y*wrap.width+sx)*4+4),(y*wrap.width+x)*4);
  }
  return {front,back,wrap:await output(unrolled,wrap.width,wrap.height,maxEdge)};
 })();cache.set(key,job);job.catch(()=>cache.delete(key));return job;
}

export function mugReview(views){
 const escape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const picture=(url,label)=>'<a href="'+escape(url)+'" target="_blank" rel="noopener"><img src="'+escape(url)+'" alt="'+label+'"></a>';
 return '<div class="mug-review'+(views.approved?' mug-approved':'')+'"><div class="mug-pair">'+['front','back'].map(side=>'<figure>'+picture(views[side],side==='front'?'Front':views.approved?'Handle side':'Back')+'<figcaption>'+(side==='front'?'Front':views.approved?'Handle side':'Back')+'</figcaption></figure>').join('')+'</div><details><summary>View Full Wrap</summary>'+picture(views.wrap,'Complete wrap')+'</details></div>';
}
