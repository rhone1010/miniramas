/* Route only the isolated review pages through the same journey. */
(() => {
  const destinations={
    '/':'/homepage-semicircle.next.html',
    '/portraits':'/portraits-simplified.next.html',
    '/discovery':'/portraits-simplified.next.html',
    '/pets':'/pets-simplified.next.html',
    '/pets/discovery':'/pets-simplified.next.html',
    '/groups':'/groups-simplified.next.html'
  };
  function sync(){
    document.querySelectorAll('a[href]').forEach(link=>{
      const destination=destinations[link.getAttribute('href')];
      if(destination)link.setAttribute('href',destination);
    });
  }
  new MutationObserver(sync).observe(document.body,{subtree:true,childList:true});
  sync();
})();
