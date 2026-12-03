// Runs the built local site under simulated hostnames. All requests are intercepted:
// no production visit, real Google script, ad request or production write occurs.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { extname, resolve } from 'node:path';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const dist = resolve(import.meta.dirname, '../dist');
const output = process.env.QA_OUTPUT || '/Users/m1-pi/.orca/bots/m1-3/memory/screenshots_knowhy_noaitell_r3';
const browser = await chromium.launch({headless:true,executablePath:process.env.QA_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
const results=[];
let activeContext;
try {
  for (const [name,url,gpc,expected] of [
    ['production review','https://noaitell.com/',false,1],
    ['production opt-out','https://noaitell.com/?noads=1',false,0],
    ['production reset','https://noaitell.com/?noads=0',false,1],
    ['GPC overrides reset','https://noaitell.com/?noads=0',true,0],
    ['preview hostname','https://r3-preview.pages.dev/',false,0],
    ['subdomain excluded','https://www.noaitell.com/',false,0],
  ]) {
    const context=await browser.newContext();
    activeContext=context;
    const calls=[],errors=[];
    await context.addInitScript(gpc=>Object.defineProperty(navigator,'globalPrivacyControl',{value:gpc}),gpc);
    await context.route('**/*',async route=>{
      const remote=new URL(route.request().url());
      if(remote.hostname==='pagead2.googlesyndication.com') {
        calls.push(remote.href);
        return route.fulfill({contentType:'application/javascript',body:'window.__adsReviewStubLoaded=true;'});
      }
      assert.equal(remote.hostname,new URL(url).hostname,'unexpected external request');
      const file=resolve(dist,'.'+remote.pathname+(remote.pathname.endsWith('/')?'index.html':''));
      assert.ok(file.startsWith(dist+'/'),'asset path escaped the local build');
      const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.ttf':'font/ttf','.svg':'image/svg+xml','.txt':'text/plain'};
      return route.fulfill({body:readFileSync(file),contentType:mime[extname(file)] || 'application/octet-stream'});
    });
    const page=await context.newPage();
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',m=>{if(m.type()==='error') errors.push(m.text());});
    await page.goto(url,{waitUntil:'load'});
    await page.locator('#editor').waitFor();
    if(expected) await page.waitForFunction(()=>window.__adsReviewStubLoaded===true);
    assert.equal(calls.length,expected,name);
    assert.equal(await page.locator('ins.adsbygoogle,.ad-placement').count(),0,name);
    assert.deepEqual(errors,[]);
    const signals=await page.evaluate(()=>window.dataLayer.map(x=>Array.from(x)));
    assert.equal(signals[0][2].ad_storage,'denied');
    if(expected) assert.equal(await page.evaluate(()=>window.adsbygoogle.pauseAdRequests),1);
    if(name==='production opt-out') {
      await page.goto('https://noaitell.com/privacy/');
      assert.equal(calls.length,0);
      assert.equal(await page.evaluate(()=>localStorage.getItem('noaitell:noads')),'1');
      await page.goto('https://noaitell.com/?noads=0');
      await page.waitForFunction(()=>window.__adsReviewStubLoaded===true);
      assert.equal(calls.length,1);
    }
    results.push({name,expectedReviewScriptRequests:expected,passed:true});
    await context.unrouteAll({ behavior: 'wait' });
    await context.close();
    activeContext=undefined;
  }
  writeFileSync(resolve(output,'ads-browser-results.json'),JSON.stringify(results,null,2));
  console.log(`${results.length} intercepted hostname/consent scenarios passed; no real advertising or production requests.`);
} finally {
  if(activeContext) {
    await activeContext.unrouteAll({behavior:'wait'});
    await activeContext.close();
  }
  await browser.close();
}
