import { cleanInvisibleChars } from './ai-tell-engine';

const blocks = new Set(['address', 'article', 'blockquote', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'p', 'pre', 'section', 'tr']);
const ignored = new Set(['script', 'style', 'template', 'noscript', 'svg', 'math', 'iframe', 'object', 'head']);

export function plainTextFromHtml(html: string, doc: Document = document) {
  const template = doc.createElement('template');
  // A template is inert. Pasted links, images and other markup never enter the active document.
  template.innerHTML = html;
  const output: string[] = [];
  const visit = (node: Node, preserveSpace = false) => {
    if (node.nodeType === 3) {
      const text = node.textContent ?? '';
      output.push(preserveSpace ? text : text.replace(/[ \t\r\n]+/g, ' '));
      return;
    }
    if (node.nodeType !== 1) return;
    const element = node as HTMLElement;
    const name = element.localName;
    if (ignored.has(name) || element.hidden || element.style?.display === 'none' || element.style?.visibility === 'hidden') return;
    if (name === 'br') { output.push('\n'); return; }
    if (blocks.has(name)) output.push('\n\n');
    for (const child of element.childNodes) visit(child, preserveSpace || name === 'pre');
    if (blocks.has(name)) output.push('\n\n');
    if (name === 'td' || name === 'th') output.push('\t');
  };
  for (const node of template.content.childNodes) visit(node);
  return cleanInvisibleChars(output.join('')).text.replace(/^[ \t]+|[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}
