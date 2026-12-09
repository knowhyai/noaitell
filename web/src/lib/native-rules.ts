import type { AuditLanguage } from '../engine/language';

type NativeLanguage = Exclude<AuditLanguage, 'en'>;
type Phrase = readonly [source: string, suggestion: string, replacement?: string];

const zhOpenings: readonly Phrase[] = [
  ['在这个快速发展的时代', '删掉时代背景，直接写发生了什么。', ''],
  ['在這個快速發展的時代', '刪掉時代背景，直接寫發生了什麼。', ''],
  ['扮演着至关重要的角色', '写清它具体影响了什么。', '很重要'],
  ['扮演著至關重要的角色', '寫清它具體影響了什麼。', '很重要'],
  ['让我们一起深入探讨', '直接提出要讨论的问题。', '我们来看看'],
  ['讓我們一起深入探討', '直接提出要討論的問題。', '我們來看看'],
  ['不容忽视的是', '直接写出需要留意的问题。', ''],
  ['归根结底', '把真正起作用的原因写出来。', ''],
  ['换言之', '两句意思相同就留一句；确需解释时可以说“也就是说”。', '也就是说'],
  ['值得注意的是', '直接告诉读者需要留意什么。', ''],
  ['总而言之', '用一个具体结果收尾，省掉引导语。', ''],
  ['综上所述', '直接交代结论。', ''],
  ['显而易见', '把读者看得见的依据写出来。', ''],
  ['顯而易見', '把讀者看得見的依據寫出來。', ''],
  ['換言之', '兩句意思相同就留一句；確需解釋時可用「也就是說」。', '也就是說'],
  ['不容忽視的是', '直接寫出需要留意的問題。', ''],
  ['歸根結底', '把真正起作用的原因寫出來。', ''],
  ['總而言之', '直接交代具體結果。', ''],
  ['綜上所述', '直接交代結論。', ''],
];
const zhBuzzwords: readonly Phrase[] = [
  ['赋能', '写清给谁提供了什么帮助。', '帮助'],
  ['賦能', '寫清給誰提供了什麼幫助。', '幫助'],
  ['抓手', '直接写靠哪项措施推进。'],
  ['闭环', '写出谁负责跟进、以什么作为完成标准。'],
  ['閉環', '寫出誰負責跟進、以什麼作為完成標準。'],
  ['底层逻辑', '直接解释原因或实际运行方式。'],
  ['底層邏輯', '直接解釋原因或實際運作方式。'],
  ['降本增效', '说清是哪项成本降低、哪一步省了时间。'],
  ['全方位', '列出实际覆盖的范围。'],
  ['深度剖析', '用“分析”，再交代分析了什么。', '分析'],
  ['重塑格局', '指出哪一项关系或做法变了。'],
  ['生态体系', '点名参与的人、团队或系统。'],
  ['生態體系', '點名參與的人、團隊或系統。'],
  ['多维度', '直接列出比较的几个方面。'],
  ['多維度', '直接列出比較的幾個面向。'],
];
export const exemptTechnicalChinese = /^(?:抓手|闭环|閉環|底层逻辑|底層邏輯|生态体系|生態體系|多维度|多維度)$/u;

const phrasePacks: Record<Exclude<NativeLanguage, 'zh'>, readonly Phrase[]> = {
  ja: [
    ['と言えるでしょう', '根拠を示し、断定できる範囲で言い切りましょう。', 'と言えます'],
    ['重要な役割を果たしています', '具体的に何を支えているのかを書きましょう。'],
    ['さらに、', 'つながりが明らかなら、接続語を省きましょう。', ''],
    ['一方で、', '何が対照的なのかを示しましょう。', '対して、'],
    ['結論として', '結論から書き始めましょう。', ''],
    ['急速に変化する現代において', '何がどう変わったのか、具体例から始めましょう。', ''],
    ['多角的な視点から', 'どの視点で見るのかを具体的に示しましょう。'],
    ['不可欠な存在', '何に欠かせないのかを明記しましょう。'],
    ['まとめると', '読み手に持ち帰ってほしい要点を直接書きましょう。', ''],
  ],
  es: [
    ['en el mundo actual', 'Abre con el cambio concreto que afecta al lector.', ''],
    ['cabe destacar', 'Expón el hecho y explica por qué importa.', 'conviene señalar'],
    ['sin lugar a dudas', 'Da la evidencia o ajusta el grado de certeza.', ''],
    ['desempeña un papel crucial', 'Di qué función cumple y para quién.', 'es importante'],
    ['en resumen', 'Da el resultado directamente.', ''],
    ['en conclusión', 'Cierra con una consecuencia concreta.', ''],
    ['hoy en día', 'Si el momento importa, precisa desde cuándo.', 'hoy'],
    ['más allá de', 'Aclara qué añade el segundo punto al primero.'],
  ],
  fr: [
    ['dans un monde en constante évolution', 'Commencez par le changement concret qui concerne le lecteur.', ''],
    ['il est essentiel de noter', 'Énoncez le fait et expliquez son importance.'],
    ['force est de constater', 'Présentez le constat et sa preuve.', 'on constate'],
    ['joue un rôle crucial', 'Précisez l’action ou l’effet observé.', 'compte'],
    ['en conclusion', 'Terminez sur une conséquence concrète.', ''],
    ['en résumé', 'Formulez directement le résultat.', ''],
    ['véritable levier', 'Nommez le moyen employé et son effet.'],
  ],
  de: [
    ['in der heutigen schnelllebigen Zeit', 'Beginnen Sie mit der konkreten Veränderung.', ''],
    ['darüber hinaus', 'Zeigen Sie den Zusammenhang oder beginnen Sie direkt mit dem nächsten Punkt.', 'außerdem'],
    ['zusammenfassend lässt sich sagen', 'Nennen Sie direkt das Ergebnis.', ''],
    ['eine entscheidende Rolle spielen', 'Erklären Sie, was genau davon abhängt.', 'wichtig sein'],
    ['es ist wichtig zu beachten', 'Nennen Sie den Hinweis und erklären Sie, warum er gilt.'],
    ['zweifellos', 'Belegen Sie die Aussage oder formulieren Sie vorsichtiger.', ''],
  ],
};

const copy = {
  zh: { reason: '这处固定说法可能盖过正文里的具体信息。', rhythm: '句子长短很接近，读起来容易踩在同一个拍子上。', revise: '短句交代结论，下一句再补充原因或细节。' },
  ja: { reason: '定型表現に頼ると、主張や根拠が伝わりにくくなります。', rhythm: '文の長さがそろい、単調に聞こえます。', revise: '結論は短く書き、理由や補足は次の文に分けましょう。' },
  es: { reason: 'La fórmula puede restar espacio al dato o al argumento.', rhythm: 'Las frases tienen longitudes muy parecidas.', revise: 'Pon la idea principal en una frase breve y desarrolla el motivo en la siguiente.' },
  fr: { reason: 'La formule peut masquer le fait ou l’argument précis.', rhythm: 'Les phrases ont des longueurs très proches.', revise: 'Placez l’idée principale dans une phrase courte, puis développez-la.' },
  de: { reason: 'Die Floskel kann vom konkreten Sachverhalt ablenken.', rhythm: 'Die Sätze sind fast gleich lang.', revise: 'Nennen Sie die Kernaussage kurz und führen Sie die Begründung im nächsten Satz aus.' },
};
export const nativeCopy = copy;

function makePack(phrases: readonly Phrase[], bounded: boolean) {
  const entries = new Map(phrases.map(([source, ...entry]) => [source.toLowerCase(), { suggestion: entry[0], replacement: entry[1] }]));
  const alternatives = [...entries.keys()].sort((a, b) => b.length - a.length).map(source => source.replaceAll(' ', '[ \\t]+')).join('|');
  const pattern = new RegExp(bounded ? `(?<![\\p{L}\\p{M}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{M}\\p{N}_])` : alternatives, 'giu');
  return { entries, pattern };
}

const packs = {
  zh: makePack([...zhOpenings, ...zhBuzzwords], false), ja: makePack(phrasePacks.ja, false),
  es: makePack(phrasePacks.es, true), fr: makePack(phrasePacks.fr, true), de: makePack(phrasePacks.de, true),
};
const zhTerms = new Set(zhBuzzwords.map(([source]) => source));

export function nativeLexical(text: string, offset: number, language: NativeLanguage, technical: boolean) {
  const { entries, pattern } = packs[language];
  return [...text.matchAll(pattern)].flatMap(hit => {
    const key = hit[0].toLowerCase().replace(/[ \t]+/g, ' ');
    if (language === 'zh' && technical && exemptTechnicalChinese.test(key)) return [];
    const category = language === 'zh' ? 'chinese' as const : 'vocabulary' as const;
    const ruleId = language === 'zh' ? (zhTerms.has(key) ? 'native-zh-buzzword' : 'native-zh-translationese') : `native-${language}-phrase`;
    return [{ start: offset + hit.index, end: offset + hit.index + hit[0].length, category, ruleId, label: hit[0],
      reason: copy[language].reason, ...entries.get(key)! }];
  });
}

export const nativeStructures = [
  { id: 'native-zh-paired', weight: 'structure', priority: -1, label: '重复递进句式',
    reason: '相邻句子都用“不仅……而且……”来推同一层意思。', suggestion: '把两件事分别写清楚，有因果关系就直接交代。' },
  { id: 'native-zh-ordered', weight: 'steps', priority: -1, label: '固定三段顺序',
    reason: '“首先、其次、最后”让相邻的观点看起来像流程。', suggestion: '操作确有顺序时保留；列观点时从每段的主张开始。' },
  { id: 'native-zh-bold', weight: 'cadence', priority: -1, label: '连续加粗的列表标签',
    reason: '连续列表使用相同的加粗标签。', suggestion: '从每项的实际行动写起，保留能帮读者定位的加粗。' },
  { id: 'native-zh-ngram', weight: 'cadence', label: '短词组反复出现',
    reason: '许多相同的两字或三字组合在正文里反复出现。', suggestion: '核对是否在反复陈述同一观点；专有名词应保留。' },
  { id: 'native-ja-register', weight: 'structure', label: '文体の混在',
    reason: '同じ段落で敬体と常体の文末が混在しています。', suggestion: '読み手に合わせて、この段落の文末を「です・ます」か「だ・である」にそろえましょう。' },
  { id: 'native-es-paired', weight: 'structure', label: 'Contraste prefabricado',
    reason: 'La fórmula «no solo…, sino también…» puede ocultar la relación entre las ideas.',
    suggestion: 'Expresa cada idea directamente o explica qué añade la segunda.' },
  { id: 'native-fr-paired', weight: 'structure', label: 'Opposition toute faite',
    reason: 'La structure « non seulement…, mais aussi… » alourdit parfois le lien entre les idées.',
    suggestion: 'Énoncez les deux faits ou expliquez leur lien.' },
  { id: 'native-de-paired', weight: 'structure', label: 'Formelhafte Gegenüberstellung',
    reason: '„Nicht nur …, sondern auch …“ kann einen einfachen Zusammenhang unnötig verlängern.',
    suggestion: 'Nennen Sie beide Punkte direkt und erklären Sie bei Bedarf den Zusammenhang.' },
] as const;
type NativeStructure = typeof nativeStructures[number]['id'];
const paired = {
  es: /(?<![\p{L}\p{M}])no solo\b[^.!?;\r\n]{2,100}?\bsino tambi[eé]n\b/giu,
  fr: /(?<![\p{L}\p{M}])non seulement\b[^.!?;\r\n]{2,100}?\bmais aussi\b/giu,
  de: /(?<![\p{L}\p{M}])nicht nur\b[^.!?;\r\n]{2,100}?\bsondern auch\b/giu,
};
export function nativeShape(text: string, offset: number, language: NativeLanguage, technical: boolean) {
  const cues: { ruleId: NativeStructure; start: number; end: number }[] = [];
  const add = (ruleId: NativeStructure, index: number, length: number) => cues.push({ ruleId, start: offset + index, end: offset + index + length });
  if (language === 'zh') {
    const pairs = [...text.matchAll(/不[仅僅][^。！？；\r\n]{1,80}?而且[^。！？；\r\n]{1,80}/gu)];
    let previous = -2;
    for (let i = 1; i < pairs.length; i++) {
      const end = pairs[i - 1].index + pairs[i - 1][0].length;
      if (i > previous + 1 && /^[。！？；，、 \t\r\n]{0,4}(?:[\p{Script=Han}]{1,14})?$/u.test(text.slice(end, pairs[i].index))) {
        add('native-zh-paired', pairs[i - 1].index, pairs[i].index + pairs[i][0].length - pairs[i - 1].index);
        previous = i;
      }
    }
    if (!technical) for (const hit of text.matchAll(/首先[，、,:：][^。！？；\r\n]{1,80}[。！？；]\s*其次[，、,:：][^。！？；\r\n]{1,80}[。！？；]\s*(?:最后|最後)[，、,:：][^。！？；\r\n]{1,80}/gu)) {
      add('native-zh-ordered', hit.index, hit[0].length);
    }
    for (const hit of text.matchAll(/^[ \t]*(?:\d+[.)]|[-*+])[ \t]+\*\*[^*\r\n]{1,45}\*\*[：:][^\r\n]*(?:\r?\n[ \t]*(?:\d+[.)]|[-*+])[ \t]+\*\*[^*\r\n]{1,45}\*\*[：:][^\r\n]*){2,}/gmu)) {
      add('native-zh-bold', hit.index, hit[0].length);
    }
  } else if (language === 'ja') {
    for (const paragraph of text.matchAll(/[^\r\n]+(?:\r?\n(?![ \t]*\r?\n)[^\r\n]+)*/gu)) {
      const endings = [...paragraph[0].matchAll(/(である|だった|ではない|だ|です|でした|ます|ました|ません)(?=[。！？])/gu)];
      const first = endings[0];
      if (!first) continue;
      const polite = /^(?:で[しす]|ま)/u.test(first[0]);
      const drift = endings.find(hit => /^(?:で[しす]|ま)/u.test(hit[0]) !== polite);
      if (drift) add('native-ja-register', paragraph.index + drift.index, drift[0].length);
    }
  } else {
    for (const hit of text.matchAll(paired[language])) add(`native-${language}-paired`, hit.index, hit[0].length);
  }
  return cues;
}
