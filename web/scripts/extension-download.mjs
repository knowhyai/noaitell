import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { zipSync } from 'fflate';

const fileName = 'noaitell-chrome.zip';
const files = [
  'manifest.json', 'popup.html', 'popup.css', 'popup.js', 'engine.js',
  'icons/icon16.png', 'icons/icon32.png', 'icons/icon48.png', 'icons/icon128.png',
];

export function extensionDownload(extensionRoot) {
  const archive = () => zipSync(Object.fromEntries(files.map(name => [
    name, [readFileSync(resolve(extensionRoot, name)), { mtime: new Date(2020, 0, 1) }],
  ])));
  return {
    name: 'noaitell-extension-download',
    configureServer(server) {
      server.middlewares.use('/' + fileName, (_request, response) => {
        response.setHeader('Content-Type', 'application/zip');
        response.end(archive());
      });
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName, source: archive() });
    },
  };
}
