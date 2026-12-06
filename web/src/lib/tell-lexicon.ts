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

// Only standalone, mechanical alternatives are offered as one-click edits.
export const simpleReplacements: ReadonlyMap<string, string> = new Map([
  ['leverage', 'use'], ['furthermore', 'also'], ['moreover', 'also'], ['additionally', 'also'],
  ['全方位', '全面'], ['深度剖析', '分析'],
]);
