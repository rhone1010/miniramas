import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import sharp from 'sharp';
import {photographicMugViews} from '../../lib/v1/gift/mug-photography';

test('photographic masks protect rim, base and handle; centered artwork and its ends stay in their respective views',async()=>{
 const width=2670,height=1110,data=Buffer.alloc(width*height*3);
 for(let y=0;y<height;y++)for(let x=0;x<width;x++)data[(y*width+x)*3+(x<width/4?0:x>width*3/4?1:2)]=180;
 const wrap=await sharp(data,{raw:{width,height,channels:3}}).png().toBuffer(),original=Buffer.from(wrap);
 const views=await photographicMugViews(wrap,1200);
 for(const [name,left,w,output] of [['front',80,508,views.front],['handle',650,440,views.back]] as const){
  const root='public/gift-wizard/beauty-scenes/mug/photographic/';
  const blank=await sharp(await fs.readFile(root+'source.png')).extract({left,top:46,width:w,height:548}).ensureAlpha().raw().toBuffer();
  const mask=await sharp(await fs.readFile(root+name+'-mask.svg')).ensureAlpha().raw().toBuffer();
  const actual=await sharp(output).ensureAlpha().raw().toBuffer();
  assert.deepEqual(await sharp(output).metadata().then(m=>[m.width,m.height]),[w,548]);
  for(let i=0;i<mask.length;i+=4)if(mask[i+3]===0&&actual[i+3])assert.deepEqual(actual.subarray(i,i+3),blank.subarray(i,i+3));
  const color=(x:number,y:number)=>actual.subarray((y*w+x)*4,(y*w+x)*4+3);
  if(name==='front'){const c=color(254,270);assert(c[2]>c[0]+50&&c[2]>c[1]+50)}
  else {const leftColor=color(100,270),rightColor=color(340,270);assert(leftColor[1]>leftColor[0]+50);assert(rightColor[0]>rightColor[1]+50)}
 }
 assert.deepEqual(wrap,original);
 const small=await photographicMugViews(wrap,240);for(const b of Object.values(small)){const m=await sharp(b).metadata();assert(Math.max(m.width!,m.height!)<=240)}
});

test('the front sweet spot preserves artwork proportions instead of widening a circle',async()=>{
 const wrap=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="2670" height="1110"><rect width="2670" height="1110" fill="#888"/><circle cx="1335" cy="555" r="100" fill="#0000ff"/></svg>')).png().toBuffer();
 const front=(await photographicMugViews(wrap,1200)).front;
 const {data,info}=await sharp(front).raw().toBuffer({resolveWithObject:true});let minX=info.width,maxX=0,minY=info.height,maxY=0;
 for(let y=150;y<450;y++)for(let x=180;x<330;x++){const i=(y*info.width+x)*4;if(data[i+2]>data[i]+80&&data[i+2]>data[i+1]+80){minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y)}}
 assert(maxX>minX&&maxY>minY);assert(Math.abs((maxX-minX)/(maxY-minY)-1)<.05);
});
