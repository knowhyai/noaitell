// Deterministic pseudo-random inputs for the golden hashes in golden.test.ts.
// The generator must stay stable: the hashes were recorded from a reference engine run.
export function corpusCases(): string[] {
  const random = (seed: number) => {
    let state = seed >>> 0;
    return () => {
      state = (state + 0x6D2B79F5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };
  const next = random(0x5EED);
  const pick = <T>(bank: readonly T[]): T => bank[Math.floor(next() * bank.length)]!;
  const words = ['not', 'just', 'but', 'also', 'software', 'It', "It's", 'is', 'about', 'important', 'to', 'note', 'that', 'In', "today's", 'fast-paced', 'digital', 'world', 'landscape', "Let's", 'dive', 'into', 'delve', 'First', 'Second', 'Third', 'firstly', 'finally', 'Lastly', 'first', 'second', 'prize', 'a', 'testament', 'Whether', "you're", 'or', 'and', 'plays', 'crucial', 'role', 'pаypal', 'Привет', 'ΑΒΓ', 'hello', 'world', 'x', '10', '3.14', 'v1.2', 'flexibility', 'scalability', 'reliability', 'offers', 'the', 'key', 'is', 'From', 'innovation', 'transformation', 'empowers', 'teams'];
  const zh = ['不仅', '更是', '不是', '而是', '随着', '人工智能', '不断', '发展', '值得', '注意', '的是', '综上所述', '首先', '其次', '最后', '第一步', '第二步', '第一', '第二', '这', '是', '中文', '说明', '内容', '创作', '正在', '被', '重塑', '效率', '工具', '方式', '数据', '显示', '趋势', '我们', '要', '把', '目标', '拆小', '每天', '复盘', '长期', '跟踪', '赋能', '抓手', '闭环', '提质增效', '降本增效', '协同联动', '不但', '而且', '还', '更需要', '再次', '然后', '今年', '名', '次', '天'];
  const punct = ['.', ',', '!', '?', '。', '，', '！', '？', '—', '–', '“', '”', '‘', '’', '…', ';', ':', '-', '(', ')', '"', "'", '>', '#', '*', '`', '[', ']', '【', '†', '】', '|', '/', '、', '「', '」', '）'];
  const space = [' ', ' ', ' ', '  ', '\t', '\n', '\n\n', '\n\n\n', '\r\n', ' \n', '\n ', '   ', '\t\t'];
  const hidden = ['\u200B', '\u2060', '\u00AD', '\uFEFF', '\u200E', '\u200F', '\u202A', '\u202B', '\u202C', '\u202D', '\u202E', '\u2066', '\u2067', '\u2068', '\u2069', '\u200C', '\u200D', '\u00A0', '\u202F', '\u2000', '\u2001', '\u2002', '\u2003', '\u2004', '\u2005', '\u2006', '\u2007', '\u2008', '\u2009', '\u200A', '\u3000', '\u200B\u034F\u2060\u200B'];
  const glyphs = ['👩', '🏽', '💻', '❤', '\uFE0F', '🔥', '🏳', '🌈', '😀', '🧟', '♂', 'e', '\u0301', 'द', 'े', 'व', 'न', 'ा', 'ग', 'र', 'ी', 'ह', 'ि', 'म', 'می', 'روم', 'العربية', '\u0338', 'q', '\u20D0', '🇨', '🇳', '\uD800', '\uDC00', 'é', 'A', 'а', 'е', 'о', 'р', 'Α', 'В', 'Ѕ'];
  const markdown = ['# ', '## ', '###### ', '**', '*', '- ', '+ ', '1. ', '2. ', '```', '~~~', '```js', '`', '``', '> ', ' >> ', '[x]', '[a]', '[not just X, but Y]', '[这里]', '(https://x.test/p?utm_source=1&id=2)', '(https://a.test/)', '(http://b.test/?fbclid=abc)', '[1]', '[12]', '【†source】', 'https://example.com/a.b?x=1.2', 'www.example.com/', 'example.com', 'tree_(data_structure)', 'cоnst', ' ', '', ''];
  const phrases = ["Let's dive into the key benefits. ", 'delve into the details. ', "It's important to note that results may vary. ", 'It should be noted that ', "It's not about speed. It's about precision. ", 'It is not just software, but a new way of thinking. ', "In today's fast-paced digital world, efficiency is everything. ", 'Sleep plays a crucial role in recovery. ', 'It is a testament to community support. ', "Whether you're a student or a professional, this tool helps. ", 'From innovation to transformation, AI reshapes everything. ', 'This approach offers flexibility, scalability, and reliability. ', 'In conclusion, technology helps. ', 'The key is focus. The key is speed. The key is cost. ', '这不仅提高了效率，更改变了团队协作的方式。', '真正重要的不是效率，而是价值。', '随着人工智能的不断发展，内容创作正在被重塑。', '在当今数字化时代，内容创作正在被重塑。', '值得注意的是，这一趋势具有深远意义。', '综上所述，我们应积极拥抱变化。', '它是一种工具，是一种习惯，更是一种思维方式。', '首先要明确目标。', '其次要保持专注。', '最后要坚持复盘。', '通过数据赋能业务，形成增长闭环。', '我们要提质增效、降本增效、协同联动。', 'First, define the goal. ', 'Second, pick the metric. ', 'Finally, publish the results. ', '首先，回顾进度；', '再次，确认风险；', '最后，同步排期。', '第一步要准备环境。', '第二步要安装依赖。', '第三步要运行测试。'];
  const banks = [words, zh, punct, space, hidden, glyphs, markdown, phrases];
  const weights = [0.26, 0.2, 0.11, 0.11, 0.06, 0.07, 0.09, 0.1];
  const build = (tokens: number): string => {
    let text = '';
    for (let i = 0; i < tokens; i++) {
      let r = next(), bank = banks[0]!;
      for (let k = 0; k < banks.length; k++) { if (r < weights[k]!) { bank = banks[k]!; break; } r -= weights[k]!; }
      text += pick(bank);
    }
    return text;
  };
  const cases = [
    '', ' ', '\n', '\u200B', '\u200D', 'A\u200BB', 'A\u200DB', '👩\u200D💻', 'a\u200Db', 'می\u200Cروم', '\u200B\u034F\u2060\u200B', 'x\u200B\u034F\u2060\u200By', 'a\u034Fb',
    '```js\n  const cоnst = "a\u200Bb  c—d";\n```\n`a\u200Bb  cоnst—d`\n> a\u200Bb  cоnst—d\n[x](https://example.com/a—b?value=cоnst)',
    '# Title\n\nIt is not just **bold**, but **more** — really.\n\nVisit [our guide](https://example.com/guide?utm_source=chatgpt.com&id=42) for more.\u200B\u0020\u0020\n\n【†source】',
    '```\n[x](https://example.com?utm_source=test)\n```', '~~~ts\nnot just a tool, but a platform\n~~~\n   > not just a tool, but a platform', '   ~~~~ts\r\n  a\u200Bb  cоnst—d\r\n   ~~~~', '````\n```\n  x\u200By\n````',
    '   \n\n  ', 'Plain text with no tells at all, just a normal sentence.', '他说：“综上所述——这是一句完整的中文”。', '中文“引号”与——是正常排版。',
    '- Root item\n  - Child item\n  - Child two', 'We compare the following values:\n> 5\n- 10\n  > 2 + 3\n  - 1.5\n- ∞', '  > Quoted words', '#  Heading', 'hello**world** this is inlineCode test [linkText](https://example.com?utm_source=test)',
    'https://en.wikipedia.org/wiki/Tree_(data_structure)', '[label](https://example.com/(unclosed)', 'It is not about AI at v1.0.5, it is about detection algorithms.', 'It is not just https://example.com/a.b?x=1.2, but a platform for writers.',
    'pаypal', 'СОР Привет ΑΒΓ pаypal', '❤️‍🔥 🏳️‍🌈 👩🏽‍💻', 'A \u200D B \u200C C ❤️‍🔥', '\uFEFFstart', 'end\u00AD', 'a\u202Fb\u00A0c\u2003d\u3000e',
  ];
  for (let i = 0; i < 700; i++) cases.push(build(1 + Math.floor(next() * 90)));
  for (let i = 0; i < 12; i++) cases.push(build(600 + Math.floor(next() * 1200)));
  return cases;
}
