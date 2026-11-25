/* Do not paint the donor screen while the approved presentation initializes. */
document.documentElement.classList.add('simplified-booting');
const simplifiedBootStyle=document.createElement('style');
simplifiedBootStyle.textContent='html.simplified-booting body{visibility:hidden!important}';
document.head.append(simplifiedBootStyle);
