import {chromium,expect as baseExpect} from '@playwright/test';
// Public-network functional waits are separate from the controlled performance gates.
const qaTimeout=Number(process.env.QA_EXPECT_TIMEOUT_MS||5000);
const expect=baseExpect.configure({timeout:qaTimeout});

const origin=process.env.QA_BASE_URL||'http://localhost:4100';
const browser=await chromium.launch({channel:process.env.QA_BROWSER_CHANNEL||undefined});
if(process.env.QA_EXPECT_TIMEOUT_MS) {const createPage=browser.newPage.bind(browser);browser.newPage=async options=>{const page=await createPage(options);page.setDefaultTimeout(qaTimeout);return page;};for(const context of browser.contexts())context.setDefaultTimeout(qaTimeout);}
try {
 const p=await browser.newPage({viewport:{width:1440,height:900}});const urls=[];p.on('request',r=>urls.push(new URL(r.url()).pathname));
 await p.goto(origin,{waitUntil:'domcontentloaded'});const entrance=p.getByRole('link',{name:'进入加七的旅行车厢',exact:true});await entrance.waitFor();await p.waitForTimeout(350);
 expect(urls.some(u=>/carriage-interior|carriage-scene.json|carriage-scenery\./.test(u))).toBe(false);
 await entrance.hover();await expect.poll(()=>urls.some(u=>/carriage-interior/.test(u)),{timeout:Math.max(5000,qaTimeout)}).toBe(true);
 expect(urls.some(u=>/scenery-(snow|sea)|blink-natural-seat|\/data\/carriage-scene/.test(u))).toBe(false);
 await entrance.click();await p.locator('[data-object-id=return-blog]').waitFor();
 await expect(p.locator('.carriage-interior')).toBeVisible();
 expect(urls.filter(u=>/carriage-interior/.test(u)).length).toBe(1);
 expect(urls.some(u=>/scenery-(snow|sea)|blink-natural-seat/.test(u))).toBe(false);
 await expect(p.locator('.carriage')).toHaveAttribute('data-initial-ready','true',{timeout:Math.max(10000,qaTimeout)});
 await p.emulateMedia({reducedMotion:'reduce'});await p.waitForTimeout(1700);expect(urls.some(u=>/scenery-(snow|sea)/.test(u))).toBe(false);
 await p.close();
 console.log('initial isolation, deliberate critical prefetch, deduplication, staged decorative assets and reduced motion passed');
}finally{await browser.close();}
