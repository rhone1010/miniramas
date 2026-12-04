/* Section 01 §§4–8 sizing formula applied to existing November gallery nodes.
   User-approved short-height fallback scrolls; it never shrinks control typography. */
const groups=window.LitenDiscoverySeries==='groups';
const originals=new Map();
const set=(el,values)=>{if(!el)return;let held=originals.get(el);if(!held){held=new Map();originals.set(el,held);}for(const [key,value]of Object.entries(values)){if(!held.has(key))held.set(key,[el.style.getPropertyValue(key),el.style.getPropertyPriority(key)]);const v=String(value);if(el.style.getPropertyValue(key)!==v||el.style.getPropertyPriority(key)!=='important')el.style.setProperty(key,v,'important');}};
const px=n=>Math.max(0,n)+'px';
const restore=el=>{const props=originals.get(el);if(!props)return;for(const [key,[value,priority]]of props){if(value)el.style.setProperty(key,value,priority);else el.style.removeProperty(key);}originals.delete(el);};
let shapeStage=false;
window.LitenResponsiveGallery=function(){
 if(!parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--masthead-h')))return;
 const inShape=document.body.classList.contains('is-format')||document.body.classList.contains('groups-shapes');
 if(innerWidth<1024){
   for(const el of [...originals.keys()])restore(el);shapeStage=false;
   const gallery=document.querySelector('#aspectView .aspect-gallery'),craft=document.querySelector('#discoveryRail #btnCraft');
   if(inShape&&!groups&&gallery&&craft){gallery.querySelector('#btnCraft')?.remove();gallery.append(craft);}
   if(!inShape)document.querySelector('#aspectView .aspect-gallery>#btnCraft')?.remove();
   return;
 }
 if(shapeStage&&!inShape)for(const el of [...originals.keys()])restore(el);
 shapeStage=inShape;
 if(inShape){
   for(const [el,props]of originals)for(const [key,[value,priority]]of props){if(value)el.style.setProperty(key,value,priority);else el.style.removeProperty(key);}originals.clear();
   if(!groups){
     const gallery=document.querySelector('#aspectView .aspect-gallery');
     const craft=document.querySelector('#discoveryRail #btnCraft');
     if(craft && gallery){gallery.querySelector('#btnCraft')?.remove();gallery.append(craft);}
   }
   const surface=document.querySelector(groups?'#groupsShapes':'#aspectView');
   const gallery=surface?.querySelector('.aspect-gallery'),row=surface?.querySelector('.aspect-row');
   if(surface && gallery && row){
     /* Groups shape stage uses the full width, like Pets and Portraits: the breadcrumb handles going back. */
     if(groups&&innerWidth>=1025&&document.body.classList.contains('liten-shape'))set(document.querySelector('.room--curator'),{display:'none'});
     const rootStyle=getComputedStyle(document.documentElement),token=n=>parseFloat(rootStyle.getPropertyValue(n))||0;
     const mh=(document.querySelector('.liten-masthead')?.getBoundingClientRect().height||token('--masthead-h'))+(document.querySelector('.elastic-nav')?.getBoundingClientRect().height||0);
     const phoneAction=innerWidth<768||(groups&&innerWidth<=1024);
     const bottom=phoneAction?64:token('--stage-p-bottom');
     set(surface,{position:'fixed',top:px(mh),left:'0',right:'0',bottom:'0',width:'100%',height:px(innerHeight-mh),'max-height':px(innerHeight-mh),'min-height':'0',margin:'0','box-sizing':'border-box',display:'block','overflow-y':'auto',padding:`${token('--stage-p-top')}px ${token('--stage-p-inline')}px ${bottom}px`});
     if(innerWidth>=1024)set(surface,{display:'flex','flex-direction':'column','justify-content':'safe center','align-items':groups?'center':'stretch',padding:`0 ${token('--stage-p-inline')}px`});
     if(!groups)set(document.getElementById('aspectFloor'),{height:'auto','min-height':'0',margin:'0',padding:'0',overflow:'visible',display:'block'});
     set(gallery,{height:'auto','min-height':'0',margin:'0 auto',padding:'0',width:'100%',overflow:'visible'});
     set(gallery.querySelector('.aspect-gallery__title'),{color:'#f3ede1'});
     set(row,{height:'auto','min-height':'0',gap:px(token('--gallery-gap')),'align-items':'stretch'});
     const forward=surface.querySelector('.groups-forward');
     if(forward){if(forward.parentElement!==gallery)gallery.append(forward);set(forward,{position:'static',width:px(row.getBoundingClientRect().width),'max-width':'100%',margin:`${token('--section-gap')}px auto 0`,padding:'0','align-self':'center'});}
     const cards=[...row.querySelectorAll('.aspect-opt')];
     if(innerHeight>=650&&!(groups&&innerWidth>=1025&&document.body.classList.contains('liten-shape'))){
       const columns=innerWidth<1024?2:groups?3:4,rows=Math.ceil(cards.length/columns);
       const heading=[...gallery.children].filter(e=>e!==row&&e!==forward&&e.id!=='btnCraft').reduce((sum,e)=>sum+e.getBoundingClientRect().height,0);
       const action=phoneAction?0:Math.max(48,surface.querySelector('#groupsShapeCraft,#btnCraft')?.getBoundingClientRect().height||0);
       const budget=(innerHeight-mh-token('--stage-p-top')-bottom-heading-action-token('--section-gap')*2-token('--gallery-gap')*(rows-1))/rows;
       for(const card of cards){
         const icon=card.querySelector('.revision-shape-icon');if(!icon)continue;
         const cs=getComputedStyle(card),gap=parseFloat(cs.gap)||0;
         const text=[...card.children].filter(e=>e!==icon).reduce((sum,e)=>sum+e.getBoundingClientRect().height,0);
         const padding=(parseFloat(cs.paddingTop)||0)+(parseFloat(cs.paddingBottom)||0);
         const available=Math.max(44,Math.min(176,budget-text-padding-gap*Math.max(0,card.children.length-1)));
         const image=icon.querySelector('img');
         if(image){const r=image.getBoundingClientRect(),scale=Math.min(1,available/Math.max(r.height,1));set(image,{width:px(r.width*scale),height:px(r.height*scale),'object-fit':'contain'});}
         set(icon,{height:px(available),width:px(available),'max-height':px(available),'object-fit':'contain'});
         set(card,{'min-height':'0'});
       }
     }
   }
   return;
 }
 document.querySelector('#aspectView .aspect-gallery>#btnCraft')?.remove();
 const main=document.querySelector(groups?'#workshop':'#discoveryView');
 const scroll=document.querySelector(groups?'#deck':'#stageScroll');
 const grid=document.querySelector(groups?'#effectFloor':'#stageScroll .effect-grid');
 if(!main||!scroll||!grid)return;
 const style=getComputedStyle(document.documentElement),num=name=>parseFloat(style.getPropertyValue(name))||0;
 const header=document.querySelector('.liten-masthead'),mh=(header?.getBoundingClientRect().height||num('--masthead-h'))+(document.querySelector('.elastic-nav')?.getBoundingClientRect().height||0);
 const desktop=innerWidth>=1024,railWidth=desktop?num('--rail-w'):0;
 const gap=num('--gallery-gap'),pad=num('--stage-p-inline'),topPad=num('--stage-p-top'),bottomPad=num('--stage-p-bottom');
 const action=desktop?0:Math.max(64,document.querySelector(innerWidth<768?'.phone-dock':'.native-continue')?.getBoundingClientRect().height||0);
 const workspace=Math.max(0,innerHeight-mh);
 const rail=document.querySelector(groups?'.room--curator':'#discoveryRail');
 const shell=document.querySelector(groups?'.rooms':'.shell');
 if(groups)set(document.querySelector('.stage'),{position:'relative',inset:'auto',margin:'0',padding:'0',width:'100%',height:px(workspace),'min-height':'0'});
 set(shell,{position:'relative',inset:'auto',margin:'0',padding:'0',width:'100%',height:px(workspace),'min-height':'0',display:'grid','grid-template-columns':desktop?px(railWidth)+' minmax(0,1fr)':'minmax(0,1fr)','grid-template-rows':'minmax(0,1fr)',gap:'0',overflow:'hidden'});
 if(groups)set(shell,{'grid-template-areas':desktop?'"curator workshop"':'"workshop"'});
 set(main,{position:'relative',inset:'auto','grid-column':desktop?'2':'1','grid-row':'1',margin:'0',padding:'0',width:'100%',height:'100%','min-width':'0','min-height':'0',display:'block',overflow:'hidden'});
 if(desktop)set(rail,{position:'relative',inset:'auto',transform:'none',display:'block','grid-column':'1','grid-row':'1',width:px(railWidth),height:'100%','max-height':'none','min-height':'0',margin:'0','box-sizing':'border-box','overflow-y':'auto'});
 else set(rail,{display:'none'});
 if(desktop&&(!groups||innerWidth>=1025)&&rail&&document.querySelector('.elastic-nav__steps')){const railTop=num('--nav-bar-h')+num('--nav-band-h');set(rail,{position:'fixed',top:px(railTop),left:'0',bottom:'0',height:'auto',display:'flex','flex-direction':'column','z-index':'20'});}
 const context=main.querySelector('.native-selection-controls');
 if(context)set(context,{position:'relative',left:'auto',bottom:'auto',width:'100%','box-sizing':'border-box'});
 const contextHeight=context?.getBoundingClientRect().height||0;
 const toolbar=main.querySelector('.native-gender-bar');
 if(toolbar && toolbar.parentElement!==main)main.insertBefore(toolbar,scroll);
 if(toolbar)set(toolbar,{position:'absolute',top:px(contextHeight+topPad),left:px(pad),right:'auto',margin:'0',padding:'0','z-index':'12'});
 const heading=innerWidth>=1025?document.querySelector('.elastic-nav__title')?.getBoundingClientRect():null;
 /* Desktop: the toggle shares the stage heading's line (fixed, so it stays put while the gallery scrolls) and the gallery moves up. */
 if(toolbar&&heading?.height)set(toolbar,{position:'fixed',top:px(heading.top+(heading.height-toolbar.getBoundingClientRect().height)/2),left:px(railWidth+pad),'z-index':'60'});
 const toolbarHeight=toolbar?.getBoundingClientRect().height||0;
 const top=heading?.height?contextHeight+10:contextHeight+topPad+(toolbarHeight?toolbarHeight+12:0);
 const category=main.querySelector('.creation-silo-rail');
 if(category){restore(category);for(const button of category.querySelectorAll('button'))restore(button);}
 const mobileCategory=innerWidth<768&&category&&getComputedStyle(category).display!=='none';
 const categoryWidth=!mobileCategory&&category&&getComputedStyle(category).display!=='none'?category.getBoundingClientRect().width:0;
 if(category)set(category,{top:px(top),bottom:px(action+bottomPad),height:'auto','max-height':'none','overflow-y':'auto',right:px(pad)});
 if(mobileCategory){
   set(category,{display:'flex','flex-direction':'row',left:px(pad),right:px(pad),bottom:'auto',width:'auto',height:'64px','overflow-x':'auto','overflow-y':'hidden',gap:'12px'});
   for(const button of category.querySelectorAll('button'))set(button,{flex:'0 0 44px',width:'44px','min-width':'44px',height:'44px','min-height':'44px',margin:'0'});
 }
 const right=pad+(categoryWidth?categoryWidth+gap:0);
 const galleryTop=top+(mobileCategory?64+gap:0);
 const availableWidth=Math.max(0,main.getBoundingClientRect().width-pad-right);
 const availableHeight=Math.max(0,workspace-galleryTop-action-bottomPad);
 set(scroll,{position:'absolute',top:px(galleryTop),bottom:px(action+bottomPad),left:px(pad),right:px(right),width:'auto',height:'auto','max-height':'none','min-height':'0',margin:'0',padding:'0','box-sizing':'border-box','overflow-y':'auto','overflow-x':'hidden','scrollbar-gutter':'stable','container-type':'normal'});
 if(groups){set(scroll.querySelector('.face--effects'),{position:'relative',inset:'auto',width:'100%',height:'auto','min-height':'0',margin:'0',padding:'0',transform:'none'});}
 else set(grid.parentElement,{height:'auto','min-height':'0',margin:'0',padding:'0','container-type':'normal'});
 const cols=innerWidth<768?2:groups?3:innerWidth<1280?3:4;
 const ratio=groups?1:innerWidth<768?.78:innerWidth>=1025?.8:.75;
 const widthLimit=Math.max(0,((scroll.clientWidth||availableWidth)-(cols-1)*gap)/cols);
 const heightLimit=Math.max(0,(availableHeight-gap)/2);
 const cards=[...grid.querySelectorAll(groups?'[data-effect-id]':'.card[data-base-id]')].filter(e=>!e.hidden);
 // Intrinsic text plus approved 44px target and 12/16px title insets establish
 // the short-viewport floor; excess rows scroll instead of reducing type size.
 const titleInset=innerWidth<=1023?12:16;
 const textHeight=Math.max(0,...cards.map(e=>e.querySelector('.card__content,.silo-card__content')?.scrollHeight||0));
 const minHeight=Math.max(44,textHeight+titleInset*2);
 const cardWidth=Math.min(widthLimit,Math.max(heightLimit,minHeight)*ratio);
 if(availableHeight<minHeight){
   set(main,{height:px(workspace-action),'overflow-y':'auto','padding-bottom':px(bottomPad)});
   set(scroll,{position:'relative',top:'auto',bottom:'auto',left:px(pad),right:'auto',width:px(availableWidth),height:'auto','margin-top':px(galleryTop-contextHeight),'overflow-y':'visible'});
   if(category&&!mobileCategory)set(category,{bottom:'auto',height:px(2*cardWidth/ratio+gap)});
 }
 set(grid,{display:'grid','grid-template-columns':`repeat(${cols},${px(cardWidth)})`,'grid-template-rows':'none','grid-auto-rows':px(cardWidth/ratio),gap:px(gap),'justify-content':'center','align-content':'start','align-items':'start',height:'auto','min-height':'0',width:'100%','max-width':'none',margin:'0',padding:'0','container-type':'normal',overflow:'visible'});
 for(const card of cards)set(card,{width:px(cardWidth),height:px(cardWidth/ratio),'min-width':'0','min-height':'0','max-width':'none','max-height':'none','aspect-ratio':String(ratio),'box-sizing':'border-box','justify-self':'center'});
 document.body.dataset.galleryColumns=String(cols);document.body.dataset.galleryRatio=String(ratio);
};
addEventListener('resize',()=>window.LitenResponsiveGallery());
window.LitenResponsiveGallery();
