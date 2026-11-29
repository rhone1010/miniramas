/* Present existing engine feedback without changing craft or recovery policy. */
const source=document.getElementById('tbcGoSub');
function presentFeedback(){
 const shape=document.body.classList.contains('is-format')||document.body.classList.contains('groups-shapes');
 let error=document.getElementById('checkoutError')||document.getElementById('native-craft-feedback');
 if(source?.dataset.craftError){
   error=document.getElementById('native-craft-feedback');
   if(!error){error=source.cloneNode(false);error.id='native-craft-feedback';document.body.append(error);}
   if(error.textContent!==source.dataset.craftError)error.textContent=source.dataset.craftError;
 }
 if(!error)return;
 if(error.parentElement!==document.body)document.body.append(error);
 error.classList.add('native-craft-feedback');
 error.setAttribute('role','alert');
 error.hidden=!shape;
 if(!shape&&source)delete source.dataset.craftError;
}
document.addEventListener('click',event=>{
 if(!event.target.closest('#groupsShapeCraft,.phone-forward,.ux-forward'))return;
 if(source)delete source.dataset.craftError;
 document.getElementById('native-craft-feedback')?.remove();
},true);
new MutationObserver(presentFeedback).observe(document.body,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:['data-craft-error']});
new MutationObserver(presentFeedback).observe(document.body,{attributes:true,attributeFilter:['class']});
window.addEventListener('resize',presentFeedback);
presentFeedback();
