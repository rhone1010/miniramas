// Section 09: contain focus without changing authentication or dialog appearance.
export function containDialog(modal, close) {
  if(modal.dataset.focusContained)return;
  modal.dataset.focusContained='true';
  const panel=modal.querySelector('.modal')||modal;
  panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');
  if(!panel.hasAttribute('tabindex'))panel.tabIndex=-1;
  const controls=()=>[...modal.querySelectorAll('button,a[href],input,select,textarea,[tabindex]')].filter(el=>el.tabIndex>=0&&!el.disabled&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
  modal.addEventListener('keydown',event=>{
    if(!modal.classList.contains('is-open'))return;
    if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close();return;}
    if(event.key!=='Tab')return;
    const list=controls(),index=list.indexOf(document.activeElement);
    if(!list.length){event.preventDefault();panel.focus();return;}
    if(index<0||(!event.shiftKey&&index===list.length-1)||(event.shiftKey&&index===0)){
      event.preventDefault();list[event.shiftKey?list.length-1:0].focus();
    }
  });
  document.addEventListener('focusin',event=>{
    if(modal.classList.contains('is-open')&&!modal.contains(event.target))(controls()[0]||panel).focus();
  });
}
