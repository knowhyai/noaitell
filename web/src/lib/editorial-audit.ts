import type { LanguageOption } from '../engine/language';
import type { CleanupIntensity } from './cleanup-goal';
import { bareUrlRanges } from '../engine/links';
import { segment } from '../engine/segments';
import { editorialSentences } from './editorial-sentences';
import type { Register } from './editorial-rules';

export const editorialModes = ['safe', 'deep'] as const;
export const zhVariants = ['auto', 'zh-Hans', 'zh-Hant'] as const;
export type EditorialMode = typeof editorialModes[number];
export type ZhVariant = typeof zhVariants[number];
export type EditorialOptions = { mode?: EditorialMode; zhVariant?: ZhVariant; language?: LanguageOption; intensity?: CleanupIntensity };

const han = /\p{Script=Han}/u;
const hanCount = (text: string) => text.match(/\p{Script=Han}/gu)?.length ?? 0;
const regionalQuotes = /«[^»\r\n]+»|„[^“\r\n]+“|『[^』\r\n]+』/gu;
const pairedQuotes = /“[^”\r\n]+”|‘[^’\r\n]+’|「[^」\r\n]+」|『[^』\r\n]+』|"[^"\r\n]+"/gu;
// Layer A may convert curly delimiters to ASCII. Recognize both forms so
// subsequent passes still protect a quotation that contains an apostrophe.
const layerAQuotes = /“[^”\r\n]+”|‘[^\r\n]+?\u2019(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])'[^\r\n]+?'(?![\p{L}\p{N}])|「[^」\r\n]+」|『[^』\r\n]+』|"[^"\r\n]+"/gu;
const tableRow = /^[ \t]*\|[^\r\n]*\|[ \t]*$|^[ \t]*[^\r\n|]+\|[^\r\n]*(?=\r?\n[ \t]*:?-{3,}[^\r\n]*\|)/gm;
const evidence = /\d|\b(?:for example|for instance|measured|benchmark|logs? show)\b|例如|譬如|实测|實測|日志显示|日誌顯示/u;
const abstractZh = /显著提升|顯著提升|大幅优化|大幅優化|全面改善|有效赋能|有效賦能|持续增强|持續增強/u;
const abstractEn = /\b(?:(?:significantly|substantially|dramatically) (?:improv(?:e|es|ed|ing)|enhanc(?:e|es|ed|ing)|optimiz(?:e|es|ed|ing))|drive[sn]? meaningful (?:change|growth)|unlock[sn]? new possibilities)\b/i;
const zhContrast = /(?:不是[^。！？；!?]{1,60}?而是|并非[^。！？；!?]{1,60}?而是|並非[^。！？；!?]{1,60}?而是|不在[于於][^。！？；!?]{1,60}?而在[于於]|表面[^。！？；!?]{1,60}?实则|表面[^。！？；!?]{1,60}?實則|[与與]其[说說][^。！？；!?]{1,60}?不如[说說])[^。！？；!?]{1,45}/gu;
const enContrast = /\b(?:not(?: just| only)?|isn['’]t just)[^.!?]{1,100}?(?:,\s*but|[—–;]\s*(?:but|it['’]s|it is)|,\s*it['’]s)\b[^.!?]{1,80}/gi;
const question = /[?？]+$/u;
const sequence = /\b(?:first|second|finally)\b|首先|其次|先[^。！？\r\n]{1,32}?(?:再|然后|然後)/iu;
const passive = /\b(?:was|were|been|is|are)\s+\w+(?:ed|en)\b|被[^，。！？\r\n]{2,24}/iu;
const parallel = /\b[\w-]+,\s+[\w-]+,\s+(?:and\s+)?[\w-]+\b|\p{Script=Han}{1,8}、\p{Script=Han}{1,8}、\p{Script=Han}{1,8}/u;
// Single words with common literal or figurative uses are weak evidence on their own.
export const ambiguousEditorialDiction = /^(?:tapestry|beacon|crucible|cornerstone|realm|landscape|robust|testament|pivotal|leverage|foster|underscore|holistic|护城河|護城河|说实话|說實話|底层逻辑|底層邏輯)$/iu;
const contextual = /^(?:值得注意的是|不可否认的是|不可否認的是|需要指出的是|显而易见|顯而易見|换句话说|換句話說|由此可见|由此可見|不难发现|不難發現|综上所述|綜上所述|总而言之|總而言之|随着时代的发展|在当今时代|展望未来|furthermore|moreover|additionally|in summary|to sum up|in conclusion|in today['’]s .+|at its core|in essence|here['’]s the (?:catch|thing)|the question is|with (?:that|this) in mind|having said that|that being said|looking ahead|to put it simply)$/iu;
export const skipEditorialLexical = (phrase: string) => ambiguousEditorialDiction.test(phrase) || contextual.test(phrase);
export const contextualLegacyRules = new Set([
  'en-contrast', 'en-about', 'zh-contrast', 'zh-escalation', 'en-triad', 'zh-steps', 'en-setup',
  'en-uplift', 'zh-essence', 'zh-four-character-stack', 'bold-label', 'bold-list-density',
]);

export const precisionRules = [
  { id: 'adjacent-isomorphism', weight: 'cadence', label: 'Repeated sentence frame',
    reason: 'Adjacent sentences repeat their opening, clause lengths, and overall form.',
    suggestion: 'Keep distinct points and vary the repeated frame where it helps the reader.', guidanceZh: '保留各句不同的信息，调整重复句式。' },
  { id: 'zh-stacked-modifier', weight: 'structure', label: '定语层层叠加',
    reason: '同一个中心词前积叠了长定语。', suggestion: '先交代中心词，分开说明各层限定条件。' },
  { id: 'zh-temporal-shell', weight: 'structure', label: '句首时间叠壳',
    reason: '时间从句和主句表达了同一时点。', suggestion: '直接写出触发条件和动作，保留有实际作用的时间关系。' },
  { id: 'zh-topic-shell', weight: 'structure', label: '空泛话题壳',
    reason: '话题壳复述了主句中的主体。', suggestion: '让实际主体进入主句，保留有意义的范围限定。' },
  { id: 'zh-meta-opener', weight: 'setup', label: '段首元话语',
    reason: '段首先评价接下来的泛泛陈述。', suggestion: '从陈述本身写起，保留真正的例外、证据或承接。' },
  { id: 'zh-redundant-restatement', weight: 'structure', label: '同义重复',
    reason: '后一分句在改述已说过的内容。', suggestion: '保留较清楚的表述，合并之前先检查限定条件。' },
  { id: 'editorial-opener', weight: 'setup', label: 'Stock introduction',
    reason: 'The opening announces the discussion before naming its subject.',
    suggestion: 'Start with the specific subject, event, or action.', guidanceZh: '从具体主题、事件或行动写起。' },
  { id: 'editorial-ending', weight: 'structure', label: 'Stock conclusion',
    reason: 'A broad closing line takes the place of a specific outcome or implication.',
    suggestion: 'End with a supported consequence, next action, or an intentional open question.', guidanceZh: '用有依据的结果、下一步或刻意留白收束。' },
  { id: 'abstract-claim-cluster', weight: 'structure', label: 'Unsupported claim cluster',
    reason: 'Adjacent improvement claims offer no local measurement or example.',
    suggestion: 'Ask the author for evidence before making the claims more specific.', guidanceZh: '请作者补充依据，再把结论写具体。' },
  { id: 'release-stock-claim', weight: 'structure', label: 'Unscoped release claim',
    reason: 'The announcement promises quality without stating the user-visible change.',
    suggestion: 'State who is affected and what changed, within the known rollout scope.', guidanceZh: '交代受影响的用户和实际改动，保留已知发布范围。' },
] as const;

type Span = { start: number; end: number };
type Part = { start: number; text: string };
type CueId = typeof precisionRules[number]['id'] | 'zh-contrast' | 'en-contrast';
type Cue = Span & { ruleId: CueId };
type Point = Span & { label: string; reason: string; suggestion: string };
const preservation = {
  protected: 'Kept code, links, tables and quoted material verbatim.',
  quotes: 'Kept regional quotation marks and the quoted text.',
  questions: 'Kept questions that can carry the writer’s argument or voice.',
  parallel: 'Kept inline lists and parallel phrasing.',
  passive: 'Kept passive phrasing where the actor may be unknown or irrelevant.',
  sequence: 'Kept words that state a real sequence.',
  contrast: 'Kept isolated contrasts that may clarify a distinction.',
  diction: 'Kept context-dependent words that may carry literal, technical or figurative meaning.',
};
const preservationZh: Record<keyof typeof preservation, string> = {
  protected: '保留代码、链接、表格和引用内容。', quotes: '保留地区引号和引文。', questions: '保留表达论点或作者口吻的问句。',
  parallel: '保留句内并列和列举。', passive: '保留施事未知或无关时的被动表达。', sequence: '保留表达实际次序的词语。',
  contrast: '保留可能用于辨析或纠正事实的单处对比。', diction: '保留可能具有字面、技术或比喻含义的词语。',
};

export function protectedEditorialProse(text: string, { keepQuoteDelimiters = true, regional = false } = {}) {
  const notes = new Set<keyof typeof preservation>();
  const excluded = segment(text).filter(part => part.excluded);
  let cursor = 0;
  const quotePattern = keepQuoteDelimiters ? pairedQuotes : layerAQuotes;
  const quotes = [...text.matchAll(regional ? new RegExp(`${regionalQuotes.source}|${quotePattern.source}`, 'gu') : quotePattern)].filter(({ index }) => {
    while (excluded[cursor] && excluded[cursor].end <= index) cursor++;
    return !excluded[cursor] || index < excluded[cursor].start;
  });
  const protectedRanges = [...excluded, ...bareUrlRanges(text), ...quotes.map(hit => {
    const trim = !keepQuoteDelimiters && /^[“‘]/u.test(hit[0]) ? 1 : 0;
    return { start: hit.index + trim, end: hit.index + hit[0].length - trim };
  }), ...[...text.matchAll(tableRow)].map(hit => ({ start: hit.index, end: hit.index + hit[0].length }))].sort((a, b) => a.start - b.start);
  if (quotes.length) notes.add('quotes');
  if (protectedRanges.length) notes.add('protected');
  const prose: Part[] = [];
  let start = 0;
  for (const range of protectedRanges) {
    if (range.start > start) prose.push({ text: text.slice(start, range.start), start });
    start = Math.max(start, range.end);
  }
  if (start < text.length) prose.push({ text: text.slice(start), start });
  return { prose, notes };
}

type Sentence = ReturnType<typeof editorialSentences>[number];
const hasEvidence = (text: string) => evidence.test(text);
const countUnits = (text: string, zh: boolean) =>
  zh ? hanCount(text) : (text.match(/\b[\w’'-]+\b/g)?.length ?? 0);

function skeleton(text: string, zh: boolean) {
  const clauses = text.split(/[,，;；:：]/u).map(clause => countUnits(clause, zh));
  const cadence = zh ? /^[\p{Script=Han}]{2,4}/u.exec(text)?.[0]
    : /^(?:\p{L}+\s+){1,2}\p{L}+/u.exec(text.toLowerCase())?.[0].split(/\s+/).slice(0, 2).join(' ');
  return { clauses, cadence, length: clauses.reduce((sum, clause) => sum + clause, 0) };
}

function redundantRestatement(previous: string, restated: string) {
  const normalize = (text: string) => text.replace(/优化|優化|改善|改进|改進/g, '改善')
    .replace(/变快|變快|更快|加快|提速/g, '提速').replace(/降低|减少|減少/g, '减少').replace(/\W/gu, char => han.test(char) ? char : '');
  const first = normalize(previous), second = normalize(restated);
  if (first.length < 6 || second.length < 6 || /\d|可能|也许|也許|未必|至少|至多|不再|没有|沒有|并未|並未/.test(previous + restated)) return false;
  const pairs = new Set(first.slice(1).split('').map((char, i) => first[i] + char));
  const shared = second.slice(1).split('').filter((char, i) => pairs.has(second[i] + char)).length;
  return shared / (second.length - 1) >= 0.8 && Math.min(first.length, second.length) / Math.max(first.length, second.length) >= 0.75;
}

export function inspectEditorialStructure(text: string, prose: readonly Part[], notes: Set<keyof typeof preservation>,
  locale: 'en' | 'zh' | 'auto', language: 'en' | 'zh', register: Register, options: EditorialOptions) {
  const structural: Cue[] = [];
  const punctuation: Point[] = [];
  const authorGaps: (Span & { prompt: string })[] = [];
  const zhVariant = options.zhVariant && options.zhVariant !== 'auto' ? options.zhVariant :
    /「[^」]+」|『[^』]+』|[體灣與並發說為國學時這後優]/u.test(text) ? 'zh-Hant' : 'zh-Hans';
  const add = (ruleId: CueId, start: number, end: number) => structural.push({ ruleId, start, end });
  const mark = (ruleId: CueId, at: number, hit: string) => add(ruleId, at, at + hit.length);
  const contrasts: (Cue & { formula: boolean })[] = [];
  const fiction = register === 'fiction';
  const deep = options.mode === 'deep';
  let lastParagraphStart = 0;
  for (const boundary of text.trimEnd().matchAll(/(?:\r?\n[ \t]*){2,}/gu)) lastParagraphStart = boundary.index + boundary[0].length;
  for (const part of prose) {
    if (parallel.test(part.text)) notes.add('parallel');
    if (sequence.test(part.text)) notes.add('sequence');
    if (passive.test(part.text)) notes.add('passive');
    const local = editorialSentences(part.text, part.start).map(sentence => ({
      ...sentence, start: sentence.start + sentence.text.length - sentence.text.trimStart().length, text: sentence.text.trim(),
    }));
    const isZh = (sentence: Sentence) => locale !== 'en' && han.test(sentence.text) &&
      (sentence.language === 'zh' || locale === 'zh');
    const eligible = (sentence: Sentence) => locale === 'auto' || isZh(sentence) === (locale === 'zh');
    const ordinary = (value: string) => !/^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|\|)/.test(value);
    const paragraphStart = (at: number) => {
      const lineBreak = text.lastIndexOf('\n', at - 1);
      if (text.slice(lineBreak + 1, at).trim()) return false;
      if (lineBreak < 0) return true;
      const priorBreak = text.lastIndexOf('\n', lineBreak - 1);
      return !text.slice(priorBreak + 1, lineBreak).trim();
    };
    const coveredEnd = (sentence: Sentence) => sentence.start + sentence.text.length;
    const openings = local.map(sentence => skeleton(sentence.text, isZh(sentence)));
    let cadenceRun = false;
    let pendingGaps: Sentence[] = [];
    const finishGaps = () => {
      if (pendingGaps.length >= 2) {
        const first = pendingGaps[0], last = pendingGaps[pendingGaps.length - 1];
        const start = first.start, end = coveredEnd(last);
        add('abstract-claim-cluster', start, end);
        authorGaps.push({ start, end, prompt: isZh(first)
          ? '[Author detail needed: 哪个实际指标、日期或可核实的例子能支持这些变化？]'
          : '[Author detail needed: What concrete metric, date, or real example supports these claims?]' });
      }
      pendingGaps = [];
    };

    for (const [index, sentence] of local.entries()) {
      const { text: value, start } = sentence;
      const zh = isZh(sentence);
      const prev = local[index - 1], next = local[index + 1];
      const isQuestion = question.test(value);
      const specific = hasEvidence(value);
      const adjacent = !!prev && !/\r?\n[ \t]*\r?\n/.test(text.slice(coveredEnd(prev), start));
      if (isQuestion) notes.add('questions');
      if (!eligible(sentence) || !ordinary(value) || isQuestion) {
        finishGaps();
        cadenceRun = false;
        continue;
      }
      for (const hit of value.matchAll(zh ? zhContrast : enContrast)) {
        const formula = paragraphStart(start) && !specific && (zh
          ? /^(?:真正(?:重要|关键|關鍵)的)?不是.{1,50}而是.{0,30}(?:价值|價值|未来|未來|变革|變革|可能性)/u.test(value)
          : /^it(?:['’]s| is) not just\b.*?—\s*it(?:['’]s| is)\b.*\b(?:future|transformation|possibilities|paradigm|a new way)\b/i.test(value));
        contrasts.push({ ruleId: zh ? 'zh-contrast' : 'en-contrast', start: start + hit.index,
          end: start + hit.index + hit[0].length, formula });
      }

      const now = openings[index], before = openings[index - 1];
      const similar = !fiction && adjacent && ordinary(prev.text) && !question.test(prev.text) && isZh(prev) === zh &&
        !specific && !hasEvidence(prev.text) && !sequence.test(prev.text + value) && now.length >= (zh ? 10 : 7) &&
        now.cadence && now.cadence === before.cadence && now.clauses.length === before.clauses.length &&
        now.clauses.every((length, i) => Math.abs(length - before.clauses[i]) <= Math.max(2, length * 0.2));
      if (similar && !cadenceRun) add('adjacent-isomorphism', prev.start, coveredEnd(sentence));
      cadenceRun = !!similar;

      if (zh && !fiction) {
        const stack = /\p{Script=Han}{3,28}?的\p{Script=Han}{3,20}?的(?=\p{Script=Han}{2,})/gu;
        for (const hit of value.matchAll(stack)) {
          if (hit[0].length > 15) mark('zh-stacked-modifier', start + hit.index, hit[0]);
        }
        const temporal = /^[当當]([^，。！？]{2,42}?)(?:的?时候|的?時候|时|時)[，,](?:\s*(?:我们|我們|系统|系統))?(?:就|便|才|会|會)?([^，。！？]{2,42})/u.exec(value);
        if (temporal && !specific && /(?:的时候|的時候)[，,](?:(?:我们|我們|系统|系統)?(?:就|便|才|会|會|即可|才能|可以))|(?:时候|時候|时|時)[，,](?:此时|此時|这时|這時|这个时候|這個時候)/u.test(temporal[0])) {
          mark('zh-temporal-shell', start, temporal[0].split(/[，,]/u)[0]);
        }
        const topic = /^(?:[对對][于於]([^，。]{2,22})[来來][说說]|就([^，。]{2,22})而言|在([^，。]{2,22})方面)[，,]\s*/u.exec(value);
        if (topic && value.slice(topic[0].length).startsWith(topic[1] ?? topic[2] ?? topic[3])) {
          mark('zh-topic-shell', start, topic[0].replace(/[，,]\s*$/u, ''));
        }
        const meta = /^(?:值得注意的是|不可否[认認]的是|需要指出的是|[显顯]而易[见見])(?=[，,\s])/u.exec(value);
        if (meta && paragraphStart(start) && !specific && !/^(?:[，,\s]*(?:这|這|那|上述|前述|该|該|其|另一个|另一個|只有|例外))/u.test(value.slice(meta[0].length))) {
          mark('zh-meta-opener', start, meta[0]);
        }
        const restatement = /^(?:[这這]意[味謂]着|[这這]表明|[换換]句[话話][说說])[，,\s]*/u.exec(value);
        if (restatement && adjacent && redundantRestatement(prev.text, value.slice(restatement[0].length))) {
          mark('zh-redundant-restatement', start, restatement[0].trimEnd().replace(/[，,]$/u, ''));
        }
      }
      if (register === 'release-notes' && !specific) {
        const claim = /^(?:we(?:['’]re| are) (?:thrilled|excited) to (?:announce|introduce) (?:a |an )?(?:major|groundbreaking|powerful|transformative)|(?:隆重|重磅)[发發]布[^。！？]{0,22}(?:全面升[级級]|全新体[验驗]))/iu.exec(value);
        if (claim) mark('release-stock-claim', start, claim[0]);
      }
      if (deep && !fiction) {
        const intro = /^(?:接下[来來][让讓]我[们們](?:一起)?深入看看|in today['’]s (?:fast[- ]paced|ever[- ]evolving|rapidly changing) (?:world|landscape)|here(?: is|['’]s) what you need to know:)/iu.exec(value);
        if (intro && paragraphStart(start) && !specific) mark('editorial-opener', start, intro[0]);
        const ending = /^(?:[总總]而言之|[让讓]我[们們]拭目以待|ultimately,? the future belongs to\b|in conclusion\b|to sum up\b)/iu.exec(value);
        if (ending && start >= lastParagraphStart && !specific &&
          (/(?:拭目以待|future belongs)/iu.test(ending[0]) || /(?:未[来來]|美好|可能性|持[续續]|显著|顯著|meaningful|essential|future|embrace|potential|opportunities)/iu.test(value))) {
          mark('editorial-ending', start, ending[0]);
        }
        const claim = (zh ? abstractZh : abstractEn).test(value);
        if (!adjacent || !claim || hasEvidence([prev?.text ?? '', value, next?.text ?? ''].join(' '))) finishGaps();
        if (claim && !hasEvidence([prev?.text ?? '', value, next?.text ?? ''].join(' '))) pendingGaps.push(sentence);
      }
    }
    finishGaps();

    for (const paragraph of part.text.matchAll(/[^\r\n]+(?:\r?\n(?![ \t]*\r?\n)[^\r\n]+)*/g)) {
      const value = paragraph[0];
      if (locale === 'en' || hanCount(value) < 10 || !ordinary(value.trim())) continue;
      const bold = [...value.matchAll(/(?<!\*)\*\*([^*\r\n]+)\*\*(?!\*)/gu)];
      if (!fiction && bold.length >= 3 && bold.reduce((sum, hit) => sum + hanCount(hit[1]), 0) >= 0.28 * hanCount(value)) {
        const first = bold[0], at = part.start + paragraph.index + first.index;
        punctuation.push({ start: at, end: at + first[0].length, label: '中文正文加粗过密', reason: '同一段的大量文字被加粗。',
          suggestion: '保留帮助读者区分重点的加粗。' });
      }
    }
    for (const hit of part.text.matchAll(/[!！]{2,}|[,;:?]/gu)) {
      const start = part.start + hit.index, end = start + hit[0].length;
      if (hit[0].length > 1) {
        if (register !== 'fiction' && register !== 'social') punctuation.push({ start, end, label: 'Repeated exclamations',
          reason: 'An exclamation run can obscure the emphasis in analytical prose.', suggestion: 'Check whether a single mark carries the intended emphasis.' });
      } else if (locale !== 'en' && /\p{Script=Han}[ \t]{0,2}$/u.test(text.slice(Math.max(0, start - 4), start)) &&
        /^[ \t]{0,2}\p{Script=Han}/u.test(text.slice(end, end + 4))) {
        punctuation.push({ start, end, label: '中文正文半角标点', reason: '中文语句中混用了半角标点。',
          suggestion: '需要统一中文排版时，复核这处标点是否应改为全角。' });
      }
    }
  }

  contrasts.forEach((cue, index) => {
    const neighbor = (other: Cue | undefined) => !!other && other.ruleId === cue.ruleId && Math.abs(other.start - cue.start) <= 500;
    if (!fiction && (cue.formula || neighbor(contrasts[index - 1]) || neighbor(contrasts[index + 1]))) {
      const { ruleId, start, end } = cue;
      add(ruleId, start, end);
    } else notes.add('contrast');
  });
  if (prose.some(part => part.text.split(/[\s，。；、]+/u).some(word => ambiguousEditorialDiction.test(word)))) notes.add('diction');
  const copy = language === 'zh' ? preservationZh : preservation;
  return { structural, punctuation, authorGaps, zhVariant, preservedNotes: [...notes].map(note => copy[note]) };
}
