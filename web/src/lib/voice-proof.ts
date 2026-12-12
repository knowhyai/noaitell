import { densityRules } from './density';
import { frameRules } from './editorial-frames';
import { editorialSentences } from './editorial-sentences';

export const voiceGuard = (zh: boolean) => zh ? '保留作者的个人立场、诚实的保留意见与具体例子。别把鲜明观点磨成中性的公关套话。'
      : "Preserve the author's personal stance, honest caveats, and concrete examples. Do not sand down sharp opinions into neutral corporate prose.";

export const voiceRules = [
  ...frameRules,
  ...densityRules,
  { id: 'unlinked-claims', weight: 'structure', priority: 2, label: 'Missing link',
    reason: 'Two short claims leave the relationship implicit.',
    suggestion: 'Explain the mechanism with “because”, “although” or “which means”, or separate unrelated claims.',
    guidanceZh: '用“因为”“虽然”或“也就是说”讲清两句之间的关系。无关的判断请分开写。' },
  { id: 'phantom-authority', weight: 'structure', label: 'Unnamed source',
    reason: 'The reader cannot identify the source of this claim.',
    suggestion: 'Cite the exact study or data. If this is your opinion, own it with “I think”.',
    guidanceZh: '标明具体研究或数据来源。如果是个人判断，直接写“我观察到”。' },
  { id: 'ornate-filler', weight: 'structure', label: 'Abstract metaphor',
    reason: 'A metaphor may obscure the actual relationship.',
    suggestion: 'Name what connects or depends on what. Cite the data or state your own view.',
    guidanceZh: '写清具体联系或依赖，注明数据来源或改为自己的观察。' },
  { id: 'missing-actor', weight: 'structure', label: 'Missing actor',
    reason: 'The outcome leaves responsibility unclear.',
    suggestion: 'Name who decided or acted and what caused the change, if known.',
    guidanceZh: '如果已知，写清谁做了决定或采取了行动，交代实际原因。' },
] as const;

type Part = { start: number; text: string };
type Kind = 'measurement' | 'version' | 'artifact' | 'stance';
type Cue = { start: number; end: number; ruleId: typeof voiceRules[number]['id'] | 'editorial-opener' | 'editorial-ending' };
const patterns: [Kind, RegExp][] = [
  ['version', /\b(?:v\d+(?:\.\d+)+|(?:node(?:\.js)?|python|chrome|react|ios|android)\s+\d+(?:\.\d+)*|20\d\d-(?:0[1-9]|1[0-2])(?:-\d\d)?|20\d\d年\d{1,2}月)(?!\d)/gi],
  ['measurement', /(?<![\w.])\d+(?:,\d{3})*(?:\.\d+)?[ \t]*(?:[%％元秒次天字行人台]|毫秒|分钟|小[时時]|(?:ms|s|seconds?|minutes?|hours?|days?|words?|requests?|users?|tests?|runs?|mb|gb|kb|fps|px|usd)\b)/gi],
  ['artifact', /\b(?:Lighthouse|WebPageTest|Playwright|GitHub|Chrome DevTools|SQLite|PostgreSQL|Figma|Docker|Geekbench|Speedometer|(?:npm|pnpm|git|curl)\s+[-\w]+|[\w-]+\.(?:json|csv|log|tsx?|py|md))\b/gi],
  ['stance', /\b(?:(?:I|we) (?:tested|measured|tried|ran|saw|observed|found|(?:still )?think|suspect|guess|prefer)|in my experience|the downside we hit|honestly)\b|我(?:们|們)?(?:亲自|親自|个人|個人)?(?:实测|實測|测试|測試|觉得|覺得|观察到|觀察到|猜|认为|認為|试过|試過)|在我看[来來]|踩[过過]的坑|代[价價]是|说实话|說實話/gi],
];

export function voiceProof(prose: Part[], quotes: RegExpMatchArray[], artifacts: { start: number; end: number }[], zh: boolean, recurring = false) {
  const anchors: { kind: Kind; start: number; end: number }[] = [];
  const counts = { measurement: 0, version: 0, artifact: 0, stance: 0 };
  const add = (kind: Kind, start: number, length: number) => {
    anchors.push({ kind, start, end: start + length });
    counts[kind]++;
  };
  for (const part of prose) {
    for (const [kind, pattern] of patterns) {
      for (const hit of part.text.matchAll(pattern)) add(kind, part.start + hit.index!, hit[0].length);
    }
  }
  for (const quote of quotes) if (quote[0].trim().length >= 4) add('artifact', quote.index!, quote[0].length);
  for (const item of artifacts) add('artifact', item.start, item.end - item.start);
  anchors.sort((a, b) => a.start - b.start);
  // A file name inside a quotation or command belongs to that enclosing span.
  let end = 0;
  const distinct = anchors.filter(anchor => {
    if (anchor.start < end) {
      counts[anchor.kind]--;
      return false;
    }
    end = anchor.end;
    return true;
  });
  const body = prose.map(part => part.text).join(' ');
  const long = zh ? (body.match(/\p{Script=Han}/gu)?.length ?? 0) >= (recurring ? 120 : 250)
    : (body.match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/gi)?.length ?? 0) >= (recurring ? 100 : 150);
  return { anchorCount: distinct.length, personalStanceCount: counts.stance, counts, anchors: distinct,
    guard: voiceGuard(zh),
    nudge: !anchors.length && long ? zh
      ? '暂未检测到一手实测锚点或明确个人观点——比起替换同义词，先补入 1–2 个亲测数据、真实案例或你自己的直接判断更有用。'
      : 'No first-hand anchors or personal stance detected yet — before swapping synonyms, add 1–2 concrete numbers, real examples, or your own direct take.' : null };
}

const authority = /\b(?:studies show|experts agree|research suggests|many believe|it is widely known)\b|据研究表明|业内普遍认为|专家指出|众所周知|大量数据显示/gi;
const metaphor = /\b(?:connective tissue|load-bearing assumption|tapestry of|delicate dance of)\b|底层逻辑闭环|关键抓手/gi;
const actor = /\b(?:decisions were made|mistakes were made|the release slipped|the timeline was impacted)\b(?!\s+by\b)|项目出现延期|方案已做调整|决定已经做出/gi;
const intro = /^(?:[\w-]+(?: [\w-]+){0,4} is an? [^.!?\n]{1,55}? that\b|in today['’]s (?:fast[- ]paced|ever[- ]evolving|rapidly changing)|in this article,? we will explore\b|here(?: is|['’]s) what you need to know:|所谓[^。\n]{1,32}?是指|在当今快速发展的|本文将深入探讨|接下[来來][让讓]我[们們](?:一起)?深入看看)/i;
const ending = /^(?:[总總]而言之|综上所述|綜上所述|展望未[来來]|未[来來]可期|[让讓]我[们們]拭目以待|ultimately,? the future belongs to\b|in conclusion\b|to sum up\b|looking ahead\b|the future is bright\b)/i;
const linked = /\b(?:first|second|next|finally|then|because|although|though|since|but|yet|however|therefore|so|thus|which means|as a result|while|instead|despite)\b|因为|虽然|也就是说|因此|所以|但是|然而|尽管|却|于是|导致|由于/i;
function shortClaim(value: string, zh: boolean) {
  if (/^(?:I |We |我|说实话|在我看来|honestly |probably )/i.test(value)) return false;
  if (!/[.。]$/.test(value) || linked.test(value) || /[,，;；:：\d]|^[-*#>]/.test(value)) return false;
  if (zh && !/了|是|已|仍|照样|依然|失败|翻车|有效|无效|增加|下降|饱和/.test(value)) return false;
  if (!zh && !/\b(?:is|are|was|were|has|have|can|will|still|fails?|works?|[a-z]{3,}ed)\b/i.test(value)) return false;
  return zh ? /^[\p{Script=Han}]{4,14}。$/u.test(value)
    : /^[A-Z][\w'-]*(?: [\w'-]+){2,6}\.$/.test(value);
}

export function voiceCues(text: string, prose: Part[], zh: boolean) {
  const cues: Cue[] = [];
  const first = text.search(/\S/);
  let last = 0;
  for (const split of text.trimEnd().matchAll(/\r?\n[ \t]*\r?\n/g)) last = split.index! + split[0].length;
  for (const part of prose) {
    let previous: Part | undefined;
    for (const sentence of editorialSentences(part.text, part.start)) {
      const value = sentence.text.trim();
      const start = sentence.start + sentence.text.length - sentence.text.trimStart().length;
      const mark = (ruleId: Cue['ruleId'], hit: RegExpMatchArray) => {
        const at = start + hit.index!;
        cues.push({ ruleId, start: at, end: at + hit[0].length });
      };
      const open = start === first && intro.exec(value);
      const close = start >= last && ending.exec(value);
      if (open) mark('editorial-opener', open);
      if (close) mark('editorial-ending', close);
      // Check attribution once per sentence, including links split out of prose.
      const after = text.slice(start + value.length, start + value.length + 24);
      const cited = /\[\d+\]|https?:|doi:|\b(?:19|20)\d\d\b|et al\.|《|来源|据.{2,16}(大学|研究院)/i.test(value)
        || /^\s*(?:https?:|\[)/.test(after);
      if (!cited) for (const hit of value.matchAll(authority)) mark('phantom-authority', hit);
      for (const hit of value.matchAll(metaphor)) mark('ornate-filler', hit);
      for (const hit of value.matchAll(actor)) mark('missing-actor', hit);
      if (shortClaim(value, zh)) {
        if (previous && !/\n/.test(text.slice(previous.start + previous.text.length, start))) {
          cues.push({ ruleId: 'unlinked-claims', start: previous.start, end: start + value.length });
          previous = undefined;
        } else previous = { text: value, start };
      } else previous = undefined;
    }
  }
  return cues;
}
