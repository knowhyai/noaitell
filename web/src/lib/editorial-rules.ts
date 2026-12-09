import { nativeStructures } from './native-rules';
import { precisionRules } from './editorial-audit';
import { chinese, chineseReviewPhrases, expandedChinese, expandedVocabulary, transitions, vocabulary } from './tell-lexicon';

export const registers = ['general', 'technical', 'editorial', 'social'] as const;
export const editorialRegisters = [...registers, 'release-notes', 'pr-review', 'postmortem', 'fiction'] as const;
export type Register = typeof editorialRegisters[number];
export const isRegister = (value: unknown): value is Register => editorialRegisters.some(register => register === value);
export const isTechnicalRegister = (register: Register) =>
  register === 'technical' || register === 'release-notes' || register === 'pr-review' || register === 'postmortem';

const basePresets = {
  general: { label: 'General', lexical: 4, structure: 5, setup: 5, steps: 5, cadence: 5, engagement: 5,
    en: 'Use a plain, balanced voice appropriate to the audience.',
    zh: '使用清楚、平实且符合受众习惯的语气。' },
  technical: { label: 'Technical & PR', lexical: 3, structure: 4, setup: 8, steps: 0, cadence: 2, engagement: 4,
    en: 'Preserve precise terms and valid procedures. Put the change, its reason, and the verification up front wherever the source supports them.',
    zh: '保留准确术语和合理操作步骤。原文有依据时，优先交代改动、原因和验证结果。' },
  editorial: { label: 'Editorial', lexical: 4, structure: 7, setup: 5, steps: 5, cadence: 8, engagement: 5,
    en: 'Keep the author’s point of view. Vary sentence length where the argument changes pace and end on a concrete point.',
    zh: '保留作者立场。论述推进处调整句长，让段落落到具体结论。' },
  social: { label: 'Social', lexical: 3, structure: 4, setup: 3, steps: 4, cadence: 6, engagement: 9,
    en: 'Keep a concise opening hook and a conversational voice. Keep a genuine question when it serves the reader.',
    zh: '保留简洁、有用的开头和自然口语。问题对读者有实际价值时予以保留。' },
} as const;

export const registerPresets = {
  ...basePresets,
  'release-notes': { ...basePresets.technical, label: 'Release notes' },
  'pr-review': { ...basePresets.technical, label: 'PR review' },
  postmortem: { ...basePresets.technical, label: 'Postmortem' },
  fiction: { ...basePresets.editorial, label: 'Fiction', lexical: 2, cadence: 0 },
} as const;

function phrasePattern(phrases: readonly string[], bounded: boolean): RegExp {
  const alternatives = [...phrases].sort((a, b) => b.length - a.length)
    .map(phrase => phrase.replaceAll("'", "['’]").replaceAll(' ', '[ \\t]+')).join('|');
  return new RegExp(bounded ? `(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])` : alternatives, 'giu');
}

const lexicon = [
  { id: 'lexical-vocabulary', category: 'vocabulary', pattern: phrasePattern(vocabulary, true), reason: 'This stock word can blur the specific action or outcome.', suggestion: 'Name the action, result, or thing in plain language.' },
  { id: 'lexical-transition', category: 'transition', pattern: phrasePattern(transitions, true), reason: 'This lead-in often delays the point or repeats a transition.', suggestion: 'Start with the next claim or state how it follows from the previous sentence.' },
  { id: 'lexical-chinese', category: 'chinese', pattern: phrasePattern([...chinese, ...chineseReviewPhrases], false), reason: '这种套语容易让文字像模板，掩盖实际动作或结果。', suggestion: '写明谁做了什么、改变了什么，或直接写出结论。' },
] as const;
const expandedLexicon = [
  { ...lexicon[0], pattern: phrasePattern(expandedVocabulary, true) },
  lexicon[1],
  { ...lexicon[2], pattern: phrasePattern([...expandedChinese, ...chineseReviewPhrases], false) },
];

interface StructuralRule {
  id: string;
  pattern?: RegExp;
  locale?: 'en' | 'zh';
  weight: 'structure' | 'setup' | 'steps' | 'cadence' | 'engagement';
  label: string;
  reason: string;
  suggestion: string;
  guidanceZh?: string;
  registers?: readonly Register[];
  priority?: number;
}

// Reuse the existing terminology list. A list of three arbitrary four-character
// phrases can be a legitimate set of steps or names and is insufficient evidence.
const fourCharacters = [
  ...[...chinese, ...chineseReviewPhrases].filter(phrase => /^\p{Script=Han}{4}$/u.test(phrase)),
  '高效协同', '深度赋能', '精准发力', '价值共创', '全面赋能', '多元协同', '持续优化', '系统推进',
].join('|');
const genericModifiers = 'clear|concise|compelling|effective|efficient|engaging|impactful|innovative|scalable|seamless|simple|strong|sustainable|faster|smarter|better';
const triad = new RegExp([
  /\b(?:whether|from)\b[^.!?\r\n]{1,70}?,[^.!?\r\n]{1,70}?,?[ \t]+(?:or|and)[ \t]+[^.!?\r\n]{1,60}/i.source,
  /\b(?:we|it|they) (?:can |will |must )?([a-z]+)\b[^,.!?\r\n]{1,35},[ \t]*(?:we|it|they) (?:can |will |must )?\1\b[^,.!?\r\n]{1,35},[ \t]*(?:and )?(?:we|it|they) (?:can |will |must )?\1\b[^,.!?\r\n]{1,35}/i.source,
  `\\b(?:${genericModifiers}),[ \\t]*(?:${genericModifiers}),?[ \\t]+and[ \\t]+(?:${genericModifiers})\\b`,
].join('|'), 'gi');
const fourCharacterStack = new RegExp(`(?:${fourCharacters})(?:[、，,][ \\t]*(?:${fourCharacters})){2,}`, 'gu');

export const structuralRules = [
  { id: 'en-contrast', locale: 'en', weight: 'structure',
    pattern: /\b(?:(?:not[ \t]+(?:just|only|merely)|isn['’]t[ \t]+just)\b[^.!?\r\n]{1,100}?(?:\bbut\b|\brather\b|\bit['’]s\b)|(?:it['’]s|it is) not\b[^.!?\r\n]{1,100}?[,—–;][ \t]*(?:it['’]s|it is|but|rather)\b)[^.!?\r\n]{1,80}/gi,
    label: 'Rhetorical reversal', reason: 'A paired reversal can bury the actual claim.',
    suggestion: 'Lead with the actual claim. Keep a contrast when it corrects a real misconception.', guidanceZh: '先写出实际结论，确实需要纠正误解时再保留对比。' },
  { id: 'en-about', locale: 'en', weight: 'structure',
    pattern: /\bit['’]s not about\b[^.!?\r\n]{1,100}?(?:it['’]s about|but about)[^.!?\r\n]{1,80}/gi,
    label: 'Paired “about” framing', reason: 'The framing repeats instead of developing the point.',
    suggestion: 'Name what matters and explain its effect.', guidanceZh: '直接交代重点与实际影响。' },
  { id: 'en-triad', locale: 'en', weight: 'cadence',
    pattern: triad,
    label: 'Three-part framing', reason: 'The same structure can flatten distinct ideas into a stock list.',
    suggestion: 'Keep each example that contributes evidence. Vary the phrasing or explain why each matters.', guidanceZh: '保留有证据的例子，调整措辞或说明每项的作用。' },
  { id: 'en-setup', locale: 'en', weight: 'setup',
    pattern: /\bin today['’]s (?:fast[- ]paced|rapidly changing|ever[- ]evolving)(?: [a-z][a-z-]*){0,4}(?=[ \t]*[,.:!—–]|$)/gim,
    label: 'Stock opening', reason: 'A generic backdrop delays the topic.',
    suggestion: 'Open with the subject, current situation, or decision.', guidanceZh: '从主题、具体情况或决策写起。' },
  { id: 'en-uplift', locale: 'en', weight: 'structure',
    pattern: /\b(?:the future looks bright|only time will tell|(?:serves?|stands?) as a testament to)\b/gi,
    label: 'Stock uplift', reason: 'A broad uplift can stand in for a conclusion or evidence.',
    suggestion: 'End with the concrete outcome or remaining uncertainty supported by the draft.', guidanceZh: '用原文支持的结果或仍存在的不确定性收束。' },
  { id: 'en-chat-open', locale: 'en', weight: 'setup',
    pattern: /(?:^|(?<=[.!?][ \t]))[ \t]*(?:certainly!|(?:here['’]s|here is) a (?:quick )?breakdown\b)/gim,
    label: 'Chat opening', reason: 'This opener addresses a prior request that the reader may not have seen.',
    suggestion: 'Start with the actual answer or the subject of the draft.', guidanceZh: '直接写出答案或稿件主题。' },
  { id: 'en-chat-close', locale: 'en', weight: 'engagement',
    pattern: /\b(?:hope this helps|feel free to ask|let me know if you (?:have any questions|need anything else))\b[^.!?\r\n]{0,50}[.!?]?(?=[\s]*$)/gi,
    label: 'Chat sign-off', reason: 'The sign-off can read like a reply pasted into a standalone draft.',
    suggestion: 'Close on the point or a next action the reader can use.', guidanceZh: '用要点或读者可以采取的下一步收尾。' },
  { id: 'zh-contrast', locale: 'zh', weight: 'structure',
    pattern: /(?:不(?:是|在于)[^。！？；\r\n]{1,60}?而(?:是|在于)|并非[^。！？；\r\n]{1,60}?而是|不只是[^。！？；\r\n]{1,60}?更是|与其说[^。！？；\r\n]{1,60}?不如说)[^。！？；\r\n]{1,45}/gu,
    label: '二元对比壳', reason: '固定反转可能让读者绕一圈才看到主张。',
    suggestion: '先写出实际结论，确实需要纠正误解时再保留对比。' },
  { id: 'zh-escalation', locale: 'zh', weight: 'structure',
    pattern: /不仅[^。！？；\r\n]{1,60}?(?:更|而且|还)[^。！？；\r\n]{1,45}/gu,
    label: '不仅……更……', reason: '固定递进句式密集出现时会让段落结构趋同。',
    suggestion: '直接说明两个事实，必要时交代它们的关系。' },
  { id: 'zh-steps', locale: 'zh', weight: 'steps',
    pattern: /(?:第一步[^。！？；\r\n]{1,55}?[。！？；]?[ \t]*(?:\r?\n[ \t]*)?第二步|(?<![优首领当率])先[^。！？；\r\n]{1,55}?(?:再|然后))[^。！？；\r\n]{1,45}/gu,
    label: '仪式感分步壳', reason: '把观点硬拆成步骤会藏起动作之间的关系。',
    suggestion: '明确实际动作和依赖关系。操作顺序确有必要时保留步骤。' },
  { id: 'zh-essence', locale: 'zh', weight: 'structure',
    pattern: /真正重要的是|真正决定[^。！？；\r\n]{1,30}?的是|本质上|核心在于|底层逻辑/gu,
    label: '本质宣称壳', reason: '强调某个说法很根本，无法代替对原因的说明。',
    suggestion: '写清实际原因或机制，以及原文中能支撑它的事实。' },
  { id: 'zh-engagement', locale: 'zh', weight: 'engagement',
    pattern: /(?:(?:你[^。！？；!?\r\n]{1,64}|[^。！？；!?\r\n]{0,55}(?:吗|呢))[？?][\s“”「」]*(?:(?:欢迎|可以|不妨|来)?[ \t]*(?:在)?(?:评论区|留言区|评论里|留言里)(?:[ \t]*[，,])?|(?:留言)?(?:告诉我|聊聊|说说))|欢迎在(?:评论区|留言区)|留言告诉我)[^。！？；!?\r\n]{0,55}[。！？!?]?[”’」』]?[\s]*$/gu,
    label: '强行互动结尾壳', reason: '套用互动语容易冲淡真正需要读者回应的问题。',
    suggestion: '删去空泛的互动邀请。有真实问题时，说明希望读者回应什么。' },
  { id: 'zh-four-character-stack', locale: 'zh', weight: 'structure', pattern: fourCharacterStack,
    label: '四字格抽象词堆叠', reason: '连续的抽象词难以说明行动与结果。',
    suggestion: '写出原文支持的动作、负责人或结果。' },
  { id: 'bold-label', weight: 'structure',
    pattern: /^[ \t]*(?:[-*+] |\d+\. )?\*\*[^*\r\n]{1,55}(?::\*\*|\*\*:)/gm,
    label: 'Bold-colon lead-in', reason: 'Repeated bold labels give the draft a template-like rhythm.',
    suggestion: 'Start the list item with its action or turn the label into a true heading.', guidanceZh: '从实际动作写起，或把标签改为有导航作用的标题。' },
  { id: 'bold-list-density', weight: 'cadence',
    pattern: /^[ \t]*(?:[-*+] |\d+\. )\*\*[^*\r\n]{1,55}\*\*[^\r\n]*(?:\r?\n[ \t]*(?:[-*+] |\d+\. )\*\*[^*\r\n]{1,55}\*\*[^\r\n]*){3,}/gm,
    label: 'Dense bold-label list', reason: 'A run of bold labels gives every item the same visual emphasis.',
    suggestion: 'Keep emphasis only where it helps readers scan or take action.', guidanceZh: '只给有助于扫描或执行的内容加粗。' },
  { id: 'dense-dashes', weight: 'cadence',
    label: 'Dense em dashes', reason: 'Frequent em dashes can make interruptions predictable.',
    suggestion: 'Review recurring dash interruptions and keep those that clarify the sentence.', guidanceZh: '检查重复的破折号，只保留有助于理解的停顿。' },
  { id: 'zh-dense-dashes', locale: 'zh', weight: 'cadence',
    label: '中文破折号过密', reason: '一小段文字里反复用破折号打断句子。',
    suggestion: '检查重复的破折号，只保留有助于理解的停顿。' },
  { id: 'uniform-rhythm', weight: 'cadence',
    label: 'Uniform sentence rhythm', reason: 'This passage uses sentences of very similar lengths.',
    suggestion: 'Split one long idea or join two related short sentences where it helps the meaning.', guidanceZh: '在不损失意思的前提下，调整同长句式。' },
  { id: 'en-false-agency', locale: 'en', weight: 'structure', priority: 1, registers: ['general', 'editorial', 'social'],
    pattern: /\b(?:this|the|our) (?:approach|framework|solution|strategy|initiative|methodology|architecture|mechanism)[ \t]+(?:(?:seamlessly|effectively|fundamentally|directly)[ \t]+)?(?:empowers?|(?:seamlessly[ \t]+enables?)|(?:enables?|allows?)[ \t]+(?:teams?|users?|organizations?|people)[ \t]+to[ \t]+(?:effortlessly|seamlessly)\b|(?:effectively|fundamentally)[ \t]+drives?)\b/gi,
    label: 'False agency', reason: 'An abstract subject claims to act while leaving the executor or action unclear.',
    suggestion: 'Name the person, team, or component that performs the action and say what they do.', guidanceZh: '点明真实执行者（人、团队或组件），用具体动词写出动作。' },
  { id: 'zh-false-agency', locale: 'zh', weight: 'structure', priority: 1, registers: ['general', 'editorial', 'social'],
    pattern: /(?:该|本|这一?|此)(?:方案|机制|架构|框架|策略|举措|模式|路径)(?:(?:全面|有效|深度|精准|持续|有力|全方位)(?:地)?(?:赋能|助力|驱动|引领)|赋能)/gu,
    label: '虚假主语', reason: '抽象主语掩盖了实际执行者和具体动作。',
    suggestion: '点明真实执行者（人、团队或组件），用具体动词写出动作。' },
  { id: 'en-nominalization', locale: 'en', weight: 'structure', priority: 1, registers: ['general', 'editorial', 'social'],
    pattern: /\b(?:(?:conduct(?:s|ed|ing)?|perform(?:s|ed|ing)?)[ \t]+(?:an?|the)[ \t]+(?:(?:comprehensive|thorough|systematic|detailed|in-depth)[ \t]+)?(?:evaluation|assessment|analysis)[ \t]+of|(?:make[sd]?|made|making)[ \t]+(?:an?|the)[ \t]+optimization[ \t]+to|facilitat(?:e[sd]?|ing)[ \t]+the[ \t]+implementation[ \t]+of)\b/gi,
    label: 'Nominalization', reason: 'A light verb and abstract noun package an action that can be stated directly.',
    suggestion: 'Use the specific verb, such as evaluate, assess, analyze, optimize, or implement. Keep any distinction that matters.', guidanceZh: '用直接动词写明动作，例如评估、分析、优化或实施，并保留有意义的区别。' },
  { id: 'zh-nominalization', locale: 'zh', weight: 'structure', priority: 1, registers: ['general', 'editorial', 'social'],
    pattern: /(?:进行|开展|实施)(?:全面(?:深入)?|系统性?|深入|综合|细致|专项)(?:的)?(?:优化评估|梳理分析|分析梳理|分析研判|评估|分析|梳理|优化)|实现(?:高效率|高效)(?:的)?(?:落地推进|推进落地)/gu,
    label: '名词化僵化', reason: '虚动词和抽象名词拉长了一个可以直接表述的动作。',
    suggestion: '删去空泛的包装，直接写明要评估、分析、优化或实施什么。' },
  { id: 'pr-claims', weight: 'structure', priority: 1, registers: ['technical', 'pr-review', 'release-notes'],
    pattern: /\b(?:(?:this|the)[ \t]+(?:PR|pull request|change)[ \t]+(?:implements?|introduces?|delivers?|provides?)[ \t]+(?:a|an)[ \t]+(?:(?:comprehensive|robust|scalable|seamless|innovative)(?:,[ \t]*|[ \t]+)(?:and[ \t]+)?){2,4}(?:solution|implementation|approach|framework)|seamlessly[ \t]+integrates?[ \t]+with[ \t]+(?:the[ \t]+)?existing[ \t]+architecture)\b/gi,
    label: 'Unsupported PR claim', reason: 'The description makes a broad claim without naming a change or giving evidence.',
    suggestion: 'Describe the change, its reason, and how it was verified. Keep claims the source supports.', guidanceZh: '写明实际改动、原因和验证方式，只保留有依据的结论。' },
  { id: 'redundant-narrator-comment', weight: 'structure', priority: 1,
    label: 'Redundant narrator comment', reason: 'The comment states the same operation as the next line of code.',
    suggestion: 'Review this comment. Keep it if it explains intent, a constraint, or an edge case.', guidanceZh: '检查该注释，仅保留能说明意图、约束或边界情况的内容。' },
  { id: 'decorative-emoji-headings', weight: 'structure', priority: 1,
    label: 'Decorative emoji headings', reason: 'Three or more headings in this document start with decorative emoji.',
    suggestion: 'Use headings that help readers scan the document. Keep emoji where they carry meaning.', guidanceZh: '用标题帮助读者浏览，只保留传递实际含义的 Emoji。' },
] as const satisfies readonly StructuralRule[];

export type StructuralId = typeof structuralRules[number]['id'] | typeof precisionRules[number]['id'] | typeof nativeStructures[number]['id'];
export const structureById = Object.fromEntries([...structuralRules, ...precisionRules, ...nativeStructures].map(rule => [rule.id, rule])) as Record<StructuralId, StructuralRule>;

export const editorialRules = { lexical: lexicon, expandedLexical: expandedLexicon, structural: structuralRules } as const;
