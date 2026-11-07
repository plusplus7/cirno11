import {chromium,expect as baseExpect} from '@playwright/test';
// Public-network functional waits are separate from the controlled performance gates.
const qaTimeout=Number(process.env.QA_EXPECT_TIMEOUT_MS||5000);
const expect=baseExpect.configure({timeout:qaTimeout});

const base=process.env.QA_BASE_URL||'http://localhost:4100';const browser=await chromium.launch({channel:process.env.QA_BROWSER_CHANNEL||undefined});
if(process.env.QA_EXPECT_TIMEOUT_MS) {const createPage=browser.newPage.bind(browser);browser.newPage=async options=>{const page=await createPage(options);page.setDefaultTimeout(qaTimeout);return page;};for(const context of browser.contexts())context.setDefaultTimeout(qaTimeout);}
try{
 for(const connection of [{saveData:true,effectiveType:'4g'},{saveData:false,effectiveType:'2g'}]) {
  const p=await browser.newPage({viewport:{width:1440,height:900}});await p.addInitScript(value=>Object.defineProperty(navigator,'connection',{configurable:true,value}),connection);
  const requests=[];p.on('request',r=>requests.push(r.url()));await p.goto(base,{waitUntil:'domcontentloaded'});const entry=p.getByRole('link',{name:'进入加七的旅行车厢',exact:true});await entry.hover();await entry.focus();await p.waitForTimeout(300);
  expect(requests.some(u=>/carriage-interior|carriage-scene.json/.test(u))).toBe(false);
  await entry.click();await expect(p.locator('.carriage')).toHaveAttribute('data-initial-ready','true');await p.waitForTimeout(800);
  expect(requests.some(u=>/scenery-(snow|sea)|carriage-eye-patch/.test(u))).toBe(false);await p.close();
 }
 const mobile=await browser.newPage({viewport:{width:390,height:844},userAgent:'iPhone Mobile'});const mobileRequests=[];mobile.on('request',r=>mobileRequests.push(r.url()));await mobile.goto(base);await mobile.getByRole('link',{name:'进入加七的旅行车厢',exact:true}).focus();await mobile.waitForTimeout(250);await mobile.keyboard.press('Enter');await expect(mobile.getByRole('button',{name:'关闭提示，继续体验'})).toBeVisible();expect(mobileRequests.some(u=>/carriage-interior|carriage-scene.json/.test(u))).toBe(false);await mobile.close();
 const fail=await browser.newPage({viewport:{width:1440,height:900}});let snowAttempted=false;await fail.route('**/carriage-scenery-snow*',r=>{snowAttempted=true;return r.abort();});await fail.goto(base+'/lab/carriage/');await expect(fail.locator('.carriage')).toHaveAttribute('data-initial-ready','true');await expect.poll(()=>snowAttempted,{timeout:Math.max(16000,qaTimeout)}).toBe(true);await expect(fail.locator('.carriage-scenery-snow')).toHaveCount(0);await expect(fail.locator('.carriage-scenery-lake')).toHaveCSS('opacity','1');await expect(fail.locator('[data-object-id=return-blog]')).toBeVisible();await fail.close();
 console.log('save-data/2g prefetch/decorative suppression, mobile guidance and failed deferred landscape coverage passed');
}finally{await browser.close();}
