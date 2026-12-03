import { JSDOM } from 'jsdom';
import { afterEach, expect, it } from 'vitest';
import { ads_enabled, adsBlocked, initAds, installAdPlacementBridge, mountAdSlot, AD_SCRIPT, NOADS_KEY } from './ads';

let dom: JSDOM;
afterEach(() => dom?.window.close());
function browser(url = 'https://noaitell.com/') {
  dom = new JSDOM('<div id="app"></div><article class="page-content">Article</article>', { url });
  return { win: dom.window as unknown as Window, doc: dom.window.document };
}
it.each(['http://localhost:4173/', 'https://preview.pages.dev/', 'https://www.noaitell.com/', 'https://noaitell.com.evil.test/'])('%s never loads advertising', url => {
  const { win, doc } = browser(url);
  expect(initAds(win, doc)).toBe(false);
  expect(doc.querySelector('script')).toBeNull();
});
it('loads once on the exact production hostname and pauses requests without a slot', () => {
  const { win, doc } = browser();
  expect(initAds(win, doc)).toBe(true);
  expect(doc.querySelector('script')?.src).toBe(AD_SCRIPT);
  expect(doc.querySelector('script')?.async).toBe(true);
  expect((win as unknown as { adsbygoogle: { pauseAdRequests: number } }).adsbygoogle.pauseAdRequests).toBe(1);
  expect(initAds(win, doc)).toBe(false);
  expect(ads_enabled).toBe(false);
  expect(mountAdSlot('123456', true, win, doc)).toBe(false);
  expect(doc.querySelector('ins, .ad-placement')).toBeNull();
});
it('persists noads=1 and requires explicit noads=0 to reset it without granting consent', () => {
  const { win, doc } = browser('https://noaitell.com/?noads=1');
  expect(initAds(win, doc)).toBe(false);
  expect(win.localStorage.getItem(NOADS_KEY)).toBe('1');
  expect(adsBlocked('', win.localStorage)).toBe(true);
  expect(adsBlocked('?noads=banana', win.localStorage)).toBe(true);
  expect(adsBlocked('?noads=0', win.localStorage)).toBe(false);
  expect(adsBlocked('', win.localStorage)).toBe(false);
});
it('honors GPC even with noads=0 and a positive future consent callback', () => {
  const { win, doc } = browser('https://noaitell.com/?noads=0');
  Object.defineProperty(win.navigator, 'globalPrivacyControl', { value: true });
  expect(initAds(win, doc)).toBe(false);
  expect(mountAdSlot('123456', true, win, doc, true)).toBe(false);
});
it('fails closed if localStorage is inaccessible', () => {
  const { win, doc } = browser();
  Object.defineProperty(win, 'localStorage', { get() { throw new Error('blocked'); } });
  expect(initAds(win, doc)).toBe(false);
});
it('fails closed when storage methods throw, including an explicit reset', () => {
  const { win, doc } = browser('https://noaitell.com/?noads=0');
  const storage = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); } };
  expect(adsBlocked('', storage)).toBe(true);
  expect(adsBlocked('?noads=0', storage)).toBe(true);
  Object.defineProperty(win, 'localStorage', { value: storage });
  expect(initAds(win, doc)).toBe(false);
});
it('keeps future consented placements below article content, outside the workbench, and off policy/pricing pages', () => {
  const { win, doc } = browser();
  initAds(win, doc);
  expect(mountAdSlot('123456', false, win, doc, true)).toBe(false);
  expect(mountAdSlot('', true, win, doc, true)).toBe(false);
  expect(mountAdSlot('123456', true, win, doc, true)).toBe(true);
  expect(doc.querySelector('article')?.nextElementSibling?.matches('.ad-placement')).toBe(true);
  expect(doc.querySelector('#app ins')).toBeNull();
  expect(mountAdSlot('123456', true, win, doc, true)).toBe(false);
  doc.querySelector('#app')!.remove();
  doc.querySelector('.ad-placement')!.remove();
  expect(mountAdSlot('123456', true, win, doc, true)).toBe(false);
});
it('wires the future CMP adapter to the explicit switch and removes a slot on withdrawal', () => {
  const { win, doc } = browser();
  initAds(win, doc);
  const decision = () => new dom.window.CustomEvent('noaitell:ad-consent', { detail: { consentGranted: true, slot: '123456' } });
  installAdPlacementBridge(win, doc);
  win.dispatchEvent(decision());
  expect(doc.querySelector('ins')).toBeNull();
  installAdPlacementBridge(win, doc, true);
  win.dispatchEvent(decision());
  expect(doc.querySelector('ins')).not.toBeNull();
  win.dispatchEvent(new dom.window.CustomEvent('noaitell:ad-consent', { detail: { consentGranted: false } }));
  expect(doc.querySelector('ins')).toBeNull();
});
