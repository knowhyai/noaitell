# 网页版（web/）
NoAITell 网站本体，部署目标 noaitell.com（纯静态、浏览器本地运行、不上传文本）。
- 本目录是检测引擎的源头：引擎写成无 DOM 依赖的纯模块（engine/），extension/ 与 skill/ 复用同一套规则与引擎。
- 需求与验收以仓库根目录 SPEC.md、UI.md、RULES.md 为准。
- 落地页与各关键词内页（ai tell checker / remove em dashes / ai text cleaner 及各助手残留页）也在此目录内实现，视觉规范遵循 landing-page-design skill。

## Static pages and local preview

Run `npm run dev` from `web/` for a local preview. Run `npm run build` for the production `dist/` directory, or `npm test` to build and run all Vitest checks.

Edit page copy in `content/pages/<slug>.json` (`home.json` for `/`). Each record owns its title, H1, description, explanatory HTML and tool visibility. `scripts/pages.mjs` writes the HTML entry points and sitemap; Vite discovers its inputs from the same registry. Generated HTML includes all explanatory text before JavaScript runs. The client mounts the cleaner only inside `#app`.

`public/_redirects` consolidates the former cleaner alias into `/` and the former Gemini alias into `/gemini-ai-watermark/`. Add new pages to the content directory rather than copying an existing HTML shell. Build output uses canonical URLs under `https://noaitell.com`.

The free quota counts successful cleaning requests, not scans, with three uses per local calendar day and 500 words per use. Only the date and count are persisted in localStorage; this browser-only limit is not a server-enforced entitlement. Pro plans and Creem payments are previews, with disabled upgrade buttons. Accounts, payment processing and backend storage are reserved for phase 2.

Cloudflare Pages configuration is in `wrangler.toml`; use `web/` as the project root and `npm run build` as the build command. Deployment and DNS changes are separate steps and have not been performed.

Launch build: run `npm ci`, `npm run build`, and `npx vitest run` from web/.
Tests build the static output once before checking it. Page content is maintained in
content/pages/*.json; scripts/pages.mjs renders HTML during development and builds.
The Vite entry list comes from that content catalog. Duplicate legacy routes are
301 redirects in public/_redirects and are omitted from the sitemap.

Cloudflare Pages: project name noaitell, build command npm run build, root directory
web, output directory dist. wrangler.toml declares the output directory.
Deployment and DNS changes are separate manual operations; this work does neither.

The free allowance is three cleanings per local calendar day, 500 segmented words
per cleaning. Only the date and count are stored in localStorage; drafts are not saved.
Scanning does not spend an allowance. Pro checkout is disabled. No account, webhook,
D1 database, payment credentials, or text upload endpoint is included.

Optional measurement (static build): set `VITE_GA4_ID`, `VITE_CLARITY_ID`, and/or
`VITE_GSC_VERIFICATION` in Cloudflare Pages build environment variables, then
rebuild. See `.env.example`. Empty values emit no corresponding tags or external
scripts. No identifiers are included by default. The cleaner is masked from
Clarity recordings. Pro requests are positioned as previews and notifications
open the visitor's email app; there is no backend or website email database.

## Static i18n framework

Locales are declared in `content/locales.json` as a list of records
`{code, name, enabled, indexable, htmlLang}`:

- `code` is a lowercase url-safe identifier. `en` is the default locale and the
  only one required; when enabled alone it is served at the root and all URLs
  stay unchanged. Currently only `en` is enabled.
- `htmlLang` is the value used for `<html lang>` and for `hreflang` attributes.
- `indexable: false` marks the whole locale as not ready for search engines:
  its pages get `<meta name="robots" content="noindex">` and are excluded from
  the sitemap and from hreflang alternate groups. A disabled locale is skipped
  entirely at build time, and its content is never generated or shipped.

English page files stay in `content/pages/<slug>.json` (`home.json` for `/`).
Any other enabled locale builds from a full independent copy set under
`content/locales/<code>/` using the same record shape. Translations are never
derived from or merged back into English at build time: a non-en page without
its own file under `content/locales/<code>/` is simply not generated for that
locale, and English content is never used as a fallback for it.

Build-time behavior driven by the config:

- Pages of a non-en enabled locale are written to `/<code>/<slug>/` (the locale
  home page is `/<code>/`) and get `<html lang>` plus a canonical URL for that
  path. Vite picks up the extra HTML inputs from the same page catalog.
- The header language switcher (`nav.lang-switcher`) is rendered only when more
  than one locale is enabled; each entry links to the same page in another
  locale (falling back to that locale's home page) and the current locale is
  marked with `aria-current="true"`. Navigation, guide and footer links point at
  the same-locale page when it exists, otherwise at the English page.
- `hreflang` alternate `<link rel="alternate">` tags (including
  `hreflang="x-default"` pointing at the English page) are emitted only for
  pages that exist in two or more indexable enabled locales. A page that exists
  in a single locale gets no alternates at all — with only `en` enabled the
  built output therefore contains none.
- `public/sitemap.xml` lists every page of every enabled, indexable locale and
  adds `xhtml:link rel="alternate" hreflang=...` entries (including
  `x-default`) to the `<url>` records of pages that exist in multiple such
  locales.

Content policy for any new locale: copies must keep the established product
positioning — the tool cleans formatting artifacts and helps the user review
any writing pattern themselves so the result sounds natural. New or translated
copy must never claim to trick, evade, or defeat plagiarism or writing-pattern
checks, and must not promise full watermark removal.

`scripts/i18n.test.ts` covers config validation, the one-locale switcher
behavior, and per-locale page generation, hreflang, noindex and sitemap output
using a temporary fixture directory; no second locale exists in real content.

## R2: X-Ray view, one-click examples and local files

The workbench (`src/main.ts`) has a third tab, **X-Ray**, a read-only rendering of the source text
in which each invisible character becomes a labeled badge (`[ZWSP]`, `[NNBSP]`, `[SHY]`, `[MSWM]` for
the documented Microsoft sequence) with its code point, and every other finding a soft mark.

- `src/xray.ts` only lays out and escapes what `analyze()` already found; it detects nothing. The
  badge labels come from the catalogue next to the `invisible` pattern in `src/engine/characters.ts`,
  so detection, cleaning and display share one definition of "invisible".
- A category pill bar (invisible characters / unusual spaces / typography and dashes / total changes)
  shows live counts and what the last cleaning changed in each category. Its text states that
  statistical watermarks cannot be found or removed by character cleaning.
- Previews stop at 100,000 characters or 3,000 marks and say so; the counts always cover the whole text.
  The panel is only built while its tab is shown, and never draws marks for stale text.
- Three examples in `src/examples.ts` load with X-Ray open; `Clear` resets the workbench.
- `src/files.ts` handles `.txt` and `.md` files (up to 20, 2 MB each) read in the browser with
  `Blob.arrayBuffer()`. Nothing is uploaded. Inspecting is free; **cleaning a file goes through the
  same daily allowance and 500-word limit as pasted text**, because that limit is what the Free plan
  promises and batch scale is a Pro feature. Cleaned files download as `<name>-cleaned.<ext>`, one by
  one, merged, or as a text report.

Tests: `src/engine/golden.test.ts` hashes 751 pseudo-random inputs against values recorded before the
R2 engine performance work (the engine used to be quadratic on long text: exempt-range lookups,
joiners and ordinal markers), so any change in detection or cleaning output fails there.
`src/xray.test.ts`, `src/examples.test.ts`, `src/files.test.ts`, `src/main-r2.test.ts` and
`src/style.test.ts` cover the X-Ray layout, escaping, examples, file handling, the workbench and
WCAG AA contrast of the new controls in both themes. `scripts/seo.test.ts` checks the whole build:
canonical and `og:url` on every page, trailing-slash internal links with no dead links, sitemap and
`llms.txt` against the 17 routes, and FAQPage / SoftwareApplication structured data.

After changing anything under `src/engine/`, rebuild and test the other two consumers so all three
stay on one engine: `cd extension && npm run build && npm test` and `cd skill && npm run build && npm test`.

## R3: English findings and advertising review

`src/finding-copy.ts` owns English display copy for every current rule, including experimental
rules. Cards and X-Ray descriptions use this layer; the shared engine, extension and CLI reports
retain their existing output. Source excerpts remain verbatim, including Chinese text. Real DOM
tests exercise all three examples, input, X-Ray and cleaning, and exempt only source/result text
from the English UI assertion.

`public/ads.txt` authorizes the supplied Google publisher. `scripts/consent.mjs` initializes
Consent Mode v2 synchronously before optional tags: all four signals default to denied worldwide,
with explicit defaults for the 32 EEA/UK/Swiss regions. GPC also keeps them denied.
`src/ads.ts` loads the async review script only on the exact `noaitell.com` hostname. It pauses
AdSense requests before loading, blocks GPC and unavailable storage, and supports the persistent
`?noads=1` opt-out / `?noads=0` reset. Resetting the opt-out never grants consent.

`ads_enabled = false` keeps every placement absent during review. The future manual placement
is below article content on tool pages only. The switch is deliberately insufficient to invent
account configuration: before serving ads, the operator must supply a real AdSense slot, disable
Auto ads/overlays in the publisher account, and configure a Google-certified TCF CMP. Its adapter
must validate the TCF result, update Consent Mode, then dispatch
`new CustomEvent('noaitell:ad-consent', { detail: { slot: actualSlotId, consentGranted: true } })`.
After switching `ads_enabled` to true, that adapter can mount one labeled slot; withdrawal with
`consentGranted: false` pauses requests and removes it. No CMP, slot ID or approval is fabricated
by this repository. Consent Mode is not a CMP or evidence of AdSense approval.

Policy references: [Google consent defaults](https://developers.google.com/tag-platform/security/guides/consent),
[certified CMP requirements](https://support.google.com/adsense/answer/13554116?hl=en),
[required privacy disclosures](https://support.google.com/adsense/answer/1348695?hl=en), and
[pausing ad requests](https://support.google.com/adsense/answer/9042142?hl=en).

Browser verification uses `scripts/qa-r3.mjs` against `vite preview`; `scripts/qa-ads-r3.mjs`
serves intercepted requests directly from the local `dist/` files.
Set `PLAYWRIGHT_MODULE` to an installed Playwright module, `QA_CHROME` to the Chrome executable,
and optionally `QA_ORIGIN` / `QA_OUTPUT`. The advertising scenarios intercept all requests and
serve the local build under simulated hosts; they never visit production or request real ads.
NoAITell's footer, publisher schema and `llms.txt` present the independent brand without a
network-wide tools link matrix. The existing support email remains available.
