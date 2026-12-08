// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { unzipSync, zipSync } from 'fflate';
import { inspectLocalFile, inspectOfficeProperties } from './file-hygiene';
import { inspectPdf } from './pdf-metadata';

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const pack = (files: Record<string, string>) => zipSync(Object.fromEntries(
  Object.entries(files).map(([name, body]) => [name, encoder.encode(body)]),
));
const xml = (name: string, body: string, ns: string) => `<${name} xmlns="${ns}">${body}</${name}>`;
const xs = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const drawing = 'http://schemas.openxmlformats.org/drawingml/2006/main';
const officeProps = {
  '[Content_Types].xml': '<Types><Override PartName="/docProps/core.xml"/><Override PartName="/docProps/app.xml"/><Override PartName="/docProps/custom.xml"/><Override PartName="/xl/workbook.xml"/></Types>',
  '_rels/.rels': '<Relationships><Relationship Target="docProps/core.xml"/><Relationship Target="./docProps/custom.xml"/><Relationship Target="xl/workbook.xml"/></Relationships>',
  'docProps/core.xml': '<coreProperties><creator>Ada</creator><lastModifiedBy>Marie</lastModifiedBy></coreProperties>',
  'docProps/app.xml': '<Properties><Company>Example</Company></Properties>',
  'docProps/custom.xml': '<Properties><property name="Generator">Editorial Bot</property></Properties>',
};
const body = (result: Record<string, Uint8Array>, name: string) => decoder.decode(result[name]);

function makePdf(info = '/Author (Ada \\(proof\\)) /Title <FEFF004100200054> /Producer (Maker)', trailer = '', metadataDictionary = '', extra = '') {
  const content = 'BT /F1 24 Tf 50 700 Td (Visible page) Tj ET\n% /Author (page-stream)\n';
  const xmp = '<?xpacket begin="x"?>\n<x:xmpmeta xmlns:x="adobe:ns:meta/"><secret>Private</secret></x:xmpmeta>\n<?xpacket end="w"?>';
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Metadata 6 0 R >>',
    '<< /Type /Pages /Count 1 /Kids [3 0 R] >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>',
    `<< /Length ${content.length} >>\nstream\n${content}endstream`,
    `<< ${info} >>`,
    `<< /Type /Metadata /Subtype /XML /Length ${xmp.length} ${metadataDictionary} >>\nstream\n${xmp}\nendstream`,
    ...(extra ? [extra] : []),
  ];
  let pdf = '%PDF-1.7\n';
  const offsets: number[] = [];
  objects.forEach((object, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.map(offset => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R ${trailer} >>\nstartxref\n${xref}\n%%EOF\n`;
  return { bytes: encoder.encode(pdf), pdf, offsets, xref };
}

afterEach(() => vi.unstubAllGlobals());
describe('local multiformat hygiene', () => {
  it('removes XLSX properties and their references, preserving formulas, styling and other parts', () => {
    const source = {
      ...officeProps,
      'xl/workbook.xml': xml('workbook', '', xs),
      'xl/sharedStrings.xml': xml('sst', '<si><r><rPr><b/></rPr><t>A\u200BB</t></r></si>', xs),
      'xl/worksheets/sheet1.xml': xml('worksheet', '<sheetData><row><c t="inlineStr"><is><t>C\u202ED</t></is></c><c><f>SUM(A2:A4)</f><v>5</v></c></row></sheetData>', xs),
      'xl/charts/chart1.xml': '<untouched/>',
    };
    const inspection = inspectLocalFile(pack(source), '.xlsx');
    expect(inspection.findings.map(item => item.label)).toEqual(['docProps/core.xml', 'docProps/app.xml', 'docProps/custom.xml', 'U+200B', 'U+202E']);
    expect(inspection.findings[0].detail).toContain('creator: Ada');
    const cleaned = unzipSync(inspection.clean());
    expect(Object.keys(cleaned).some(name => /docProps\//.test(name))).toBe(false);
    expect(body(cleaned, '[Content_Types].xml')).toContain('/xl/workbook.xml');
    expect(body(cleaned, '[Content_Types].xml')).not.toContain('docProps');
    expect(body(cleaned, '_rels/.rels')).not.toContain('docProps');
    expect(body(cleaned, 'xl/sharedStrings.xml')).toContain('<rPr><b/></rPr><t>AB</t>');
    expect(body(cleaned, 'xl/worksheets/sheet1.xml')).toContain('<t>CD</t>');
    expect(body(cleaned, 'xl/worksheets/sheet1.xml')).toContain('<f>SUM(A2:A4)</f><v>5</v>');
    expect(body(cleaned, 'xl/charts/chart1.xml')).toBe(source['xl/charts/chart1.xml']);
    expect(inspectLocalFile(inspection.clean(), '.xlsx').findings).toEqual([]);
  });

  it('scrubs PPTX slide text while keeping presentation and media bytes unchanged', () => {
    const source = {
      ...officeProps,
      'ppt/presentation.xml': '<presentation/>',
      'ppt/slides/slide1.xml': `<p:sld xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="${drawing}"><a:r><a:rPr lang="en-US"/><a:t>Slide\u2060 One</a:t></a:r></p:sld>`,
      'ppt/slideLayouts/slideLayout1.xml': '<layout/>',
      'ppt/media/image1.png': 'synthetic-media',
    };
    const inspection = inspectLocalFile(pack(source), '.pptx');
    expect(inspection.findings.at(-1)).toEqual({ label: 'U+2060', detail: '1 invisible match' });
    const cleaned = unzipSync(inspection.clean());
    expect(body(cleaned, 'ppt/slides/slide1.xml')).toContain('<a:rPr lang="en-US"/><a:t>Slide One</a:t>');
    for (const name of ['ppt/presentation.xml', 'ppt/slideLayouts/slideLayout1.xml', 'ppt/media/image1.png']) {
      expect(body(cleaned, name)).toBe(source[name as keyof typeof source]);
    }
  });

  it('rejects invalid Office packages and avoids making edits to signed files', () => {
    expect(() => inspectLocalFile(pack({ '[Content_Types].xml': '<Types/>' }), '.xlsx')).toThrow('Office package');
    expect(() => inspectLocalFile(pack({ '[Content_Types].xml': '<Types/>', 'xl/workbook.xml': '', 'xl/sharedStrings.xml': '<!DOCTYPE a><a/>' }), '.xlsx')).toThrow('doctype');
    const signed = inspectLocalFile(pack({ '[Content_Types].xml': '<Types/>', 'xl/workbook.xml': '', '_xmlsignatures/sig.xml': '' }), '.xlsx');
    expect(signed.blocked).toBe(true);
    expect(() => signed.clean()).toThrow('Signed Office');
    expect(inspectOfficeProperties(unzipSync(pack(officeProps))).findings).toHaveLength(3);
  });

  it('removes SVG metadata and generated comments without leaving the browser', () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const text = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><!-- generated --><metadata><rdf:RDF>secret</rdf:RDF></metadata><path d="M0 0h10"/><text>Title\u200B</text><image href="https://example.invalid/private.png"/></svg>';
    const inspection = inspectLocalFile(encoder.encode(text), '.svg');
    expect(inspection.findings.map(item => item.label)).toEqual(['metadata', 'XML comment', 'U+200B']);
    const cleaned = decoder.decode(inspection.clean());
    expect(cleaned).toContain('<path d="M0 0h10"/><text>Title</text>');
    expect(cleaned).not.toMatch(/secret|generated/);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('preserves executable HTML source and rendering markup, removing metadata and invisible entities', () => {
    const code = '<script>const example = "<meta name=generator>";</script>';
    const html = `<!DOCTYPE html><meta content="Example > 1" NAME=Generator>${code}<!-- created by Example --><p class="hero">a\u200Bb&#x202e;c &amp; d</p><svg><metadata>secret</metadata><path d="M0 0"/></svg><!--[if IE]>view<![endif]-->`;
    const inspection = inspectLocalFile(encoder.encode(html), '.html');
    expect(decoder.decode(inspection.clean())).toBe(`<!DOCTYPE html>${code}<p class="hero">abc &amp; d</p><svg><path d="M0 0"/></svg><!--[if IE]>view<![endif]-->`);
    expect(inspection.findings).toHaveLength(5);
  });

  it('cleans bidi, zero-width and Unicode tag characters in Markdown and text', () => {
    const text = '# A\u200B\u202E\u{E0061}\n\n[link](https://example.com)\n\n👩‍💻';
    for (const ext of ['.md', '.txt']) {
      const inspection = inspectLocalFile(encoder.encode(text), ext);
      expect(decoder.decode(inspection.clean())).toBe('# A\n\n[link](https://example.com)\n\n👩‍💻');
      expect(inspection.findings.map(item => item.label)).toEqual(['U+200B', 'U+202E', 'U+E0061']);
    }
  });

  it('removes standalone Markdown metadata without stripping fenced HTML examples', () => {
    const text = '# Example\n\n<!-- internal author -->\n<meta name="generator" content="Internal">\n\n```html\n<!-- public example -->\n```\n';
    const inspection = inspectLocalFile(encoder.encode(text), '.md');
    const result = decoder.decode(inspection.clean());
    expect(result).toContain('```html\n<!-- public example -->\n```');
    expect(result).not.toMatch(/internal author|Internal/);
    expect(inspection.findings).toHaveLength(2);
  });

  it('scrubs PDF Info and XMP at exactly the original offsets without touching page streams', () => {
    const { bytes, pdf, xref, offsets } = makePdf();
    const inspected = inspectPdf(bytes);
    expect(inspected.blocked).toBe(false);
    expect(inspected.findings.map(item => item.label)).toEqual(['/Author', '/Title', '/Producer', 'XMP packet']);
    expect(inspected.findings[0].detail).toBe('Ada (proof)');
    expect(inspected.findings[1].detail).toBe('A T');
    const output = inspected.clean();
    const cleaned = decoder.decode(output);
    expect(output.length).toBe(bytes.length);
    expect(cleaned.slice(xref)).toBe(pdf.slice(xref));
    expect(cleaned.slice(offsets[3], offsets[4])).toBe(pdf.slice(offsets[3], offsets[4]));
    offsets.forEach((offset, i) => expect(cleaned.slice(offset)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
    expect(cleaned).not.toMatch(/Ada|Private|Maker|xmpmeta/);
    expect(inspectPdf(output).findings).toEqual([]);
    expect(decoder.decode(bytes)).toBe(pdf);
  });

  it('declines encrypted, signed and compressed-object PDFs and reports compressed XMP', () => {
    expect(inspectPdf(makePdf(undefined, '/Encrypt 7 0 R').bytes)).toMatchObject({ blocked: true, warnings: [expect.stringContaining('encrypted')] });
    expect(inspectPdf(makePdf(undefined, '', '', '<< /Type /Sig /ByteRange [0 50] >>').bytes).blocked).toBe(true);
    expect(inspectPdf(makePdf(undefined, '', '', '<< /Type /ObjStm /N 2 /First 7 >>').bytes)).toMatchObject({ blocked: true, warnings: [expect.stringContaining('ObjStm')] });
    const filtered = inspectPdf(makePdf(undefined, '', '/Filter /FlateDecode').bytes);
    expect(filtered.warnings).toEqual(['Compressed XMP was left intact.']);
    expect(decoder.decode(filtered.clean())).toContain('Private');
  });
});
