// Phrases are editing cues. A match should prompt a writer to check the surrounding sentence.
export const vocabulary = [
  'delve', 'tapestry', 'pivotal', 'testament', 'realm', 'landscape', 'underscore', 'foster',
  'navigate the complexities', 'game-changer', 'seamless', 'leverage', 'robust', 'holistic',
  'synergy', 'paradigm shift', 'unprecedented', 'cutting-edge', 'groundbreaking', 'revolutionary',
  'transformative', 'trailblazing', 'innovative solutions', 'unlock the potential', 'unlock new possibilities',
  'harness the power', 'a wealth of', 'a myriad of', 'plethora', 'multifaceted', 'nuanced understanding',
  'meticulously', 'unwavering commitment', 'profound impact', 'lasting impact', 'far-reaching implications',
  'driving force', 'dynamic interplay', 'rich tapestry', 'ever-evolving', 'rapidly evolving', 'intricate web',
  'bridge the gap', 'break down silos', 'move the needle', 'shift the needle', 'raise the bar', 'set the stage',
  'drive meaningful change', 'across the board', 'future-proof', 'laser-focused', 'results-driven',
  'scalable solutions', 'tailored solutions', 'actionable insights', 'strategic imperative', 'key enabler',
  'critical juncture', 'cornerstone', 'beacon', 'crucible', 'usher in', 'elevate your', 'empower individuals',
  'maximize impact', 'enhance efficiency', 'streamline workflows', 'optimize outcomes', 'seamlessly integrate',
  'reimagine the future', 'unleash creativity', 'fuel growth', 'full potential', 'vital role', 'unique blend',
] as const;

export const transitions = [
  "it's worth noting that", "it's worth noting", 'it is worth noting that', 'it is important to note that',
  'it is important to note', "in today's fast-paced world", "in today's digital age", "let's dive in",
  "let's dive into", "let's unpack", "here's the catch", "here's the thing", 'at the end of the day',
  'in conclusion', 'furthermore', 'moreover', 'additionally', 'in summary', 'to sum up', 'all things considered',
  'as we have seen', 'as we move forward', 'with that in mind', 'having said that', 'that being said',
  'with this in mind', 'looking ahead', 'needless to say', 'it goes without saying', 'as a matter of fact',
  'from a broader perspective', 'in the grand scheme of things', 'in this day and age', 'in an era where',
  'fast forward to today', 'the bottom line is', 'the reality is', 'the question is', 'the key takeaway is',
  'one thing is clear', 'the fact of the matter is', 'on a deeper level', 'at its core', 'in essence',
  'across a range of', 'by the same token', 'in light of this', 'it bears repeating', 'to put it simply',
] as const;

export const chinese = [
  '赋能', '抓手', '破局', '深度剖析', '全方位', '值得注意的是', '总而言之', '不可否认的是', '毫无疑问',
  '持续发力', '提质增效', '行稳致远', '协同推进', '精准施策', '统筹兼顾', '多维度', '多层次',
  '全面提升', '深度融合', '创新驱动', '生态闭环', '降本增效', '底层逻辑', '顶层设计', '核心引擎',
  '重塑格局', '数字化转型', '高质量发展', '守正创新', '双向奔赴', '聚势而为', '锚定目标', '同频共振',
  '从某种意义上来说', '毋庸置疑', '显而易见', '综上所述', '由此可见', '不难发现', '随着时代的发展',
  '在当今时代', '立足当下', '展望未来', '注入新动能', '迎来新机遇', '开启新篇章', '迈上新台阶',
  '打造新标杆', '焕发新活力', '构建新生态', '释放潜能', '推动落地', '形成合力', '夯实基础',
] as const;

// These cues can serve a real rhetorical or domain purpose. Flag them for
// review without supplying an automatic substitution.
export const chineseReviewPhrases = [
  '说实话', '先把结论放最前面', '换句话说', '值得关注的是', '范式转移', '护城河', '打破壁垒', '重塑生态',
] as const;

// Only standalone, mechanical alternatives are offered as one-click edits.
export const simpleReplacements: ReadonlyMap<string, string> = new Map([
  ['leverage', 'use'], ['furthermore', 'also'], ['moreover', 'also'], ['additionally', 'also'],
  ['全方位', '全面'], ['深度剖析', '分析'],
]);

type Alternatives = readonly [string, string, string?];
const rewrites: Record<string, Alternatives> = {
  delve: ['look', 'dig', 'go deeper'], 'delve into': ['examine', 'look at', 'explore'],
  tapestry: ['mix', 'blend'], pivotal: ['key', 'decisive'], testament: ['sign', 'evidence'],
  realm: ['area', 'field'], landscape: ['field', 'market'], underscore: ['show', 'emphasize'],
  foster: ['encourage', 'support'], 'navigate the complexities': ['work through the details', 'manage the difficulties'],
  'game-changer': ['major change', 'big improvement'], seamless: ['smooth', 'straightforward'],
  leverage: ['use', 'draw on'], robust: ['reliable', 'strong'], holistic: ['comprehensive', 'overall'],
  synergy: ['teamwork', 'coordination'], 'paradigm shift': ['change in approach', 'new way of working'],
  unprecedented: ['never seen before', 'record-setting'], 'cutting-edge': ['advanced', 'new'],
  groundbreaking: ['new', 'original'], revolutionary: ['radically new', 'unconventional'],
  transformative: ['far-reaching', 'substantial'], trailblazing: ['pioneering', 'original'],
  'innovative solutions': ['new approaches', 'new ways to solve the problem'],
  'unlock the potential': ['make better use', 'make more'],
  'unlock new possibilities': ['open up new options', 'make new options possible'],
  'harness the power': ['make use', 'take advantage'], 'a wealth of': ['plenty of', 'many'],
  'a myriad of': ['many', 'a wide range of'], plethora: ['wide range', 'large number'],
  multifaceted: ['complex', 'varied'], 'nuanced understanding': ['clearer understanding', 'detailed view'],
  meticulously: ['carefully', 'thoroughly'], 'unwavering commitment': ['commitment', 'continued support'],
  'profound impact': ['major effect', 'big difference'], 'lasting impact': ['long-term effect', 'enduring change'],
  'far-reaching implications': ['wide consequences', 'effects beyond this case'],
  'driving force': ['main reason', 'main influence'], 'dynamic interplay': ['interaction', 'relationship'],
  'rich tapestry': ['mix', 'range'], 'rich tapestry of': ['mix of', 'range of', 'set of'],
  'ever-evolving': ['changing', 'still developing'], 'rapidly evolving': ['changing quickly', 'fast-changing'],
  'intricate web': ['network', 'complex set'], 'bridge the gap': ['close the gap', 'connect the two sides'],
  'break down silos': ['help teams share information', 'bring teams together'],
  'move the needle': ['make a difference', 'improve results'], 'shift the needle': ['make progress', 'change the outcome'],
  'raise the bar': ['set a higher standard', 'improve the standard'],
  'set the stage': ['prepare the way', 'set up what follows'],
  'drive meaningful change': ['make real improvements', 'change how things work'],
  'across the board': ['overall', 'in every area'], 'future-proof': ['make adaptable', 'prepare for future changes'],
  'laser-focused': ['focused', 'concentrating closely'], 'results-driven': ['focused on results', 'judged by results'],
  'scalable solutions': ['approaches that can grow', 'tools that handle growth'],
  'tailored solutions': ['custom approaches', 'tools designed for the task'],
  'actionable insights': ['practical findings', 'findings you can act on'],
  'strategic imperative': ['priority', 'necessary step'], 'key enabler': ['main support', 'essential ingredient'],
  'critical juncture': ['turning point', 'decisive moment'], cornerstone: ['foundation', 'basis'],
  beacon: ['guide', 'example'], crucible: ['test', 'trial'], 'usher in': ['bring in', 'mark the start of'],
  'elevate your': ['improve your', 'strengthen your'], 'empower individuals': ['help people act', 'give people more control'],
  'maximize impact': ['make the biggest difference', 'get the best results'],
  'enhance efficiency': ['save time', 'use fewer resources'],
  'streamline workflows': ['simplify the work', 'cut unnecessary steps'],
  'optimize outcomes': ['improve results', 'get better results'],
  'seamlessly integrate': ['fit together', 'connect easily'],
  'reimagine the future': ['consider what could change', 'explore what comes next'],
  'unleash creativity': ['encourage new ideas', 'make room for creative work'],
  'fuel growth': ['support growth', 'help it grow'], 'full potential': ['best performance', 'full capacity'],
  'vital role': ['important role', 'key part'], 'unique blend': ['distinct mix', 'unusual combination'],
  "it's worth noting that": ['', 'consider that'], "it's worth noting": ['', 'one point stands out'],
  'it is worth noting that': ['', 'consider that'], 'it is important to note that': ['', 'keep in mind that'],
  'it is important to note': ['', 'take note'], "in today's fast-paced world": ['', 'today'],
  "in today's digital age": ['', 'today'], "let's dive in": ['', 'let’s get started'],
  "let's dive into": ['let’s look at', 'let’s examine'], "let's unpack": ['let’s examine', 'let’s look at'],
  "here's the catch": ['', 'the difficulty is'], "here's the thing": ['', 'here’s what matters'],
  'at the end of the day': ['', 'ultimately'], 'in conclusion': ['', 'to conclude'],
  furthermore: ['also', 'in addition'], moreover: ['also', 'what’s more'], additionally: ['also', 'in addition'],
  'in summary': ['', 'in short'], 'to sum up': ['', 'in short'], 'all things considered': ['', 'on balance'],
  'as we have seen': ['', 'as shown above'], 'as we move forward': ['', 'from here'],
  'with that in mind': ['', 'given that'], 'having said that': ['still', 'even so'],
  'that being said': ['still', 'even so'], 'with this in mind': ['', 'given this'],
  'looking ahead': ['', 'next'], 'needless to say': ['', 'of course'], 'it goes without saying': ['', 'of course'],
  'as a matter of fact': ['', 'in fact'], 'from a broader perspective': ['', 'more broadly'],
  'in the grand scheme of things': ['', 'overall'], 'in this day and age': ['', 'today'],
  'in an era where': ['at a time when', 'when'], 'fast forward to today': ['today', 'now'],
  'the bottom line is': ['', 'the main point is'], 'the reality is': ['', 'in practice'],
  'the question is': ['what matters is', 'we need to ask'], 'the key takeaway is': ['', 'remember that'],
  'one thing is clear': ['', 'this much is clear'], 'the fact of the matter is': ['', 'in fact'],
  'on a deeper level': ['', 'underneath that'], 'at its core': ['', 'fundamentally'],
  'in essence': ['', 'in short'], 'across a range of': ['in several', 'across several'],
  'by the same token': ['similarly', 'for the same reason'], 'in light of this': ['given this', 'for that reason'],
  'it bears repeating': ['', 'again'], 'to put it simply': ['', 'in plain terms'],
  赋能: ['支持', '帮助', '提升'], 抓手: ['办法', '工具'], 破局: ['打开局面', '找到出路'],
  深度剖析: ['分析', '仔细研究'], 全方位: ['全面', '从各方面'], 值得注意的是: ['', '注意', '有一点很重要'],
  总而言之: ['', '简言之', '说到底'], 不可否认的是: ['', '应当承认'], 毫无疑问: ['', '可以确定'],
  持续发力: ['继续努力', '继续推进'], 提质增效: ['改善质量和效率', '做得更好更快'],
  行稳致远: ['稳步推进', '打好长期基础'], 协同推进: ['共同推进', '合力完成'],
  精准施策: ['按实际情况处理', '对症下药'], 统筹兼顾: ['兼顾各方', '协调安排'],
  多维度: ['从多个方面', '从不同角度'], 多层次: ['分层', '多个层面'],
  全面提升: ['整体改善', '普遍提高'], 深度融合: ['紧密结合', '充分结合'],
  创新驱动: ['靠新方法推动', '用新技术推动'], 生态闭环: ['完整流程', '覆盖各环节的体系'],
  降本增效: ['降低成本并提高效率', '省钱省时'], 底层逻辑: ['基本原理', '根本原因'],
  顶层设计: ['总体规划', '整体方案'], 核心引擎: ['主要动力', '关键因素'],
  重塑格局: ['改变现状', '改变竞争局面'], 数字化转型: ['改用数字工具', '推进数字化'],
  高质量发展: ['改善发展质量', '稳步改善'], 守正创新: ['保留有效做法并尝试新方法', '在原有基础上改进'],
  双向奔赴: ['双方都愿意合作', '双方共同努力'], 聚势而为: ['借势行动', '利用现有条件'],
  锚定目标: ['明确目标', '盯紧目标'], 同频共振: ['步调一致', '相互配合'],
  从某种意义上来说: ['', '在这一点上'], 毋庸置疑: ['', '可以肯定'], 显而易见: ['', '这很明显'],
  综上所述: ['', '简言之'], 由此可见: ['可见', '这说明'], 不难发现: ['', '可以看出'],
  随着时代的发展: ['', '近年来'], 在当今时代: ['', '如今'], 立足当下: ['', '眼下'],
  展望未来: ['', '接下来'], 注入新动能: ['带来新动力', '提供新的支持'],
  迎来新机遇: ['获得新机会', '遇到新机会'], 开启新篇章: ['进入新阶段', '开始新的工作'],
  迈上新台阶: ['有所进步', '提高到新水平'], 打造新标杆: ['树立新标准', '做出新示范'],
  焕发新活力: ['恢复活力', '重新活跃起来'], 构建新生态: ['建立新体系', '搭建新合作网络'],
  释放潜能: ['发挥潜力', '用好现有能力'], 推动落地: ['推动实施', '落实'],
  形成合力: ['合力推进', '合作'], 夯实基础: ['打好基础', '巩固基础'],
  具体来说: ['', '举例来说', '比如'], 在此背景下: ['', '在这种情况下'],
};

export const expandedVocabulary = [...vocabulary, 'delve into', 'rich tapestry of'];
export const expandedChinese = [...chinese, '具体来说', '在此背景下'];
export function rewriteAlternatives(phrase: string) {
  return rewrites[phrase.toLowerCase().replaceAll('’', "'").replace(/[ \t]+/g, ' ')] ?? [];
}

export function lexiconEntries(locale: 'en' | 'zh') {
  return (locale === 'zh' ? expandedChinese : [...expandedVocabulary, ...transitions]).map(phrase => {
    const alternatives = rewriteAlternatives(phrase);
    return { phrase, preferred: alternatives[0], alternatives };
  });
}
