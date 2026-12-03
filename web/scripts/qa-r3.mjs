import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
import { pages, pathFor } from './pages.mjs';

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const output = process.env.QA_OUTPUT || '/Users/m1-pi/.orca/bots/m1-3/memory/screenshots_knowhy_noaitell_r3';
const origin = process.env.QA_ORIGIN || 'http://127.0.0.1:4173';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ headless: true, executablePath: process.env.QA_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' });
const errors = [], failed = [], ads = [], checks = [], contrast = [], screenshots = [];
function observe(page) {
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('pageerror', error => errors.push(error.message));
  page.on('requestfailed', request => failed.push(`${request.url()}: ${request.failure()?.errorText}`));
  page.on('response', response => { if (response.status() >= 400) failed.push(`${response.status()} ${response.url()}`); });
  page.on('request', request => { if (request.url().includes('adsbygoogle.js')) ads.push(request.url()); });
}
async function screenshot(page, name) {
  const file = `${name}.png`;
  await page.screenshot({ path: resolve(output, file), fullPage: true });
  screenshots.push(file);
  const viewportFile = `${name}-viewport.png`;
  await page.screenshot({ path: resolve(output, viewportFile), fullPage: false });
  screenshots.push(viewportFile);
}
async function audit(page, name) {
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${name}: overflow`);
  const issues = await page.evaluate(() => {
    const han = /\p{Script=Han}/u;
    const app = document.querySelector('#app')?.cloneNode(true);
    if (!app) return [];
    const issues = [];
    app.querySelectorAll('[title], [aria-label], [data-xray-detail]').forEach(el => {
      for (const attr of ['title', 'aria-label', 'data-xray-detail']) if (han.test(el.getAttribute(attr) || '')) issues.push(`${attr}: ${el.getAttribute(attr)}`);
    });
    app.querySelectorAll('textarea, #backdrop, #xray-output, .result-body, [data-source-text]').forEach(el => el.remove());
    if (han.test(app.textContent)) issues.push(app.textContent);
    return issues;
  });
  assert.deepEqual(issues, [], `${name}: non-English UI`);
  assert.equal(await page.locator('ins.adsbygoogle,.ad-placement').count(), 0);
  const lowContrast = await page.evaluate(() => {
    const rgba = s => { const n = s.match(/[\d.]+/g)?.map(Number); return n ? [n[0], n[1], n[2], n[3] ?? 1] : [0,0,0,0]; };
    const blend = (fg,bg) => [0,1,2].map(i => fg[i]*fg[3]+bg[i]*(1-fg[3])).concat(1);
    function bg(el) { const c = rgba(getComputedStyle(el).backgroundColor); return c[3] === 1 ? c : blend(c, el.parentElement ? bg(el.parentElement) : [255,255,255,1]); }
    const lum = c => c.slice(0,3).map(n => n/255).map(n => n<=0.04045?n/12.92:((n+0.055)/1.055)**2.4).reduce((s,n,i)=>s+n*[0.2126,0.7152,0.0722][i],0);
    const issues = [];
    for (const el of document.querySelectorAll('body *')) {
      if (!el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}) || el.closest('[disabled], #backdrop') || ![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())) continue;
      const s=getComputedStyle(el), color=rgba(s.color);
      if (!color[3]) continue;
      const background=bg(el), foreground=blend(color,background), a=lum(foreground), b=lum(background), ratio=(Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      const large=parseFloat(s.fontSize)>=24 || (parseFloat(s.fontSize)>=18.66 && parseInt(s.fontWeight)>=700);
      if (ratio+0.01 < (large?3:4.5)) issues.push({tag:el.tagName, class:el.className,text:el.textContent.trim().slice(0,80),ratio:Math.round(ratio*100)/100,color:s.color,bg:background});
    }
    return issues;
  });
  contrast.push({name, issues:lowContrast});
  checks.push(name);
}
try {
  for (const viewport of [{width:1440,height:900},{width:390,height:844}]) {
    for (const theme of ['light','dark']) {
      const context=await browser.newContext({viewport, colorScheme:theme, reducedMotion:'reduce'});
      await context.addInitScript(theme => localStorage.setItem('noaitell:theme',theme),theme);
      const page=await context.newPage(); observe(page);
      for (const record of pages) {
        const route=pathFor(record), name=`${viewport.width}-${theme}-${record.slug||'home'}`;
        await page.goto(origin+route, {waitUntil:'load'});
        await page.evaluate(()=>document.fonts.ready);
        await audit(page,name);
        if (['','privacy','pricing','chatgpt-watermark'].includes(record.slug)) await screenshot(page,name);
        if (record.slug==='privacy') assert.match(await page.locator('article.page-content').innerText(), /Google AdSense/);
      }
      await page.goto(origin+'/?noads=1');
      assert.equal(await page.evaluate(()=>localStorage.getItem('noaitell:noads')),'1');
      assert.equal(await page.locator('script[data-noaitell-ads]').count(),0);
      await page.goto(origin+'/');
      assert.equal(await page.evaluate(()=>localStorage.getItem('noaitell:noads')),'1');
      for (const example of ['chatgpt','stress','typography']) {
        await page.locator(`[data-example="${example}"]`).click();
        await audit(page,`${viewport.width}-${theme}-${example}-xray`);
        if(example==='chatgpt') await screenshot(page,`${viewport.width}-${theme}-xray`);
        const drawer = page.locator('[data-drawer="toggle"]');
        const hasDrawer = await drawer.isVisible();
        if(hasDrawer) await drawer.click();
        assert.ok(await page.locator('.finding').count()>0);
        for(const button of await page.locator('.group-head[aria-expanded="false"]').all()) await button.click();
        await audit(page,`${viewport.width}-${theme}-${example}-findings`);
        if(example==='chatgpt') await screenshot(page,`${viewport.width}-${theme}-findings`);
        if(hasDrawer) await page.locator('[data-drawer="close"]').first().click();
        await page.locator('#clean').click();
        assert.match(await page.locator('.clean-stats').textContent(),/^Cleaned \d+ items/);
        await audit(page,`${viewport.width}-${theme}-${example}-clean`);
        if(example==='typography') await screenshot(page,`${viewport.width}-${theme}-clean`);
      }
      await page.goto(origin+'/?noads=0');
      assert.equal(await page.evaluate(()=>localStorage.getItem('noaitell:noads')),'0');
      assert.equal(await page.locator('script[data-noaitell-ads]').count(),0);
      await page.locator('[data-theme-toggle]').click();
      const otherTheme = theme === 'dark' ? 'light' : 'dark';
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),otherTheme);
      assert.equal(await page.evaluate(()=>localStorage.getItem('noaitell:theme')),otherTheme);
      await page.locator('[data-theme-toggle]').click();
      assert.equal(await page.evaluate(()=>document.documentElement.dataset.theme),theme);
      await context.close();
      console.log(`${viewport.width} ${theme}: routes and examples checked`);
    }
  }
  // Additional narrow/large-type layout coverage on the required pages.
  const context=await browser.newContext({viewport:{width:320,height:844}});
  const page=await context.newPage(); observe(page);
  for(const route of ['/','/privacy/','/pricing/','/chatgpt-watermark/']) {
    await page.goto(origin+route);
    await page.addStyleTag({content:'html { font-size: 125%; }'});
    await audit(page,`320-large-type-${route}`);
  }
  await context.close();
  assert.deepEqual(errors,[],'console/page errors');
  assert.deepEqual(failed,[],'failed resources');
  assert.deepEqual(ads,[],'non-production or noads requested AdSense');
  const low=contrast.filter(item=>item.issues.length);
  writeFileSync(resolve(output,'qa-results.json'),JSON.stringify({checks,screenshots,errors,failed,ads,contrast},null,2));
  assert.deepEqual(low,[],'text contrast below WCAG AA');
  console.log(JSON.stringify({checks:checks.length,screenshots:screenshots.length,errors:errors.length,failed:failed.length,ads:ads.length,contrastFailures:low.length}));
} finally {
  writeFileSync(resolve(output,'qa-results.json'),JSON.stringify({checks,screenshots,errors,failed,ads,contrast},null,2));
  await browser.close();
}
