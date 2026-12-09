import { defineConfig } from 'vitest/config';
import { loadEnv, type HtmlTagDescriptor } from 'vite';
import { analyticsTags } from './scripts/analytics.mjs';
import { imageTool } from './scripts/image-workbench.mjs';
import { extensionDownload } from './scripts/extension-download.mjs';
import { resolve } from 'node:path';
import { pages, generatePages, root, localePagePath, watermarkTimelineSlugs } from './scripts/pages.mjs';
generatePages();
export default defineConfig(({ mode }) => ({
  plugins: [extensionDownload(resolve(root, '../extension')), {
    name: 'page-privacy-and-analytics',
    transformIndexHtml: {
      order: 'post',
      handler(html, context) {
        const env = loadEnv(mode, root, 'VITE_');
        const slug = context.path.split('/').filter(Boolean)[0];
        const image = imageTool(slug);
        const localWorkbench = context.path === '/' || context.path === '/index.html';
        const tags: HtmlTagDescriptor[] = analyticsTags(image || localWorkbench ? { VITE_GSC_VERIFICATION: env.VITE_GSC_VERIFICATION } : env)
          .map(tag => ({ ...tag, injectTo: 'head' as const }));
        if (localWorkbench || ['integrations', 'vs', 'pricing', 'mcp'].includes(slug)) {
          // Keep the keyboard outline available from the first paint.
          tags.push({ tag: 'style', attrs: { 'data-keyboard-focus': '' },
            children: 'a:focus-visible,button:focus-visible,input:focus-visible,select:focus-visible,textarea:focus-visible,summary:focus-visible,[role="button"]:focus-visible,[tabindex]:focus-visible{outline:2px solid var(--accent);outline-offset:2px}',
            injectTo: 'head-prepend' });
        }
        if (localWorkbench || watermarkTimelineSlugs.includes(slug)) {
          // Paint the HTML fallback only if the editor script cannot load.
          // The access fetch stays asynchronous and does not delay rendering.
          const workbench = context.bundle && Object.values(context.bundle).find(chunk =>
            chunk.type === 'chunk' && chunk.moduleIds.includes(resolve(root, 'src/main.ts')));
          if (workbench) {
            const script = `<script type="module" crossorigin src="/${workbench.fileName}"`;
            html = html.replace(script, script.replace('type="module"', 'type="module" blocking="render"'));
          }
        }
        if (localWorkbench) {
          tags.unshift({ tag: 'meta', attrs: {
            'http-equiv': 'Content-Security-Policy',
            'data-local-workbench': '',
            content: "connect-src 'none'; script-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; frame-src 'self'; object-src 'none'; form-action 'none'; base-uri 'none'",
          }, injectTo: 'head-prepend' });
        }
        if (!image) return { html, tags };

        // Keep the existing entry/asset graph stable for the protected pages, but
        // leave the shared site's analytics and ads bootstrap off image routes.
        const siteChunk = context.bundle && Object.values(context.bundle).find(chunk =>
          chunk.type === 'chunk' && chunk.moduleIds.includes(resolve(root, 'src/site.ts')));
        html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>/g, (tag, source: string) => {
          const path = source.split('?')[0];
          return path === '/src/site.ts' || path === `/${siteChunk?.fileName}` ? '' : tag;
        });

        if (context.bundle) {
          tags.unshift({ tag: 'meta', attrs: {
            'http-equiv': 'Content-Security-Policy',
            content: "connect-src 'none'; script-src 'self' 'unsafe-inline'; img-src 'self' blob:; object-src 'none'; form-action 'none'; base-uri 'none'",
          }, injectTo: 'head-prepend' });
        }
        return { html, tags };
      },
    },
  }],
  // DOM suites and the large golden corpus share this machine with other worktrees.
  // Bound concurrency rather than relaxing timeouts or performance assertions.
  test: { globalSetup: [resolve(root, 'scripts/test-setup.mjs')], maxWorkers: 2, minWorkers: 1 },
  build: { rollupOptions: { input: Object.fromEntries(pages.map(p => {
    const locale = p.locale || 'en';
    const key = (locale === 'en' ? '' : locale + '-') + (p.slug || 'home');
    const dir = localePagePath(locale, p.slug).replace(/^\/|\/$/g, '');
    return [key, resolve(root, dir, 'index.html')];
  })) } },
}));
