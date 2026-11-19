/* Hardware-independent camera/validation checks; no real service requests. */
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const assert=require('node:assert/strict'),path=require('node:path');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,headless:true,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream']});
 async function pageFor(mode,options={}){
  const page=await browser.newPage({viewport:{width:1440,height:900},...options});
  await page.route('**/api/**',route=>{
   const p=new URL(route.request().url()).pathname;
   const data=p.endsWith('/auth/me')?{user:{id:'camera-fixture'}}:p.endsWith('/runtime-config')?{freeBetaMode:true}:p.endsWith('/analyze')?{subject:'man',age_group:'adult',subject_count:1}:p.endsWith('/discovery/sessions')?{session:{sessionId:'camera-fixture'}}:{};
   return route.fulfill({status:200,contentType:'application/json',body:JSON.stringify(data)});
  });
  if(mode)await page.addInitScript(mode=>{navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('fixture',mode);};},mode);
  await page.goto('http://127.0.0.1:4261/portraits-simplified.next.html');
  const reject=page.getByRole('button',{name:'Reject Optional',exact:true});if(await reject.count())await reject.click();
  await page.waitForLoadState('networkidle');
  if(options.isMobile)await page.locator('.sc-strip[data-world=toys]').click();else await page.locator('.sc-world-card:has(.sc-strip[data-world=toys]) .sc-enter').click();
  await page.locator('.sc-effect').first().click();await page.locator('.sc-select').click();return page;
 }
 try{
  for(const [error,message] of [['NotAllowedError','Camera permission denied'],['NotFoundError','Camera unavailable']]){
   const page=await pageFor(error);await page.locator('[data-photo=camera]').click();
   await page.waitForFunction(message=>document.querySelector('.sc-upload-status').textContent===message,message);
   assert.ok(await page.locator('[data-photo=browse]').isEnabled());await page.close();console.log('PASS '+message);
  }
  const page=await pageFor();await page.locator('[data-photo=camera]').click();
  await page.waitForFunction(()=>document.querySelector('.sc-camera video').videoWidth>0);
  await page.locator('[data-photo=capture]').click();await page.locator('[data-photo=retake]').click();
  await page.locator('[data-photo=capture]').click();await page.locator('[data-photo=use]').click();
  await page.locator('.sc-upload-layer').waitFor({state:'hidden'});
  assert.equal(await page.locator('.sc-camera video').evaluate(e=>e.srcObject),null);
  await page.close();console.log('PASS synthetic webcam capture, Retake, Use Photo, stream release');
  const invalid=await pageFor();
  const chooser=invalid.waitForEvent('filechooser');await invalid.locator('[data-photo=browse]').click();
  await(await chooser).setFiles({name:'unsupported.txt',mimeType:'text/plain',buffer:Buffer.from('not an image')});
  await invalid.waitForFunction(()=>document.querySelector('.sc-upload-status').textContent.includes('not an image'));
  assert.ok(await invalid.locator('#stage-c').evaluate(e=>e.inert));
  // Exercise the original oversized-after-fitting branch without allocating a huge image.
  await invalid.evaluate(()=>{window.__fit=fitSourceForUpload;fitSourceForUpload=(image,callback)=>callback(null);});
  const oversized=invalid.waitForEvent('filechooser');await invalid.locator('[data-photo=browse]').click();
  await(await oversized).setFiles(path.resolve('public/homepage/assets/splash/Portrait_2A.jpg'));
  await invalid.waitForFunction(()=>document.querySelector('.sc-upload-status').textContent.includes('larger than'));
  await invalid.evaluate(()=>{fitSourceForUpload=window.__fit;});
  // Desktop drop enters the same native file handler, and recovers from both errors.
  await invalid.evaluate(async()=>{
   const blob=await(await fetch('/homepage/assets/splash/Portrait_2A.jpg')).blob();
   const transfer=new DataTransfer();transfer.items.add(new File([blob],'drop.jpg',{type:'image/jpeg'}));
   document.querySelector('.sc-drop').dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:transfer}));
  });
  await invalid.locator('.sc-upload-layer').waitFor({state:'hidden'});await invalid.close();
  console.log('PASS native unsupported/fitting-limit errors and drag/drop retry');
  const mobile=await pageFor(null,{viewport:{width:390,height:844},hasTouch:true,isMobile:true});
  const capture=mobile.waitForEvent('filechooser');await mobile.locator('[data-photo=camera]').click();
  assert.equal(await mobile.locator('.sc-photo-ui input[type=file]').getAttribute('capture'),'environment');
  await(await capture).setFiles(path.resolve('public/homepage/assets/splash/Portrait_2A.jpg'));
  await mobile.locator('.sc-upload-layer').waitFor({state:'hidden'});await mobile.close();
  console.log('PASS mobile camera capture input and native validation (fixture photo)');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
