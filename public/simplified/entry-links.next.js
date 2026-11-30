/* Route only the isolated review pages through the same journey. */
(() => {
  const destinations={
    '/':'/homepage-semicircle.next.html',
    '/home':'/homepage-semicircle.next.html',
    '/homepage.next.html':'/homepage-semicircle.next.html',
    '/homepage-refined.next.html':'/homepage-semicircle.next.html',
    '/homepage/simplified/index.next.html':'/homepage-semicircle.next.html',
    '/portraits':'/portraits-simplified.next.html',
    '/portraits.html':'/portraits-simplified.next.html',
    '/discovery':'/portraits-simplified.next.html',
    '/discovery-consolidated-draft.html':'/portraits-simplified.next.html',
    '/foyer.html':'/portraits-simplified.next.html',
    '/pets':'/pets-simplified.next.html',
    '/pets.html':'/pets-simplified.next.html',
    '/pets/discovery':'/pets-simplified.next.html',
    '/pets/portraits':'/pets-simplified.next.html',
    '/pets-foyer.html':'/pets-simplified.next.html',
    '/groups':'/groups-simplified.next.html',
    '/groups.html':'/groups-simplified.next.html',
    '/groups/foyer':'/groups-simplified.next.html',
    '/groups-foyer.html':'/groups-simplified.next.html',
    '/series':'/series.next.html',
    '/collection':'/collection-simplified.next.html',
    '/help':'/help.next.html',
    '/help.html':'/help.next.html'
  };
  function destination(value){
    if(!value || value[0]==='#')return value;
    const url=new URL(value,location.href);
    if(url.origin!==location.origin)return value;
    const pathname=url.pathname.replace(/\/+$/,'')||'/';
    if(destinations[pathname])url.pathname=destinations[pathname];
    const returnTo=url.searchParams.get('returnTo');
    if(returnTo){
      const back=new URL(returnTo,location.origin);
      const backPath=back.pathname.replace(/\/+$/,'')||'/';
      if(back.origin===location.origin && destinations[backPath]){
        back.pathname=destinations[backPath];
        url.searchParams.set('returnTo',back.pathname+back.search+back.hash);
      }
    }
    return url.pathname+url.search+url.hash;
  }
  function sync(){
    document.querySelectorAll('a[href]').forEach(link=>{
      const current=link.getAttribute('href'),next=destination(current);
      if(next!==current)link.setAttribute('href',next);
    });
  }
  document.addEventListener('click',event=>{
    const link=event.target.closest('a[href]');
    if(link)link.setAttribute('href',destination(link.getAttribute('href')));
  },true);
  new MutationObserver(sync).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['href']});
  sync();
})();
