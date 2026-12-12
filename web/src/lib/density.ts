import { editorialSentences } from './editorial-sentences';

export const densityRules = [
  { id: 'evidence-desert', weight: 'structure', label: 'Long passage without specifics',
    reason: 'This stretch offers few concrete points of reference.',
    suggestion: 'Add a real example, measurement or your own judgment.',
    guidanceZh: '补一个真实场景、实测数字或你自己的判断。' },
  { id: 'circular-restatement', weight: 'structure', label: 'Repeated point',
    reason: 'Several sentences repeat the same framing with little new detail.',
    suggestion: 'Keep the clearest sentence. Replace repetition with a new fact or consequence.',
    guidanceZh: '保留最清楚的一句，删去重复铺陈，或补充新的事实和影响。' },
] as const;

export const excerpt = (value: string) => value.slice(0, 120).replace(/[\uD800-\uDBFF]$/, '');

type Span = { start: number; end: number };
type Paragraph = Span & { size: number };
type Finding = Span & { ruleId: typeof densityRules[number]['id']; size: number };
const concrete = /\d|《|「|『|“|”|"|[一二三四五六七八九十百千两]+(?:分钟|小时|个月|公里|毫秒|元钱)|例如|比如|举个例子|实测|亲历|我(?:曾|用|把|在|发现|遇到|看到|建议|不赞成)|(?:张|李|王|刘|陈|赵|林|吴|周|杨)[\p{Script=Han}]{1,2}(?:说|写道|发现|提出)|张三|李四|小王|小李|微信|飞书|钉钉|知乎|小米|华为|腾讯|阿里巴巴|\b(?:for example|for instance|my experience|I (?:used|noticed|watched|remember|believe|would)|we (?:used|observed|noticed))\b|\b[\w.-]+\/[\w.-]+/iu;
const named = /\b(?:[A-Z]{2,}|[A-Z][a-z]+[A-Z]\w*|[A-Z][a-z]+ [A-Z][a-z]+|Cloudflare|Waffo|Notion|Slack|Linear|Python|React|Apple|Google|Microsoft|Windows|Excel|Cursor)\b/;
const abstract = /效率提升|提升效率|提高效率|优化流程|流程优化|非常重要|至关重要|关键在于|核心在于|持续改进|更好地|有效提升|\b(?:improv(?:e|ing) efficiency|optimi[sz](?:e|ing) (?:the )?(?:process|workflow)|very important|the key is|it is (?:important|essential|critical)|plays? a (?:key|vital) role)\b/gi;

function circular(value: string, offset: number, zh: boolean, size: number): Span | undefined {
  const seen = new Map<string, { start: number; count: number }>();
  const sentences = editorialSentences(value, offset);

  for (const sentence of sentences) {
    const phrases = new Set(Array.from(sentence.text.matchAll(abstract), m => m[0].toLowerCase()));
    for (const phrase of phrases) {
      const entry = seen.get(phrase) ?? { start: sentence.start + sentence.text.toLowerCase().indexOf(phrase), count: 0 };
      seen.set(phrase, entry);
      if (++entry.count === 3) return { start: entry.start, end: sentence.start + sentence.text.trimEnd().length };
    }
  }
  if (size < (zh ? 300 : 180)) return;
  // English needs a repeated lead or abstract framing as well as low novelty.
  const leads = new Map<string, number>();
  if (!zh && !seen.size) {
    for (const sentence of sentences) {
      const lead = sentence.text.trimStart().toLowerCase().match(/^[a-z]+ [a-z]+ [a-z]+\b/)?.[0];
      if (lead) leads.set(lead, (leads.get(lead) ?? 0) + 1);
    }
    if (![...leads.values()].some(count => count >= 3)) return;
  }
  const tokens = zh ? value.match(/\p{Script=Han}/gu) ?? [] :
    value.toLowerCase().match(/[a-z]{3,}/g)?.filter(word => !/^(the|and|for|that|with|this|are|from|can)$/.test(word)) ?? [];
  const pairs = tokens.slice(1).map((token, i) => tokens[i] + ' ' + token);
  if (pairs.length >= 60 && new Set(pairs).size / pairs.length < 0.32)
    return { start: offset, end: offset + value.length };
}

// A protected fragment exempts its entire paragraph. Never join runs across
// a quote, code block, heading, list, example or grounded paragraph.
export function densityCues(text: string, prose: { start: number; text: string }[], anchors: Span[], zh: boolean) {
  const findings: Finding[] = [];
  let run: Paragraph[] = [];
  const flush = () => {
    if (!run.length) return;
    const size = run.reduce((sum, p) => sum + p.size, 0);
    const long = run.filter(p => p.size >= (zh ? 150 : 120));
    const ranges = long.length ? long : size >= (zh ? 220 : 180)
      ? [{ start: run[0].start, end: run[run.length - 1].end, size }] : [];
    for (const p of ranges) findings.push({ ...p, ruleId: 'evidence-desert' });
    const start = run[0].start;
    const repeat = size >= (zh ? 150 : 120) && circular(text.slice(start, run[run.length - 1].end), start, zh, size);
    if (repeat) findings.push({ ...repeat, ruleId: 'circular-restatement', size });
    run = [];
  };
  let part = 0, anchor = 0;
  for (const line of text.matchAll(/[^\r\n\u2028\u2029]+/g)) {
    const value = line[0].trim();
    if (!value) continue;
    const start = line.index! + line[0].length - line[0].trimStart().length;
    const end = start + value.length;
    while (part < prose.length && prose[part].start + prose[part].text.length <= start) part++;
    while (anchor < anchors.length && anchors[anchor].end <= start) anchor++;
    const segment = prose[part];
    if (!segment || segment.start > start || segment.start + segment.text.length < end ||
        anchors[anchor]?.start < end || /^[>#|*+-]/.test(value) || concrete.test(value) || named.test(value) ||
        (zh ? /[A-Za-z]{2,}/ : /[a-z] [A-Z][a-z]+\b/).test(value)) {
      flush();
      continue;
    }
    const size = value.match(zh ? /\p{Script=Han}/gu : /[a-z]+(?:['’-][a-z]+)*/gi)?.length ?? 0;
    if (size) run.push({ start, end, size });
  }
  flush();
  return findings;
}
