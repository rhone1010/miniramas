const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** Read-only presentation shared by active gifts and saved-gift cards. */
export function giftProgress(context,{product=false}={}){
 const stages=[['Photo',context.photo],['Effect',context.effectImage],...(product?[['Product',context.productImage]]:[])];
 return '<div class="gift-context-thumbnails">'+stages.map(([label,url],index)=>(product&&index?'<span class="gift-context-arrow" aria-hidden="true">→</span>':'')+'<figure><span class="gift-context-square">'+(url?'<img src="'+escape(url)+'" alt="'+label+'">':'<span aria-label="'+label+' not selected">?</span>')+'</span>'+(product?'<figcaption>'+label+'</figcaption>':'')+'</figure>').join('')+'</div>';
}
export function giftContextTitle(context){return [context.seriesLabel,context.effectLabel].filter(Boolean).join(' · ')}
export function mountGiftProgress(anchor,context){
 document.getElementById('gift-context')?.remove();
 if(!anchor||!context)return;
 const strip=document.createElement('section');strip.id='gift-context';strip.className='gift-context-strip';
 strip.innerHTML=giftProgress(context)+'<p>'+escape(giftContextTitle(context))+'</p>';
 anchor.after(strip);
}
export function savedGiftContext(detail,products,registries,seriesLabel,effectImage,hint=null){
 const line=detail?.lines?.[0];
 const generation=detail?.generations?.items?.find(g=>g.generationId===line?.generationId);
 const selected=detail?.batches?.flatMap(b=>b.previews).find(p=>p.previewId===detail.artworkPreviewId);
 const effectId=generation?.effectId||detail?.generations?.effectId||selected?.effectId||hint?.effectIds?.[0];
 const series=detail?.source?.series;
 const effect=registries[series]?.effects.find(e=>e.id===effectId);
 const item=detail?.generations?.items?.filter(g=>g.effectId===effectId).at(-1);
 const productId=line?.productId||item?.productId||hint?.studioState?.productId;
 const product=products.find(p=>p.id===productId?.split(':')[0]);
 return {photo:detail?.source?.photoUrl,seriesLabel:seriesLabel(series),effectLabel:effect?.label,effectImage:effect?effectImage(effect.id,series,detail?.source?.subjectGender??null):null,product};
}
