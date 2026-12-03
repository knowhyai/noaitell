// Review stage: keep requests paused and render no slots. Before enabling, configure
// a real AdSense slot and a Google-certified TCF CMP in the publisher account.
export const ads_enabled = false;
export const AD_CLIENT = 'ca-pub-6985995128507886';
export const AD_SCRIPT = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${AD_CLIENT}`;
export const NOADS_KEY = 'noaitell:noads';
type AdsQueue = Array<Record<string, unknown>> & { pauseAdRequests?: number };
type AdWindow = Window & { adsbygoogle?: AdsQueue };

export function adsBlocked(search: string, storage?: Pick<Storage, 'getItem' | 'setItem'>): boolean {
  const value = new URLSearchParams(search).get('noads');
  try {
    if (value === '1' || value === '0') storage?.setItem(NOADS_KEY, value);
    return value === '1' || (value !== '0' && storage?.getItem(NOADS_KEY) === '1');
  } catch { return true; } // A failed read/write cannot establish a safe reset.
}

export function initAds(win: AdWindow = window, doc: Document = document): boolean {
  let storage: Storage | undefined;
  try { storage = win.localStorage; } catch { /* fail closed below */ }
  const blocked = adsBlocked(win.location.search, storage);
  if (win.location.hostname !== 'noaitell.com' || blocked || !storage || (win.navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true) return false;
  if (doc.querySelector('script[data-noaitell-ads]')) return false;
  const queue = win.adsbygoogle = win.adsbygoogle || [] as unknown as AdsQueue;
  queue.pauseAdRequests = 1;
  const script = doc.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.dataset.noaitellAds = 'review';
  script.src = AD_SCRIPT;
  doc.head.append(script);
  return true;
}

/** Called only by the certified CMP after an explicit, valid consent decision.
 * The account's actual slot ID is configuration, never a guessed publisher value.
 * No slot is mounted on pricing or policy pages, or near workbench actions.
 */
export function mountAdSlot(slot: string, consentGranted: boolean, win: AdWindow = window, doc: Document = document, enabled: boolean = ads_enabled): boolean {
  if (!enabled || !consentGranted || !/^\d+$/.test(slot) || !doc.querySelector('#app') || !doc.querySelector('script[data-noaitell-ads]') || doc.querySelector('[data-noaitell-ad-slot]')) return false;
  let storage: Storage | undefined;
  try { storage = win.localStorage; } catch { return false; }
  if (win.location.hostname !== 'noaitell.com' || adsBlocked(win.location.search, storage) || (win.navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true) return false;
  const content = doc.querySelector('article.page-content');
  if (!content) return false;
  const section = doc.createElement('section');
  section.className = 'page-content ad-placement';
  section.dataset.noaitellAdSlot = slot;
  section.setAttribute('aria-label', 'Advertisement');
  const label = doc.createElement('p');
  label.textContent = 'Advertisement';
  const ad = doc.createElement('ins');
  ad.className = 'adsbygoogle';
  ad.style.display = 'block';
  ad.dataset.adClient = AD_CLIENT;
  ad.dataset.adSlot = slot;
  ad.dataset.adFormat = 'auto';
  ad.dataset.fullWidthResponsive = 'true';
  section.append(label, ad);
  content.after(section);
  const queue = win.adsbygoogle = win.adsbygoogle || [] as unknown as AdsQueue;
  queue.pauseAdRequests = 0;
  queue.push({});
  return true;
}

/** Adapter boundary for an operator-configured Google-certified CMP. The adapter
 * dispatches this event only after validating its TCF result, and on withdrawal.
 * No home-grown banner or geographic guess is used as a consent substitute.
 */
export function installAdPlacementBridge(win: AdWindow = window, doc: Document = document, enabled: boolean = ads_enabled): void {
  if (!enabled) return;
  win.addEventListener('noaitell:ad-consent', event => {
    const choice = (event as CustomEvent<{ slot?: string; consentGranted?: boolean }>).detail;
    if (choice?.consentGranted === true) {
      mountAdSlot(choice.slot ?? '', true, win, doc, enabled);
    } else {
      if (win.adsbygoogle) win.adsbygoogle.pauseAdRequests = 1;
      doc.querySelector('[data-noaitell-ad-slot]')?.remove();
    }
  });
}
