import test from 'node:test';
import assert from 'node:assert/strict';
import {mugSurface} from '../../public/gift-wizard/mug-surface.next.js';

test('approved masks replace only ink; front samples center, handle samples tail, wrap stays immutable',()=>{
 const width=9,height=9,wrapWidth=101,wrapHeight=5;
 const base=new Uint8ClampedArray(width*height*4).fill(255),mask=base.slice(),artworkMask=new Uint8ClampedArray(base.length);
 for(let y=2;y<=6;y++)for(let x=1;x<=7;x++)artworkMask[(y*width+x)*4+3]=255;
 const wrap=new Uint8ClampedArray(wrapWidth*wrapHeight*4);
 for(let y=0;y<wrapHeight;y++)for(let x=0;x<wrapWidth;x++){const i=(y*wrapWidth+x)*4;wrap[i]=x*2;wrap[i+1]=40;wrap[i+2]=60;wrap[i+3]=255}
 const original=wrap.slice();
 const geometry={body:{centerX:4/9,radiusX:4/9,top:{},bottom:{}},lightingSampleY:0,wrapAngleRadians:Math.PI*2};
 const args={base,mask,artworkMask,wrap,width,height,wrapWidth,wrapHeight,geometry,repeatWrap:false};
 const front=mugSurface({...args,centerX:.5}),handle=mugSurface({...args,centerX:.75});
 const center=(4*width+4)*4;
 assert.ok(Math.abs(front[center]-108)<=1);assert.ok(Math.abs(handle[center]-155)<=1);
 for(let i=0;i<base.length;i+=4)if(!artworkMask[i+3]){assert.deepEqual(front.slice(i,i+4),base.slice(i,i+4));assert.deepEqual(handle.slice(i,i+4),base.slice(i,i+4))}
 assert.deepEqual(wrap,original);
});
