/* Nothing is shown until the correct interface for this screen is built: no donor screen, no half-styled layout.
   While that takes time the page is a plain espresso ground with the LITEN mark. Whoever builds the final layout removes the class
   (desktop: the page's own presentation script; phone and tablet: mobile.next.js). The long timer is only a way out if a script fails to load. */
document.documentElement.classList.add('simplified-booting');
const simplifiedBootStyle=document.createElement('style');
simplifiedBootStyle.textContent='html.simplified-booting{background:#28211B!important}html.simplified-booting body{visibility:hidden!important}html.simplified-booting::after{content:"";position:fixed;inset:0;z-index:2147483647;background:#28211B url(/homepage/liten-and-co.png) center/150px auto no-repeat}';
document.head.append(simplifiedBootStyle);
setTimeout(()=>document.documentElement.classList.remove('simplified-booting'),20000);
