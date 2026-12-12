"use strict";
(() => {
  // ../web/src/engine/rules.ts
  var rx = (re, label) => (s) => {
    const out = [];
    let m;
    const flags = re.flags.includes("g") ? re.flags : re.flags + "g";
    const r = new RegExp(re.source, flags);
    while (m = r.exec(s)) out.push({ start: m.index, end: m.index + m[0].length, label });
    return out;
  };
  var rule = (id, language, confidence, description, matcher, enabled, testCases) => ({ id, language, category: "sentence-pattern", confidence, autoFix: false, description, matcher, threshold: { repeat: 2 }, exemptions: ["code blocks", "quotes", "links", "user whitelist"], testCases, enabled });
  var rules = [
    rule("EN01", "en", "high", "否定式升级：用对偶把普通陈述包装成升级结论。", rx(/\bnot just\b[\s\S]{1,80}?\bbut\s+(?:also\s+)?\w+/i, "Not just X, but Y"), true, [{ text: "It is not just software, but a new way of thinking.", matches: true }, { text: "Not just a list.", matches: false }]),
    rule("EN02", "en", "high", "纠正式对偶：值得确认是否是刻意的模板化对比。", rx(/\bit(?:'s| is) not about\b[\s\S]{1,100}?\bit(?:'s| is) about\b/i, "It's not about X, it's about Y"), true, [{ text: "It's not about speed. It's about precision.", matches: true }, { text: "It is about speed.", matches: false }]),
    rule("EN05", "en", "high", "元话语开场常见于模板化导语，请人工确认。", rx(/\b(?:let's\s+(?:dive into|explore|unpack)|delve into)\b/i, "Meta opening"), true, [{ text: "Let's dive into the key benefits.", matches: true }, { text: "We studied the key benefits.", matches: false }]),
    rule("EN08", "en", "high", "时代背景开场是常见的泛化套壳。", rx(/^\s*in\s+(?:today's\s+)?(?:(?:fast-paced|modern|digital|ever-evolving|rapidly changing)\s+){1,2}(?:world|landscape|era|age|environment)\b/i, "Era-setting opening"), true, [{ text: "In today's fast-paced digital world, efficiency is everything.", matches: true }, { text: "Efficiency matters in a digital world.", matches: false }]),
    rule("EN10", "en", "medium", "元话语填充可删减或改为具体事实。", rx(/^\s*(?:it(?:'s| is)\s+(?:important|worth|crucial|essential)\s+to\s+(?:note|remember|mention|highlight)|it should be noted that)\b/i, "Meta filler"), true, [{ text: "It's important to note that results may vary.", matches: true }, { text: "Results vary.", matches: false }]),
    rule("ZH01", "zh", "medium", "“不仅—更是”双标记是常见的升级对偶。", rx(/(?:不仅|不但)[^。！？]{1,40}?(?:更|更是|而且|还)/, "不仅—更是"), true, [{ text: "这不仅提高了效率，更改变了团队协作的方式。", matches: true }, { text: "不仅提高了效率。", matches: false }]),
    rule("ZH02", "zh", "medium", "“不是—而是”结构值得确认是否需要保留。", rx(/不是[^。！？]{1,50}?而是/, "不是—而是"), true, [{ text: "真正重要的不是效率，而是价值。", matches: true }, { text: "这不是效率问题。", matches: false }]),
    rule("ZH04", "zh", "medium", "时代背景套壳可改为具体背景或数据。", rx(/(?<![^，,；;\s])(?:在(?:当今|如今|当下)[^，,。！？]{0,35}?(?:的)?(?:时代|社会|背景|环境)(?:下)?|随着[^，,。！？]{1,35}?(?:不断|日益|快速|持续)(?:发展|普及|进步))/, "时代背景套壳"), true, [{ text: "随着人工智能的不断发展，内容创作正在被重塑。", matches: true }, { text: "在当今数字化时代，内容创作正在被重塑。", matches: true }, { text: "2024年随着市场发展，销量上升。", matches: false }]),
    rule("ZH05", "zh", "medium", "空泛强调开场应由具体证据支撑。", rx(/(?:值得注意的是|需要指出的是|值得一提的是|不容忽视的是|不可否认|毋庸置疑)[，,]?/, "空泛强调"), true, [{ text: "值得注意的是，这一趋势具有深远意义。", matches: true }, { text: "数据显示，值得注意的是趋势上升。", matches: true }, { text: "数据显示，趋势上升。", matches: false }]),
    rule("ZH06", "zh", "medium", "机械收束语仅在末段值得人工复核。", rx(/^\s*(?:综上所述|总而言之|总的来看|不难发现)(?:[，,]|\s|$)/, "机械收束"), true, [{ text: "综上所述，我们应积极拥抱变化。", matches: true }, { text: "总而言之的定义很有趣。", matches: false }]),
    // Experimental data stays shipped but disabled.
    rule("EN03", "en", "medium", "From X to Y expansion.", rx(/\bfrom\s+[A-Za-z]+\s+to\s+[A-Za-z]+/i, "From X to Y"), false, [{ text: "From innovation to transformation.", matches: true }, { text: "From 1 to 2.", matches: false }]),
    rule("EN04", "en", "medium", "Three-part repetition.", rx(/\b(?:\w+\s+){1,3}\w+\.\s+(?:\w+\s+){1,3}\w+\.\s+(?:\w+\s+){1,3}\w+\./i, "Three-part repetition"), false, [{ text: "It empowers teams. It accelerates growth. It unlocks potential.", matches: true }, { text: "One sentence.", matches: false }]),
    rule("EN06", "en", "low", "Mechanical conclusion.", rx(/^\s*(?:in conclusion|to sum up)\b/i, "Mechanical conclusion"), false, [{ text: "In conclusion, technology helps.", matches: true }, { text: "Technology helps.", matches: false }]),
    rule("EN07", "en", "medium", "Repeated paragraph opening.", rx(/^the key is/mi, "Repeated opening"), false, [{ text: "The key is focus.", matches: true }, { text: "Focus matters.", matches: false }]),
    rule("EN09", "en", "medium", "Abstract noun trio.", rx(/\b(?:flexibility|scalability|reliability),\s+\w+,?\s+(?:and\s+)?\w+/i, "Abstract trio"), false, [{ text: "This offers flexibility, scalability, and reliability.", matches: true }, { text: "It offers apples, pears, and plums.", matches: false }]),
    rule("EN11", "en", "medium", "Crucial role.", rx(/\bplays? a (?:crucial|vital|pivotal|key|significant|critical) role\b/i, "Crucial role"), false, [{ text: "Sleep plays a crucial role in recovery.", matches: true }, { text: "Sleep helps recovery.", matches: false }]),
    rule("EN12", "en", "high", "Testament phrase.", rx(/\ba testament to\b/i, "A testament to"), false, [{ text: "It is a testament to support.", matches: true }, { text: "It proves support.", matches: false }]),
    rule("EN13", "en", "medium", "Whether you are framing.", rx(/^\s*whether you(?:'re| are)\b.*\b(?:or|and)\b/i, "Whether you are"), false, [{ text: "Whether you're a student or professional, it helps.", matches: true }, { text: "Students can use it.", matches: false }]),
    rule("ZH03", "zh", "medium", "排比递进。", rx(/是[^，。]{1,15}[，,]是[^，。]{1,15}[，,]更是/, "排比递进"), false, [{ text: "它是一种工具，是一种习惯，更是一种思维方式。", matches: true }, { text: "它是一种工具。", matches: false }]),
    rule("ZH07", "zh", "medium", "重复段首模板：≥3 个相邻段落以「首先要/其次要/最后要」等固定框架展开，请人工确认是否为模板化展开；操作教程、步骤说明等真实逻辑顺序豁免（裸过渡词「首先/其次/最后」不在本规则内）。", rx(/^\s*(?:首先需要|其次需要|再次需要|最后需要|首先要|其次要|再次要|最后要)/, "重复段首"), false, [{ text: "首先要明确目标，再谈执行。", matches: true }, { text: "我们首先要考虑成本。", matches: false }]),
    rule("ZH08", "zh", "medium", "四字格三连。", rx(/[\u4e00-\u9fff]{4}[、，][\u4e00-\u9fff]{4}[、，][\u4e00-\u9fff]{4}/, "四字格三连"), false, [{ text: "提质增效、降本增效、协同联动", matches: true }, { text: "提质增效、协同联动", matches: false }]),
    rule("ZH09", "zh", "medium", "黑话/官样词。", rx(/(?:赋能|抓手|闭环|颗粒度|拉通|沉淀|打法|组合拳|致力于打造|深度融合)/, "黑话词"), false, [{ text: "通过数据赋能业务，形成增长闭环。", matches: true }, { text: "通过数据帮助业务。", matches: false }])
  ];

  // ../web/src/engine/links.ts
  function markdownLinks(text) {
    const links = [];
    const opening = /\[((?:\\.|[^\]\\\n])*)\]\(/g;
    let match;
    while (match = opening.exec(text)) {
      const urlStart = opening.lastIndex;
      let depth = 1, end = urlStart;
      for (; end < text.length; end++) {
        const char = text[end];
        if (char === "\n" || /\s/.test(char)) break;
        if (char === "\\") {
          end++;
          continue;
        }
        if (char === "(") depth++;
        if (char === ")") {
          depth--;
          if (depth === 0) break;
        }
      }
      if (depth !== 0) continue;
      links.push({ start: match.index, end: end + 1, label: match[1], url: text.slice(urlStart, end), urlStart, urlEnd: end });
      opening.lastIndex = end + 1;
    }
    return links;
  }
  var isTrackingKey = (key) => /^utm_/i.test(key) || ["fbclid", "gclid"].includes(key.toLowerCase());
  function trackingKeys(url) {
    try {
      if (!/^https?:\/\//i.test(url)) return [];
      return [...new URL(url).searchParams.keys()].filter(isTrackingKey);
    } catch {
      return [];
    }
  }
  function stripTracking(url) {
    if (!trackingKeys(url).length) return url;
    const queryStart = url.indexOf("?");
    const hashStart = url.indexOf("#", queryStart);
    const queryEnd = hashStart < 0 ? url.length : hashStart;
    const query = url.slice(queryStart + 1, queryEnd).split("&").filter((part) => {
      const key = new URLSearchParams(part).keys().next().value;
      return key === void 0 || !isTrackingKey(key);
    }).join("&");
    return url.slice(0, queryStart) + (query ? `?${query}` : "") + url.slice(queryEnd);
  }
  function bareUrlRanges(text) {
    const ranges = [];
    const url = /(?:https?:\/\/|www\.)[^\s<>"`]+|\b(?:[a-z\d-]+\.)+[a-z]{2,}(?:[/?#][^\s<>"`]*)?/gi;
    for (const match of text.matchAll(url)) {
      const value = match[0].replace(/[.!?。！？,;:]+$/, "");
      ranges.push({ start: match.index, end: match.index + value.length });
    }
    return ranges;
  }

  // ../web/src/engine/language.ts
  var languages = ["en", "zh", "ja", "es", "fr", "de"];
  var languageOptions = ["auto", ...languages];
  var stopwords = {
    en: "the and is are of to in it for with this that from have you we they will was were should can would but not on at our their an by",
    es: "el los las un una unos unas de del en es que se por para con como pero más también este esta estos estas hay son sus al hemos entre sobre hasta desde aquí hoy resumen",
    fr: "le la les un une des du de en et est sont pour avec que qui dans sur par pas ne nous vous ce ces cette aux au il elle on mais aussi plus notre leur comme puis chez dont",
    de: "der die das den dem des ein eine einer einem und ist sind mit für von zu auf im aus auch aber dass sich wir ihr sie ich nicht nur bei zum zur über durch nach als noch kann"
  };
  var dictionaries = Object.fromEntries(Object.entries(stopwords).map(([language, words]) => [language, new Set(words.split(" "))]));
  var distinctive = {
    en: /^(?:the|and|with|their|would|should|have|from|was|were|are|this)$/u,
    es: /^(?:también|más|pero|nuestro|nuestra|aunque|hoy|cada|porque|hemos|del|los|las|una|sino|cabe|destacar|día|conclusión|resumen|actual)$/u,
    fr: /^(?:les|une|nous|vous|chez|dont|sont|cette|dans|aussi|mais|avec|essentiel|évolution|résumé|joue|rôle)$/u,
    de: /^(?:der|die|das|und|für|nicht|sich|auch|darüber|hinaus|zweifellos|heutigen|wichtig|eine|beachten|zusammenfassend|lässt)$/u
  };
  function detectLanguage(text) {
    const prose = text.replace(/```[^]*?```|~~~[^]*?~~~|`[^`\r\n]*`|(?:https?:\/\/|www\.)[^\s<>`。！？；，]+/gu, " ").normalize("NFC");
    const kana = prose.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0;
    const han3 = prose.match(new RegExp("\\p{Script=Han}", "gu"))?.length ?? 0;
    const latin = prose.match(new RegExp("\\p{Script=Latin}", "gu"))?.length ?? 0;
    if (kana && (kana + han3) * 2 >= latin && (kana >= 2 || kana + han3 >= 2 || !latin)) return "ja";
    if (han3 && han3 * 2 >= latin) return "zh";
    const scores = { en: 0, es: /[¿¡]/u.test(prose) ? 3 : 0, fr: 0, de: 0 };
    for (const word of new Set(prose.toLowerCase().match(new RegExp("\\p{Script=Latin}+", "gu")))) {
      for (const language of ["en", "es", "fr", "de"]) {
        if (dictionaries[language].has(word)) scores[language]++;
        if (distinctive[language].test(word)) scores[language] += 2;
      }
      if (/[ñ]/u.test(word)) scores.es += 3;
      else if (/[áíóú]/u.test(word)) scores.es++;
      if (/[àâêèëîïôùûÿœç]/u.test(word)) scores.fr += 2;
      if (/[äöüß]/u.test(word)) scores.de += 2;
    }
    return ["es", "fr", "de"].reduce((best, language) => scores[language] >= 3 && scores[language] > scores[best] ? language : best, "en");
  }

  // ../web/src/engine/segments.ts
  function legacyLanguage(text) {
    const chinese2 = text.match(/[\u3400-\u9fff]/g)?.length || 0;
    const latin = text.match(new RegExp("\\p{Script=Latin}", "gu"))?.length || 0;
    return chinese2 > latin ? "zh" : "en";
  }
  function segment(text) {
    const parts = [];
    const linkAt = /* @__PURE__ */ new Map();
    for (const link of markdownLinks(text)) if (!linkAt.has(link.start)) linkAt.set(link.start, link);
    const opening = /^ {0,3}(?:`{3,}|~{3,})[^\n]*$|^ {0,3}>[^\n]*$|`+|\[/gm;
    let at = 0, match;
    const push = (start, end, excluded = false, kind, codeStyle) => {
      if (end > start) {
        const value = text.slice(start, end);
        parts.push({ start, end, text: value, language: legacyLanguage(value), excluded, kind, codeStyle });
      }
    };
    while (match = opening.exec(text)) {
      const start = match.index;
      let end = opening.lastIndex, kind, codeStyle;
      const fence = /^ {0,3}(`{3,}|~{3,})/.exec(match[0]);
      if (fence) {
        const closing2 = new RegExp(`^ {0,3}${fence[1][0]}{${fence[1].length},}[ \\t]*\\r?$`, "gm");
        closing2.lastIndex = end;
        const close = closing2.exec(text);
        end = close ? close.index + close[0].length : text.length;
        kind = "code";
        codeStyle = "fenced";
      } else if (/^ {0,3}>/.test(match[0])) {
        kind = "quote";
      } else if (match[0][0] === "`") {
        const closing2 = /`+/g;
        closing2.lastIndex = end;
        let close;
        while ((close = closing2.exec(text)) && close[0].length !== match[0].length) {
        }
        if (!close || text.slice(end, close.index).includes("\n")) continue;
        end = close.index + close[0].length;
        kind = "code";
        codeStyle = "inline";
      } else {
        const link = linkAt.get(start);
        if (!link) continue;
        end = link.end;
        kind = "link";
      }
      push(at, start);
      push(start, end, true, kind, codeStyle);
      at = end;
      opening.lastIndex = end;
    }
    push(at, text.length);
    return parts;
  }
  function sentences(text, offset) {
    const result2 = [];
    const urls = bareUrlRanges(text);
    let start = 0, next = 0;
    const push = (end) => {
      const value = text.slice(start, end);
      if (value.trim()) result2.push({ text: value, start: offset + start, language: legacyLanguage(value) });
      start = end;
    };
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (char === "\n") {
        push(i + 1);
        continue;
      }
      if (!/[.!?。！？]/.test(char)) continue;
      if (char === "." && /\d/.test(text[i - 1] || "") && /\d/.test(text[i + 1] || "")) continue;
      while (next < urls.length && urls[next].end <= i) next++;
      if (next < urls.length && i >= urls[next].start) continue;
      while (/["'”’」』）)]/.test(text[i + 1] || "\0")) i++;
      push(i + 1);
    }
    push(text.length);
    return result2;
  }

  // ../web/src/engine/characters.ts
  var microsoftMark = "​͏⁠​";
  var literal = (char) => "\\u" + char.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0");
  var invisible = new RegExp([...microsoftMark].map(literal).join("") + "|[\\u200B\\u2060\\u00AD\\uFEFF\\u200E\\u200F\\u202A-\\u202E\\u2066-\\u2069\\u200C\\u200D\\u00A0\\u202F\\u2000-\\u200A\\u3000]", "g");
  var spaceLike = /^[\u00A0\u202F\u2000-\u200A\u3000]$/;
  var pointBefore = (text, end) => {
    if (end <= 0) return "";
    const last = text.charCodeAt(end - 1), lead = end > 1 ? text.charCodeAt(end - 2) : 0;
    return last >= 56320 && last <= 57343 && lead >= 55296 && lead <= 56319 ? text.slice(end - 2, end) : text.slice(end - 1, end);
  };
  var pointAfter = (text, start) => start < text.length ? String.fromCodePoint(text.codePointAt(start)) : "";
  function meaningfulJoiner(text, index) {
    const modifier = /[\p{M}\p{Emoji_Modifier}]/u;
    const neighbor = /[\p{L}\p{Extended_Pictographic}\p{S}]/u;
    let before = index, left = pointBefore(text, before);
    while (left && modifier.test(left)) left = pointBefore(text, before -= left.length);
    let after = index + 1, right = pointAfter(text, after);
    while (right && modifier.test(right)) right = pointAfter(text, after += right.length);
    return neighbor.test(left) && neighbor.test(right);
  }
  function emojiSafeInvisible(text) {
    return text.replace(invisible, (char, index) => {
      if ((char === "‌" || char === "‍") && meaningfulJoiner(text, index)) return char;
      return spaceLike.test(char) ? " " : "";
    });
  }
  var codePoint = (char) => "U+" + (char.codePointAt(0) || 0).toString(16).toUpperCase().padStart(4, "0");
  var catalogue = {
    160: ["NBSP", "No-break space"],
    173: ["SHY", "Soft hyphen"],
    8192: ["EN QUAD", "En quad"],
    8193: ["EM QUAD", "Em quad"],
    8194: ["EN SP", "En space"],
    8195: ["EM SP", "Em space"],
    8196: ["3/M SP", "Three-per-em space"],
    8197: ["4/M SP", "Four-per-em space"],
    8198: ["6/M SP", "Six-per-em space"],
    8199: ["FIG SP", "Figure space"],
    8200: ["PUNCT SP", "Punctuation space"],
    8201: ["THIN SP", "Thin space"],
    8202: ["HAIR SP", "Hair space"],
    8203: ["ZWSP", "Zero width space"],
    8204: ["ZWNJ", "Zero width non-joiner"],
    8205: ["ZWJ", "Zero width joiner"],
    8206: ["LRM", "Left-to-right mark"],
    8207: ["RLM", "Right-to-left mark"],
    8234: ["LRE", "Left-to-right embedding"],
    8235: ["RLE", "Right-to-left embedding"],
    8236: ["PDF", "Pop directional formatting"],
    8237: ["LRO", "Left-to-right override"],
    8238: ["RLO", "Right-to-left override"],
    8239: ["NNBSP", "Narrow no-break space"],
    8288: ["WJ", "Word joiner"],
    8294: ["LRI", "Left-to-right isolate"],
    8295: ["RLI", "Right-to-left isolate"],
    8296: ["FSI", "First strong isolate"],
    8297: ["PDI", "Pop directional isolate"],
    12288: ["IDEO SP", "Ideographic space"],
    65279: ["BOM", "Byte order mark"]
  };
  function describeInvisible(text) {
    if (text === microsoftMark) return { label: "MSWM", name: "Microsoft watermark sequence", group: "watermark", codePoints: [...microsoftMark].map(codePoint) };
    const entry = catalogue[text.codePointAt(0)];
    return {
      label: entry?.[0] ?? codePoint(text),
      name: entry?.[1] ?? "Invisible or special character",
      group: spaceLike.test(text) ? "space" : "invisible",
      codePoints: [...text].map(codePoint)
    };
  }
  function mixedWord(word) {
    return [new RegExp("\\p{Script=Latin}", "u"), new RegExp("\\p{Script=Cyrillic}", "u"), new RegExp("\\p{Script=Greek}", "u")].filter((script) => script.test(word)).length > 1;
  }
  var homoglyphs = {
    А: "A",
    В: "B",
    Е: "E",
    І: "I",
    К: "K",
    М: "M",
    Н: "H",
    О: "O",
    Р: "P",
    С: "C",
    Т: "T",
    Х: "X",
    а: "a",
    Ь: "b",
    с: "c",
    һ: "h",
    е: "e",
    і: "i",
    ј: "j",
    о: "o",
    р: "p",
    ѕ: "s",
    х: "x",
    у: "y"
  };
  function normaliseHomoglyph(word) {
    return mixedWord(word) ? [...word].map((char) => homoglyphs[char] || char).join("") : word;
  }
  var normalizePunctuation = (text) => text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/…/g, "...").replace(/[—–]/g, "-");
  var mathematical = (text) => !new RegExp("\\p{L}", "u").test(text) && /[\p{N}\p{Sm}]/u.test(text);

  // ../web/src/engine/frames.ts
  var ZH07_MIN_ADJACENT = 3;
  var ZH07_FRAME = /(?:首先需要|其次需要|再次需要|最后需要|首先要|其次要|再次要|最后要)/;
  var TUTORIAL_CUE = /(?:打开|点击|双击|长按|滑动|拖动|勾选|输入|粘贴|下载|上传|安装|卸载|登录|登出|重启|刷新|保存|填写|弹窗|按钮|菜单|页面|输入框|快捷键|网址)/;
  var STEP_CUE = /第[一二三四五六七八九十\d]+步|步骤[一二三四五六七八九十\d]/;
  function repeatedOpeningHits(body, original2) {
    const out = [];
    let run = [];
    const flush = () => {
      const stepWise = run.some((p) => STEP_CUE.test(p.paragraph));
      const tutorial = run.every((p) => TUTORIAL_CUE.test(p.firstSentence));
      if (run.length >= ZH07_MIN_ADJACENT && !stepWise && !tutorial) out.push(...run.map(({ start, end }) => ({ start, end, label: "重复段首模板" })));
      run = [];
    };
    for (const match of body.matchAll(/[^\n]+(?:\n(?![ \t]*\n)[^\n]+)*/g)) {
      const para = match[0];
      const lead = /^[ \t]*/.exec(para)[0].length;
      const frame = ZH07_FRAME.exec(para.slice(lead));
      if (!frame) {
        flush();
        continue;
      }
      const start = match.index + lead + frame.index;
      const lineStart = original2.lastIndexOf("\n", start - 1) + 1;
      if (!/^[ \t]*$/.test(original2.slice(lineStart, start))) {
        flush();
        continue;
      }
      run.push({ start, end: start + frame[0].length, firstSentence: para.slice(lead).split(/[。！？\n]/)[0], paragraph: para });
    }
    flush();
    return out;
  }
  var ZH_RANK = /* @__PURE__ */ new Map([["首先", 1], ["其次", 2], ["再次", 3], ["然后", 3]]);
  var ZH_NUMERAL = new Map([...Array.from("一二三四五六七八九十")].map((c, i) => [c, i + 1]));
  var ZH_MARKER = /首先|其次|然后|最后(?![一次天月年日名轮批款项条页个])|(?<![^\n。！？；，、：\s])(?:再次|第[一二三四五六七八九十](?![一次天月年日名轮批款项条页章步]))/g;
  var ZH_ORDINAL = /^第[一二三四五六七八九十]$/;
  var EN_RANK = /* @__PURE__ */ new Map([["first", 1], ["firstly", 1], ["second", 2], ["secondly", 2], ["third", 3], ["thirdly", 3], ["fourth", 4], ["fourthly", 4], ["fifth", 5], ["fifthly", 5], ["finally", 99], ["lastly", 99]]);
  var EN_MARKER = /\b(?:firstly|first|secondly|second|thirdly|third|fourthly|fourth|fifthly|fifth|lastly|finally)\b/gi;
  var EN_ORDINAL = /(?:first|firstly|second|secondly|third|thirdly|fourth|fourthly|fifth|fifthly)/i;
  var TERMINAL_RANK = 99;
  var afterBoundary = (text, end) => {
    let i = end;
    while (i > 0 && /\s/.test(text[i - 1])) i--;
    return i > 0 && /[\n.!?;:]/.test(text[i - 1]);
  };
  var beforeListPunctuation = (text, start) => {
    let i = start;
    while (i < text.length && /\s/.test(text[i])) i++;
    return text[i] === "," || text[i] === ":";
  };
  function scaffoldChainCount(body) {
    const chains = (ranks) => {
      let count = 0, run = 0, last = 0;
      for (const rank of ranks) {
        if (rank > last) {
          run++;
          last = rank;
          if (run === 3) {
            count++;
            run = 0;
            last = 0;
          }
        } else {
          run = 1;
          last = rank;
        }
      }
      return count;
    };
    const zh = [];
    for (const match of body.matchAll(ZH_MARKER)) zh.push(ZH_ORDINAL.test(match[0]) ? ZH_NUMERAL.get(match[0][1]) : ZH_RANK.get(match[0]) ?? TERMINAL_RANK);
    const en = [];
    for (const match of body.matchAll(EN_MARKER)) {
      if (match.index && !afterBoundary(body, match.index)) continue;
      if (EN_ORDINAL.test(match[0]) && !beforeListPunctuation(body, match.index + match[0].length)) continue;
      en.push(EN_RANK.get(match[0].toLowerCase()) ?? TERMINAL_RANK);
    }
    return chains(zh) + chains(en);
  }

  // ../web/src/engine/detect.ts
  var make = (ruleId, category, confidence, start, end, text, label, why, cleanable) => ({
    id: `${ruleId}:${start}:${end}`,
    ruleId,
    category,
    confidence,
    start,
    end,
    text,
    label,
    why,
    cleanable
  });
  function exemptZones(length, excluded) {
    if (!excluded.length) return null;
    const zones = new Uint8Array(length);
    const span = (part) => [Math.max(0, Math.min(length, part.start)), Math.max(0, Math.min(length, part.end))];
    for (const part of excluded) if (part.kind === "link") {
      const [from, to] = span(part);
      zones.fill(2, from, to);
    }
    for (const part of excluded) if (part.kind !== "link") {
      const [from, to] = span(part);
      zones.fill(1, from, to);
    }
    return zones;
  }
  function deterministic(text, excluded) {
    const out = [];
    const zones = exemptZones(text.length, excluded);
    const blocked = (start, end = start + 1, allowLink = false) => {
      if (!zones) return false;
      for (let i = Math.max(0, start), last = Math.min(end, zones.length); i < last; i++) {
        const zone = zones[i];
        if (zone === 1 || zone === 2 && !allowLink) return true;
      }
      return false;
    };
    for (const match of text.matchAll(invisible)) {
      const char = match[0], start = match.index;
      if (blocked(start)) continue;
      if ((char === "‌" || char === "‍") && meaningfulJoiner(text, start)) continue;
      out.push(make("CHAR01", "typography", "high", start, start + char.length, char, "不可见或特殊空白", "不可见字符会干扰复制、搜索或排版；保留字母或图形组合所需连接符。", true));
    }
    const markdown = [
      [/^ {0,3}#{1,6}[ \t]+.+/gm, "Markdown heading"],
      [/\*\*[^*\n]+\*\*/g, "Markdown bold"],
      [/^[ \t]*(?:[-*+][ \t]+|\d+\.[ \t]+)/gm, "Markdown list"]
    ];
    for (const [re, label] of markdown) {
      for (const match of text.matchAll(re)) {
        const start = match.index, end = start + match[0].length;
        if (blocked(start)) continue;
        const lineEnd = text.indexOf("\n", end);
        if (label === "Markdown list" && mathematical(text.slice(end, lineEnd < 0 ? text.length : lineEnd))) continue;
        out.push(make("MD01", "format", "high", start, end, match[0], label, "可见 Markdown 标记可按输出模式清理。", true));
      }
    }
    for (const link of markdownLinks(text)) {
      if (blocked(link.start, link.end, true)) continue;
      const tracked = trackingKeys(link.url);
      if (tracked.length) out.push(make("LINK01", "link", "high", link.start, link.end, text.slice(link.start, link.end), "Tracking parameters", `链接含 ${tracked.join(", ")}；只会移除已知跟踪参数。`, true));
    }
    for (const match of text.matchAll(/\[\d+\]|【†[^】]+】/g)) {
      if (!blocked(match.index)) out.push(make("CITE01", "link", "medium", match.index, match.index + match[0].length, match[0], "Citation marker", "引用标记可能是合法来源，因此只提示、从不自动删除。", false));
    }
    for (const match of text.matchAll(/(?:[ \t]+$|[ \t]{2,}|\t+|\n{3,})/gm)) {
      const start = match.index, end = start + match[0].length;
      if (blocked(start, end)) continue;
      const lineStart = text.lastIndexOf("\n", start - 1) + 1;
      if (!match[0].includes("\n") && /^[ \t]*$/.test(text.slice(lineStart, start)) && end < text.length && text[end] !== "\n") continue;
      out.push(make("WS01", "format", "high", start, end, match[0], "Extra whitespace", "多余空白可安全合并，保留行首缩进。", true));
    }
    for (const match of text.matchAll(/[\p{L}\p{M}]{2,}/gu)) {
      const start = match.index, end = start + match[0].length;
      if (!blocked(start, end) && mixedWord(match[0])) out.push(make("CHAR02", "typography", "high", start, end, match[0], "Mixed-script homoglyph", "同一单词混入外观相似的不同文字，可能造成误读或欺骗。", true));
    }
    let body = "", at = 0;
    for (const part of excluded) {
      body += text.slice(at, part.start) + text.slice(part.start, part.end).replace(/[^\n]/g, " ");
      at = part.end;
    }
    body += text.slice(at);
    for (const sentence of sentences(body, 0)) {
      if (sentence.language !== "en") continue;
      for (const match of sentence.text.matchAll(/[—–“”‘’…]/g)) {
        const start = sentence.start + match.index;
        if (!blocked(start)) out.push(make("PUNC01", "typography", "medium", start, start + 1, match[0], "Typography character", "英文发布时可按需统一为直引号、连字符或三个点。", true));
      }
    }
    return out;
  }
  function analyze(text, ignored2 = /* @__PURE__ */ new Set()) {
    const segs = segment(text);
    const excluded = segs.filter((s) => s.excluded);
    const found = deterministic(text, excluded);
    const body = segs.map((s) => s.excluded ? s.text.replace(/[^\n]/g, " ") : s.text).join("");
    let lastParagraph = 0;
    for (const paragraph of body.matchAll(/[^\n]+(?:\n(?![ \t]*\n)[^\n]+)*/g)) {
      if (paragraph[0].trim()) lastParagraph = paragraph.index;
    }
    const zh07 = rules.find((r) => r.id === "ZH07");
    for (const part of segs.filter((s) => !s.excluded)) {
      for (const sentence of sentences(part.text, part.start)) {
        for (const rule2 of rules.filter((r) => r.enabled && r.language === sentence.language && r.id !== "ZH07")) {
          for (const hit of rule2.matcher(sentence.text)) {
            const start = sentence.start + hit.start, end = sentence.start + hit.end;
            if (rule2.id === "ZH06" && start < lastParagraph) continue;
            found.push(make(rule2.id, "pattern", rule2.confidence, start, end, text.slice(start, end), hit.label, `${start + 1} → ${hit.label}：${rule2.description}`, false));
          }
        }
      }
    }
    if (zh07?.enabled) for (const hit of repeatedOpeningHits(body, text)) {
      found.push(make("ZH07", "pattern", zh07.confidence, hit.start, hit.end, text.slice(hit.start, hit.end), hit.label, `${hit.start + 1} → ${hit.label}：${zh07.description}`, false));
    }
    const unique = [...new Map(found.map((f) => [`${f.start}:${f.end}:${f.ruleId}`, f])).values()].map((f) => ({ ...f, ignored: ignored2.has(f.id) }));
    const active = unique.filter((f) => !f.ignored);
    const visible = segs.reduce((count, s) => {
      const value = s.kind === "link" ? markdownLinks(s.text)[0].label : s.excluded ? "" : s.text;
      return count + [...value.replace(invisible, "").replace(/\s/g, "")].length;
    }, 0);
    const patternHits = active.filter((f) => f.category === "pattern").length;
    const formatHits = active.filter((f) => f.category === "format").length;
    const reviewCount = active.filter((f) => !f.cleanable).length;
    const invisibleCount = active.filter((f) => f.ruleId === "CHAR01").length;
    return { findings: unique, visibleChars: visible, patternHits, formatHits, reviewCount, invisibleCount, scaffoldChains: scaffoldChainCount(body), density: visible >= 150 ? Math.round(patternHits / visible * 1e3 * 10) / 10 : null };
  }

  // ../web/src/engine/clean.ts
  var defaultOptions = { invisible: true, markdown: true, typography: false, tracking: true, whitespace: true, homoglyph: false, plainText: true };
  function cleanDetailed(original2, options, ignoredIds) {
    const edits = [];
    const findings = analyze(original2).findings;
    const parts = segment(original2);
    const plain = options.markdown && options.plainText;
    const add = (start, end, after, ruleIds) => {
      const before = original2.slice(start, end);
      if (before !== after) edits.push({ start, end, before, after, ruleIds });
    };
    const wordChar = (char) => /[\p{L}\p{N}\p{M}_]/u.test(char);
    const removeDelimiter = (start, end) => {
      const before = [...original2.slice(0, start)].at(-1) || "";
      const after = [...original2.slice(end)][0] || "";
      add(start, end, wordChar(before) && wordChar(after) ? " " : "", ["MD01"]);
    };
    for (const finding of findings) {
      const { ruleId, start, end, text: text2 } = finding;
      if (ruleId === "CHAR01" && options.invisible) add(start, end, emojiSafeInvisible(text2), [ruleId]);
      if (ruleId === "PUNC01" && options.typography) add(start, end, normalizePunctuation(text2), [ruleId]);
      if (ruleId === "CHAR02" && options.homoglyph) add(start, end, normaliseHomoglyph(text2), [ruleId]);
      if (ruleId === "WS01" && options.whitespace) {
        const after = text2.includes("\n") ? "\n\n" : end === original2.length || original2[end] === "\n" || original2[end] === "\r" ? "" : " ";
        add(start, end, after, [ruleId]);
      }
    }
    for (const part of parts) {
      if (part.kind === "link") {
        const link = markdownLinks(part.text)[0];
        if (plain) {
          const before = [...original2.slice(0, part.start)].at(-1) || "";
          const after = [...original2.slice(part.end)][0] || "";
          const label = (wordChar(before) && wordChar(link.label[0] || "") ? " " : "") + link.label + (wordChar(link.label.at(-1) || "") && wordChar(after) ? " " : "");
          add(part.start, part.end, label, ["MD01", "LINK01"]);
        } else if (options.tracking) {
          add(part.start + link.urlStart, part.start + link.urlEnd, stripTracking(link.url), ["LINK01"]);
        }
        continue;
      }
      if (!plain) continue;
      if (part.excluded) {
        if (part.kind === "quote") {
          const marker = /^( {0,3})>[ \t]?/.exec(part.text);
          if (!mathematical(part.text.slice(marker[0].length))) add(part.start + marker[1].length, part.start + marker[0].length, "", ["MD01"]);
        } else if (part.codeStyle === "inline") {
          const delimiter = /^`+/.exec(part.text);
          if (delimiter) {
            removeDelimiter(part.start, part.start + delimiter[0].length);
            removeDelimiter(part.end - delimiter[0].length, part.end);
          }
        }
        continue;
      }
      for (const match of part.text.matchAll(/^( {0,3})#{1,6}[ \t]+|^([ \t]*)(?:[-*+][ \t]+|\d+\.[ \t]+)/gm)) {
        const start = part.start + match.index;
        if (start > 0 && original2[start - 1] !== "\n") continue;
        const end = start + match[0].length;
        const lineEnd = original2.indexOf("\n", end);
        if (match[2] !== void 0 && mathematical(original2.slice(end, lineEnd < 0 ? original2.length : lineEnd))) continue;
        add(start + (match[1] ?? match[2]).length, end, "", ["MD01"]);
      }
      for (const match of part.text.matchAll(/\*\*([^*\n]+)\*\*/g)) {
        const start = part.start + match.index, end = start + match[0].length;
        removeDelimiter(start, start + 2);
        removeDelimiter(end - 2, end);
      }
    }
    const ignored2 = [...ignoredIds ?? []].map((id) => {
      const [ruleId, start, end] = id.split(":");
      return { ruleId, start: +start, end: +end };
    });
    const ordered = edits.filter((edit) => !ignored2.some(
      (f) => edit.ruleIds.includes(f.ruleId) && edit.start < f.end && edit.end > f.start
    )).sort((a, b) => a.start - b.start || a.end - b.end);
    let text = "", at = 0;
    const applied = [];
    for (const edit of ordered) {
      if (edit.start < at) continue;
      text += original2.slice(at, edit.start) + edit.after;
      at = edit.end;
      applied.push(edit);
    }
    text += original2.slice(at);
    const processed = findings.filter((f) => f.cleanable && applied.some(
      (edit) => edit.ruleIds.includes(f.ruleId) && edit.start < f.end && edit.end > f.start || // A removed marker can also contain an entire whitespace finding.
      edit.after === "" && edit.start <= f.start && edit.end >= f.end
    ));
    const remaining = analyze(text).findings.length;
    return { text, processed: processed.length, remaining, changes: applied.map(({ ruleIds: _ruleIds, ...edit }) => edit), processedFindings: processed };
  }
  function clean(original2, options, ignoredIds) {
    const { processedFindings: _processedFindings, ...result2 } = cleanDetailed(original2, options, ignoredIds);
    return result2;
  }

  // ../web/src/lib/editorial-sentences.ts
  function editorialSentences(text, offset = 0) {
    const prose = text.replace(
      /^[ \t]*\d{1,9}[.)][ \t]+|^[ \t]*\|?[ \t]*:?-+:?(?:[ \t]*\|[ \t]*:?-+:?)+[ \t]*\|?[ \t]*(?=\r?$)/gm,
      (match) => " ".repeat(match.length)
    );
    return sentences(prose, offset);
  }

  // ../web/src/lib/density.ts
  var densityRules = [
    {
      id: "evidence-desert",
      weight: "structure",
      label: "Long passage without specifics",
      reason: "This stretch offers few concrete points of reference.",
      suggestion: "Add a real example, measurement or your own judgment.",
      guidanceZh: "补一个真实场景、实测数字或你自己的判断。"
    },
    {
      id: "circular-restatement",
      weight: "structure",
      label: "Repeated point",
      reason: "Several sentences repeat the same framing with little new detail.",
      suggestion: "Keep the clearest sentence. Replace repetition with a new fact or consequence.",
      guidanceZh: "保留最清楚的一句，删去重复铺陈，或补充新的事实和影响。"
    }
  ];
  var excerpt = (value) => value.slice(0, 120).replace(/[\uD800-\uDBFF]$/, "");
  var concrete = /\d|《|「|『|“|”|"|[一二三四五六七八九十百千两]+(?:分钟|小时|个月|公里|毫秒|元钱)|例如|比如|举个例子|实测|亲历|我(?:曾|用|把|在|发现|遇到|看到|建议|不赞成)|(?:张|李|王|刘|陈|赵|林|吴|周|杨)[\p{Script=Han}]{1,2}(?:说|写道|发现|提出)|张三|李四|小王|小李|微信|飞书|钉钉|知乎|小米|华为|腾讯|阿里巴巴|\b(?:for example|for instance|my experience|I (?:used|noticed|watched|remember|believe|would)|we (?:used|observed|noticed))\b|\b[\w.-]+\/[\w.-]+/iu;
  var named = /\b(?:[A-Z]{2,}|[A-Z][a-z]+[A-Z]\w*|[A-Z][a-z]+ [A-Z][a-z]+|Cloudflare|Waffo|Notion|Slack|Linear|Python|React|Apple|Google|Microsoft|Windows|Excel|Cursor)\b/;
  var abstract = /效率提升|提升效率|提高效率|优化流程|流程优化|非常重要|至关重要|关键在于|核心在于|持续改进|更好地|有效提升|\b(?:improv(?:e|ing) efficiency|optimi[sz](?:e|ing) (?:the )?(?:process|workflow)|very important|the key is|it is (?:important|essential|critical)|plays? a (?:key|vital) role)\b/gi;
  function circular(value, offset, zh, size) {
    const seen = /* @__PURE__ */ new Map();
    const sentences2 = editorialSentences(value, offset);
    for (const sentence of sentences2) {
      const phrases = new Set(Array.from(sentence.text.matchAll(abstract), (m) => m[0].toLowerCase()));
      for (const phrase of phrases) {
        const entry = seen.get(phrase) ?? { start: sentence.start + sentence.text.toLowerCase().indexOf(phrase), count: 0 };
        seen.set(phrase, entry);
        if (++entry.count === 3) return { start: entry.start, end: sentence.start + sentence.text.trimEnd().length };
      }
    }
    if (size < (zh ? 300 : 180)) return;
    const leads = /* @__PURE__ */ new Map();
    if (!zh && !seen.size) {
      for (const sentence of sentences2) {
        const lead = sentence.text.trimStart().toLowerCase().match(/^[a-z]+ [a-z]+ [a-z]+\b/)?.[0];
        if (lead) leads.set(lead, (leads.get(lead) ?? 0) + 1);
      }
      if (![...leads.values()].some((count) => count >= 3)) return;
    }
    const tokens = zh ? value.match(new RegExp("\\p{Script=Han}", "gu")) ?? [] : value.toLowerCase().match(/[a-z]{3,}/g)?.filter((word) => !/^(the|and|for|that|with|this|are|from|can)$/.test(word)) ?? [];
    const pairs = tokens.slice(1).map((token, i) => tokens[i] + " " + token);
    if (pairs.length >= 60 && new Set(pairs).size / pairs.length < 0.32)
      return { start: offset, end: offset + value.length };
  }
  function densityCues(text, prose, anchors, zh) {
    const findings = [];
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const size = run.reduce((sum, p) => sum + p.size, 0);
      const long = run.filter((p) => p.size >= (zh ? 150 : 120));
      const ranges = long.length ? long : size >= (zh ? 220 : 180) ? [{ start: run[0].start, end: run[run.length - 1].end, size }] : [];
      for (const p of ranges) findings.push({ ...p, ruleId: "evidence-desert" });
      const start = run[0].start;
      const repeat = size >= (zh ? 150 : 120) && circular(text.slice(start, run[run.length - 1].end), start, zh, size);
      if (repeat) findings.push({ ...repeat, ruleId: "circular-restatement", size });
      run = [];
    };
    let part = 0, anchor = 0;
    for (const line of text.matchAll(/[^\r\n\u2028\u2029]+/g)) {
      const value = line[0].trim();
      if (!value) continue;
      const start = line.index + line[0].length - line[0].trimStart().length;
      const end = start + value.length;
      while (part < prose.length && prose[part].start + prose[part].text.length <= start) part++;
      while (anchor < anchors.length && anchors[anchor].end <= start) anchor++;
      const segment2 = prose[part];
      if (!segment2 || segment2.start > start || segment2.start + segment2.text.length < end || anchors[anchor]?.start < end || /^[>#|*+-]/.test(value) || concrete.test(value) || named.test(value) || (zh ? /[A-Za-z]{2,}/ : /[a-z] [A-Z][a-z]+\b/).test(value)) {
        flush();
        continue;
      }
      const size = value.match(zh ? new RegExp("\\p{Script=Han}", "gu") : /[a-z]+(?:['’-][a-z]+)*/gi)?.length ?? 0;
      if (size) run.push({ start, end, size });
    }
    flush();
    return findings;
  }

  // ../web/src/lib/tell-lexicon.ts
  var vocabulary = [
    "delve",
    "tapestry",
    "pivotal",
    "testament",
    "realm",
    "landscape",
    "underscore",
    "foster",
    "navigate the complexities",
    "game-changer",
    "seamless",
    "leverage",
    "robust",
    "holistic",
    "synergy",
    "paradigm shift",
    "unprecedented",
    "cutting-edge",
    "groundbreaking",
    "revolutionary",
    "transformative",
    "trailblazing",
    "innovative solutions",
    "unlock the potential",
    "unlock new possibilities",
    "harness the power",
    "a wealth of",
    "a myriad of",
    "plethora",
    "multifaceted",
    "nuanced understanding",
    "meticulously",
    "unwavering commitment",
    "profound impact",
    "lasting impact",
    "far-reaching implications",
    "driving force",
    "dynamic interplay",
    "rich tapestry",
    "ever-evolving",
    "rapidly evolving",
    "intricate web",
    "bridge the gap",
    "break down silos",
    "move the needle",
    "shift the needle",
    "raise the bar",
    "set the stage",
    "drive meaningful change",
    "across the board",
    "future-proof",
    "laser-focused",
    "results-driven",
    "scalable solutions",
    "tailored solutions",
    "actionable insights",
    "strategic imperative",
    "key enabler",
    "critical juncture",
    "cornerstone",
    "beacon",
    "crucible",
    "usher in",
    "elevate your",
    "empower individuals",
    "maximize impact",
    "enhance efficiency",
    "streamline workflows",
    "optimize outcomes",
    "seamlessly integrate",
    "reimagine the future",
    "unleash creativity",
    "fuel growth",
    "full potential",
    "vital role",
    "unique blend"
  ];
  var transitions = [
    "it's worth noting that",
    "it's worth noting",
    "it is worth noting that",
    "it is important to note that",
    "it is important to note",
    "in today's fast-paced world",
    "in today's digital age",
    "let's dive in",
    "let's dive into",
    "let's unpack",
    "here's the catch",
    "here's the thing",
    "at the end of the day",
    "in conclusion",
    "furthermore",
    "moreover",
    "additionally",
    "in summary",
    "to sum up",
    "all things considered",
    "as we have seen",
    "as we move forward",
    "with that in mind",
    "having said that",
    "that being said",
    "with this in mind",
    "looking ahead",
    "needless to say",
    "it goes without saying",
    "as a matter of fact",
    "from a broader perspective",
    "in the grand scheme of things",
    "in this day and age",
    "in an era where",
    "fast forward to today",
    "the bottom line is",
    "the reality is",
    "the question is",
    "the key takeaway is",
    "one thing is clear",
    "the fact of the matter is",
    "on a deeper level",
    "at its core",
    "in essence",
    "across a range of",
    "by the same token",
    "in light of this",
    "it bears repeating",
    "to put it simply"
  ];
  var chinese = [
    "赋能",
    "抓手",
    "破局",
    "深度剖析",
    "全方位",
    "值得注意的是",
    "总而言之",
    "不可否认的是",
    "毫无疑问",
    "持续发力",
    "提质增效",
    "行稳致远",
    "协同推进",
    "精准施策",
    "统筹兼顾",
    "多维度",
    "多层次",
    "全面提升",
    "深度融合",
    "创新驱动",
    "生态闭环",
    "降本增效",
    "底层逻辑",
    "顶层设计",
    "核心引擎",
    "重塑格局",
    "数字化转型",
    "高质量发展",
    "守正创新",
    "双向奔赴",
    "聚势而为",
    "锚定目标",
    "同频共振",
    "从某种意义上来说",
    "毋庸置疑",
    "显而易见",
    "综上所述",
    "由此可见",
    "不难发现",
    "随着时代的发展",
    "在当今时代",
    "立足当下",
    "展望未来",
    "注入新动能",
    "迎来新机遇",
    "开启新篇章",
    "迈上新台阶",
    "打造新标杆",
    "焕发新活力",
    "构建新生态",
    "释放潜能",
    "推动落地",
    "形成合力",
    "夯实基础"
  ];
  var chineseReviewPhrases = [
    "说实话",
    "先把结论放最前面",
    "换句话说",
    "值得关注的是",
    "范式转移",
    "护城河",
    "打破壁垒",
    "重塑生态"
  ];
  var simpleReplacements = /* @__PURE__ */ new Map([
    ["leverage", "use"],
    ["furthermore", "also"],
    ["moreover", "also"],
    ["additionally", "also"],
    ["全方位", "全面"],
    ["深度剖析", "分析"]
  ]);
  var expandedVocabulary = [...vocabulary, "delve into", "rich tapestry of"];
  var expandedChinese = [...chinese, "具体来说", "在此背景下"];

  // ../web/src/lib/native-rules.ts
  var zhOpenings = [
    ["在这个快速发展的时代", "删掉时代背景，直接写发生了什么。", ""],
    ["在這個快速發展的時代", "刪掉時代背景，直接寫發生了什麼。", ""],
    ["扮演着至关重要的角色", "写清它具体影响了什么。", "很重要"],
    ["扮演著至關重要的角色", "寫清它具體影響了什麼。", "很重要"],
    ["让我们一起深入探讨", "直接提出要讨论的问题。", "我们来看看"],
    ["讓我們一起深入探討", "直接提出要討論的問題。", "我們來看看"],
    ["不容忽视的是", "直接写出需要留意的问题。", ""],
    ["归根结底", "把真正起作用的原因写出来。", ""],
    ["换言之", "两句意思相同就留一句；确需解释时可以说“也就是说”。", "也就是说"],
    ["值得注意的是", "直接告诉读者需要留意什么。", ""],
    ["总而言之", "用一个具体结果收尾，省掉引导语。", ""],
    ["综上所述", "直接交代结论。", ""],
    ["显而易见", "把读者看得见的依据写出来。", ""],
    ["顯而易見", "把讀者看得見的依據寫出來。", ""],
    ["換言之", "兩句意思相同就留一句；確需解釋時可用「也就是說」。", "也就是說"],
    ["不容忽視的是", "直接寫出需要留意的問題。", ""],
    ["歸根結底", "把真正起作用的原因寫出來。", ""],
    ["總而言之", "直接交代具體結果。", ""],
    ["綜上所述", "直接交代結論。", ""]
  ];
  var zhBuzzwords = [
    ["赋能", "写清给谁提供了什么帮助。", "帮助"],
    ["賦能", "寫清給誰提供了什麼幫助。", "幫助"],
    ["抓手", "直接写靠哪项措施推进。"],
    ["闭环", "写出谁负责跟进、以什么作为完成标准。"],
    ["閉環", "寫出誰負責跟進、以什麼作為完成標準。"],
    ["底层逻辑", "直接解释原因或实际运行方式。"],
    ["底層邏輯", "直接解釋原因或實際運作方式。"],
    ["降本增效", "说清是哪项成本降低、哪一步省了时间。"],
    ["全方位", "列出实际覆盖的范围。"],
    ["深度剖析", "用“分析”，再交代分析了什么。", "分析"],
    ["重塑格局", "指出哪一项关系或做法变了。"],
    ["生态体系", "点名参与的人、团队或系统。"],
    ["生態體系", "點名參與的人、團隊或系統。"],
    ["多维度", "直接列出比较的几个方面。"],
    ["多維度", "直接列出比較的幾個面向。"]
  ];
  var exemptTechnicalChinese = /^(?:抓手|闭环|閉環|底层逻辑|底層邏輯|生态体系|生態體系|多维度|多維度)$/u;
  var phrasePacks = {
    ja: [
      ["と言えるでしょう", "根拠を示し、断定できる範囲で言い切りましょう。", "と言えます"],
      ["重要な役割を果たしています", "具体的に何を支えているのかを書きましょう。"],
      ["さらに、", "つながりが明らかなら、接続語を省きましょう。", ""],
      ["一方で、", "何が対照的なのかを示しましょう。", "対して、"],
      ["結論として", "結論から書き始めましょう。", ""],
      ["急速に変化する現代において", "何がどう変わったのか、具体例から始めましょう。", ""],
      ["多角的な視点から", "どの視点で見るのかを具体的に示しましょう。"],
      ["不可欠な存在", "何に欠かせないのかを明記しましょう。"],
      ["まとめると", "読み手に持ち帰ってほしい要点を直接書きましょう。", ""]
    ],
    es: [
      ["en el mundo actual", "Abre con el cambio concreto que afecta al lector.", ""],
      ["cabe destacar", "Expón el hecho y explica por qué importa.", "conviene señalar"],
      ["sin lugar a dudas", "Da la evidencia o ajusta el grado de certeza.", ""],
      ["desempeña un papel crucial", "Di qué función cumple y para quién.", "es importante"],
      ["en resumen", "Da el resultado directamente.", ""],
      ["en conclusión", "Cierra con una consecuencia concreta.", ""],
      ["hoy en día", "Si el momento importa, precisa desde cuándo.", "hoy"],
      ["más allá de", "Aclara qué añade el segundo punto al primero."]
    ],
    fr: [
      ["dans un monde en constante évolution", "Commencez par le changement concret qui concerne le lecteur.", ""],
      ["il est essentiel de noter", "Énoncez le fait et expliquez son importance."],
      ["force est de constater", "Présentez le constat et sa preuve.", "on constate"],
      ["joue un rôle crucial", "Précisez l’action ou l’effet observé.", "compte"],
      ["en conclusion", "Terminez sur une conséquence concrète.", ""],
      ["en résumé", "Formulez directement le résultat.", ""],
      ["véritable levier", "Nommez le moyen employé et son effet."]
    ],
    de: [
      ["in der heutigen schnelllebigen Zeit", "Beginnen Sie mit der konkreten Veränderung.", ""],
      ["darüber hinaus", "Zeigen Sie den Zusammenhang oder beginnen Sie direkt mit dem nächsten Punkt.", "außerdem"],
      ["zusammenfassend lässt sich sagen", "Nennen Sie direkt das Ergebnis.", ""],
      ["eine entscheidende Rolle spielen", "Erklären Sie, was genau davon abhängt.", "wichtig sein"],
      ["es ist wichtig zu beachten", "Nennen Sie den Hinweis und erklären Sie, warum er gilt."],
      ["zweifellos", "Belegen Sie die Aussage oder formulieren Sie vorsichtiger.", ""]
    ]
  };
  var copy = {
    zh: { reason: "这处固定说法可能盖过正文里的具体信息。", rhythm: "句子长短很接近，读起来容易踩在同一个拍子上。", revise: "短句交代结论，下一句再补充原因或细节。" },
    ja: { reason: "定型表現に頼ると、主張や根拠が伝わりにくくなります。", rhythm: "文の長さがそろい、単調に聞こえます。", revise: "結論は短く書き、理由や補足は次の文に分けましょう。" },
    es: { reason: "La fórmula puede restar espacio al dato o al argumento.", rhythm: "Las frases tienen longitudes muy parecidas.", revise: "Pon la idea principal en una frase breve y desarrolla el motivo en la siguiente." },
    fr: { reason: "La formule peut masquer le fait ou l’argument précis.", rhythm: "Les phrases ont des longueurs très proches.", revise: "Placez l’idée principale dans une phrase courte, puis développez-la." },
    de: { reason: "Die Floskel kann vom konkreten Sachverhalt ablenken.", rhythm: "Die Sätze sind fast gleich lang.", revise: "Nennen Sie die Kernaussage kurz und führen Sie die Begründung im nächsten Satz aus." }
  };
  var nativeCopy = copy;
  function makePack(phrases, bounded) {
    const entries = new Map(phrases.map(([source, ...entry]) => [source.toLowerCase(), { suggestion: entry[0], replacement: entry[1] }]));
    const alternatives = [...entries.keys()].sort((a, b) => b.length - a.length).map((source) => source.replaceAll(" ", "[ \\t]+")).join("|");
    const pattern = new RegExp(bounded ? `(?<![\\p{L}\\p{M}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{M}\\p{N}_])` : alternatives, "giu");
    return { entries, pattern };
  }
  var packs = {
    zh: makePack([...zhOpenings, ...zhBuzzwords], false),
    ja: makePack(phrasePacks.ja, false),
    es: makePack(phrasePacks.es, true),
    fr: makePack(phrasePacks.fr, true),
    de: makePack(phrasePacks.de, true)
  };
  var zhTerms = new Set(zhBuzzwords.map(([source]) => source));
  function nativeLexical(text, offset, language, technical) {
    const { entries, pattern } = packs[language];
    return [...text.matchAll(pattern)].flatMap((hit) => {
      const key = hit[0].toLowerCase().replace(/[ \t]+/g, " ");
      if (language === "zh" && technical && exemptTechnicalChinese.test(key)) return [];
      const category = language === "zh" ? "chinese" : "vocabulary";
      const ruleId = language === "zh" ? zhTerms.has(key) ? "native-zh-buzzword" : "native-zh-translationese" : `native-${language}-phrase`;
      return [{
        start: offset + hit.index,
        end: offset + hit.index + hit[0].length,
        category,
        ruleId,
        label: hit[0],
        reason: copy[language].reason,
        ...entries.get(key)
      }];
    });
  }
  var nativeStructures = [
    {
      id: "native-zh-paired",
      weight: "structure",
      priority: -1,
      label: "重复递进句式",
      reason: "相邻句子都用“不仅……而且……”来推同一层意思。",
      suggestion: "把两件事分别写清楚，有因果关系就直接交代。"
    },
    {
      id: "native-zh-ordered",
      weight: "steps",
      priority: -1,
      label: "固定三段顺序",
      reason: "“首先、其次、最后”让相邻的观点看起来像流程。",
      suggestion: "操作确有顺序时保留；列观点时从每段的主张开始。"
    },
    {
      id: "native-zh-bold",
      weight: "cadence",
      priority: -1,
      label: "连续加粗的列表标签",
      reason: "连续列表使用相同的加粗标签。",
      suggestion: "从每项的实际行动写起，保留能帮读者定位的加粗。"
    },
    {
      id: "native-zh-ngram",
      weight: "cadence",
      label: "短词组反复出现",
      reason: "许多相同的两字或三字组合在正文里反复出现。",
      suggestion: "核对是否在反复陈述同一观点；专有名词应保留。"
    },
    {
      id: "native-ja-register",
      weight: "structure",
      label: "文体の混在",
      reason: "同じ段落で敬体と常体の文末が混在しています。",
      suggestion: "読み手に合わせて、この段落の文末を「です・ます」か「だ・である」にそろえましょう。"
    },
    {
      id: "native-es-paired",
      weight: "structure",
      label: "Contraste prefabricado",
      reason: "La fórmula «no solo…, sino también…» puede ocultar la relación entre las ideas.",
      suggestion: "Expresa cada idea directamente o explica qué añade la segunda."
    },
    {
      id: "native-fr-paired",
      weight: "structure",
      label: "Opposition toute faite",
      reason: "La structure « non seulement…, mais aussi… » alourdit parfois le lien entre les idées.",
      suggestion: "Énoncez les deux faits ou expliquez leur lien."
    },
    {
      id: "native-de-paired",
      weight: "structure",
      label: "Formelhafte Gegenüberstellung",
      reason: "„Nicht nur …, sondern auch …“ kann einen einfachen Zusammenhang unnötig verlängern.",
      suggestion: "Nennen Sie beide Punkte direkt und erklären Sie bei Bedarf den Zusammenhang."
    }
  ];
  var paired = {
    es: /(?<![\p{L}\p{M}])no solo\b[^.!?;\r\n]{2,100}?\bsino tambi[eé]n\b/giu,
    fr: /(?<![\p{L}\p{M}])non seulement\b[^.!?;\r\n]{2,100}?\bmais aussi\b/giu,
    de: /(?<![\p{L}\p{M}])nicht nur\b[^.!?;\r\n]{2,100}?\bsondern auch\b/giu
  };
  function nativeShape(text, offset, language, technical) {
    const cues = [];
    const add = (ruleId, index, length) => cues.push({ ruleId, start: offset + index, end: offset + index + length });
    if (language === "zh") {
      const pairs = [...text.matchAll(/不[仅僅][^。！？；\r\n]{1,80}?而且[^。！？；\r\n]{1,80}/gu)];
      let previous = -2;
      for (let i = 1; i < pairs.length; i++) {
        const end = pairs[i - 1].index + pairs[i - 1][0].length;
        if (i > previous + 1 && /^[。！？；，、 \t\r\n]{0,4}(?:[\p{Script=Han}]{1,14})?$/u.test(text.slice(end, pairs[i].index))) {
          add("native-zh-paired", pairs[i - 1].index, pairs[i].index + pairs[i][0].length - pairs[i - 1].index);
          previous = i;
        }
      }
      if (!technical) for (const hit of text.matchAll(/首先[，、,:：][^。！？；\r\n]{1,80}[。！？；]\s*其次[，、,:：][^。！？；\r\n]{1,80}[。！？；]\s*(?:最后|最後)[，、,:：][^。！？；\r\n]{1,80}/gu)) {
        add("native-zh-ordered", hit.index, hit[0].length);
      }
      for (const hit of text.matchAll(/^[ \t]*(?:\d+[.)]|[-*+])[ \t]+\*\*[^*\r\n]{1,45}\*\*[：:][^\r\n]*(?:\r?\n[ \t]*(?:\d+[.)]|[-*+])[ \t]+\*\*[^*\r\n]{1,45}\*\*[：:][^\r\n]*){2,}/gmu)) {
        add("native-zh-bold", hit.index, hit[0].length);
      }
    } else if (language === "ja") {
      for (const paragraph of text.matchAll(/[^\r\n]+(?:\r?\n(?![ \t]*\r?\n)[^\r\n]+)*/gu)) {
        const endings = [...paragraph[0].matchAll(/(である|だった|ではない|だ|です|でした|ます|ました|ません)(?=[。！？])/gu)];
        const first = endings[0];
        if (!first) continue;
        const polite = /^(?:で[しす]|ま)/u.test(first[0]);
        const drift = endings.find((hit) => /^(?:で[しす]|ま)/u.test(hit[0]) !== polite);
        if (drift) add("native-ja-register", paragraph.index + drift.index, drift[0].length);
      }
    } else {
      for (const hit of text.matchAll(paired[language])) add(`native-${language}-paired`, hit.index, hit[0].length);
    }
    return cues;
  }

  // ../web/src/lib/editorial-frames.ts
  var frameRules = [
    {
      id: "zh-manual-list",
      weight: "steps",
      priority: -1,
      label: "说明书式机械列举",
      reason: "连续几项用同一个开头，读者看不出主次。",
      suggestion: "先说最重要的一项，补一个实际场景，说明为什么优先处理它。操作有先后顺序时保留步骤。"
    },
    {
      id: "zh-couplet",
      weight: "structure",
      priority: -1,
      label: "工整对偶",
      reason: "对称的句式可能遮住判断的依据。",
      suggestion: "直接写出你的判断，再说清谁会受到什么具体影响。"
    },
    {
      id: "zh-callback",
      weight: "engagement",
      priority: -1,
      label: "首尾呼应式反问",
      reason: "模板式互动可能让读者等不到你的答案。",
      suggestion: "直接亮明你的结论或下一步打算。需要读者反馈时，问一个具体问题。"
    },
    {
      id: "en-stacked-hook",
      weight: "structure",
      label: "Stacked one-line hook",
      reason: "Several short lines build suspense before giving the reader a claim.",
      suggestion: "Lead with the claim and connect it to the example that changed your mind."
    }
  ];
  var ordinal = /^第([一二三四五六七八九十])([种类个点步])(.+)/u;
  var concrete2 = /\d|`|实测|我觉得|命令|运行|执行|输入|安装|\b(?:npm|git|curl|python|docker)\b/i;
  var couplet = /[^，。！？；,\s]{1,16}事小[，,]\s*[^，。！？；,\s]{1,24}事大|表面上.{1,40}?(?:本质上|实际上|实质上).{1,40}|看似.{1,32}?实则.{1,32}|(?:说到底|归根结底)[，,]\s*.{0,32}?从来不是.{1,40}|(?:工具|技术)本身没有对错[，,]\s*关键在于.{1,40}|问题从来不在.{1,40}?而在于.{1,40}/gu;
  var closing = /回到(?:开头|最初|最开始)的问题(?:[：:]\s*)?|(?:换成你|如果是你|换作是你)[，,]\s*(?:你?会)?.{1,48}?吗|不妨问自己一个问题|欢迎在评论区(?:聊聊|留言|分享你的看法)/u;
  function* lists(lines) {
    for (let i = 0; i < lines.length; i++) {
      const first = ordinal.exec(lines[i].text);
      if (!first || first[1] !== "一") continue;
      let n = 1;
      while (i + n < lines.length) {
        const item = ordinal.exec(lines[i + n].text);
        if (!item || item[1] !== "一二三四五六七八九十"[n] || item[2] !== first[2]) break;
        n++;
      }
      if (n < 2) continue;
      const second = lines[i + 1].text.slice(3);
      if (n === 2 && !(first[3].startsWith("是") && second.startsWith("是")) && (first[3].length < 2 || first[3].slice(0, 2) !== second.slice(0, 2))) continue;
      if (lines.slice(i, i + n).some((line) => concrete2.test(line.text))) continue;
      const { start, text } = lines[i];
      yield { ruleId: "zh-manual-list", start, end: start + text.length };
    }
  }
  function* editorialFrames(source, prose, zh, technical) {
    let tail = 0, last = 0;
    if (zh) for (const line of source.matchAll(/^[ \t]*\S/gm)) {
      tail = last;
      last = line.index;
    }
    let callback = false;
    for (const part of prose) {
      if (!zh) {
        for (const hit of part.text.matchAll(/\bit(?:['’]s| is) not about [^.!?\d\r\n]{1,60}\.\s*it(?:['’]s| is) about [^.!?\d\r\n]{1,60}(?=[.!?]|$)/gi)) {
          const start = part.start + hit.index;
          yield { ruleId: "en-about", start, end: start + hit[0].length };
        }
        const hook = /^(?:Read that again|Let that sink in|Here's the truth|The truth\?|The secret\?|Hard truth|Unpopular opinion|Stop scrolling)[.:!?]*[ \t]*\r?\n(?:\s*[A-Za-z’']+(?: +[A-Za-z’']+){0,6}[.!?][ \t]*(?:\r?\n|$)){3,}/im.exec(part.text);
        if (hook) yield { ruleId: "en-stacked-hook", start: part.start + hook.index, end: part.start + hook.index + hook[0].trimEnd().length };
        continue;
      }
      const lines = [...part.text.matchAll(/[^。！？；!?\r\n]+/gu)].filter((hit) => hit[0].trim()).map((hit) => ({
        start: part.start + hit.index + hit[0].length - hit[0].trimStart().length,
        text: hit[0].trim()
      }));
      if (!technical) yield* lists(lines);
      for (const { start, text } of lines) {
        if (!concrete2.test(text)) for (const hit2 of text.matchAll(couplet)) {
          const suggestion = hit2[0].startsWith("看似") ? "指出具体错在哪里，给出读者可以核对的例子。" : hit2[0].startsWith("表面上") ? "说明判断背后的原因，补上从现象到结论的依据。" : void 0;
          yield { ruleId: "zh-couplet", start: start + hit2.index, end: start + hit2.index + hit2[0].length, suggestion };
        }
        if (callback || start < tail) continue;
        const hit = closing.exec(text);
        if (hit) {
          callback = true;
          yield { ruleId: "zh-callback", start: start + hit.index, end: start + text.length };
        }
      }
    }
  }

  // ../web/src/lib/voice-proof.ts
  var voiceGuard = (zh) => zh ? "保留作者的个人立场、诚实的保留意见与具体例子。别把鲜明观点磨成中性的公关套话。" : "Preserve the author's personal stance, honest caveats, and concrete examples. Do not sand down sharp opinions into neutral corporate prose.";
  var voiceRules = [
    ...frameRules,
    ...densityRules,
    {
      id: "unlinked-claims",
      weight: "structure",
      priority: 2,
      label: "Missing link",
      reason: "Two short claims leave the relationship implicit.",
      suggestion: "Explain the mechanism with “because”, “although” or “which means”, or separate unrelated claims.",
      guidanceZh: "用“因为”“虽然”或“也就是说”讲清两句之间的关系。无关的判断请分开写。"
    },
    {
      id: "phantom-authority",
      weight: "structure",
      label: "Unnamed source",
      reason: "The reader cannot identify the source of this claim.",
      suggestion: "Cite the exact study or data. If this is your opinion, own it with “I think”.",
      guidanceZh: "标明具体研究或数据来源。如果是个人判断，直接写“我观察到”。"
    },
    {
      id: "ornate-filler",
      weight: "structure",
      label: "Abstract metaphor",
      reason: "A metaphor may obscure the actual relationship.",
      suggestion: "Name what connects or depends on what. Cite the data or state your own view.",
      guidanceZh: "写清具体联系或依赖，注明数据来源或改为自己的观察。"
    },
    {
      id: "missing-actor",
      weight: "structure",
      label: "Missing actor",
      reason: "The outcome leaves responsibility unclear.",
      suggestion: "Name who decided or acted and what caused the change, if known.",
      guidanceZh: "如果已知，写清谁做了决定或采取了行动，交代实际原因。"
    }
  ];
  var patterns = [
    ["version", /\b(?:v\d+(?:\.\d+)+|(?:node(?:\.js)?|python|chrome|react|ios|android)\s+\d+(?:\.\d+)*|20\d\d-(?:0[1-9]|1[0-2])(?:-\d\d)?|20\d\d年\d{1,2}月)(?!\d)/gi],
    ["measurement", /(?<![\w.])\d+(?:,\d{3})*(?:\.\d+)?[ \t]*(?:[%％元秒次天字行人台]|毫秒|分钟|小[时時]|(?:ms|s|seconds?|minutes?|hours?|days?|words?|requests?|users?|tests?|runs?|mb|gb|kb|fps|px|usd)\b)/gi],
    ["artifact", /\b(?:Lighthouse|WebPageTest|Playwright|GitHub|Chrome DevTools|SQLite|PostgreSQL|Figma|Docker|Geekbench|Speedometer|(?:npm|pnpm|git|curl)\s+[-\w]+|[\w-]+\.(?:json|csv|log|tsx?|py|md))\b/gi],
    ["stance", /\b(?:(?:I|we) (?:tested|measured|tried|ran|saw|observed|found|(?:still )?think|suspect|guess|prefer)|in my experience|the downside we hit|honestly)\b|我(?:们|們)?(?:亲自|親自|个人|個人)?(?:实测|實測|测试|測試|觉得|覺得|观察到|觀察到|猜|认为|認為|试过|試過)|在我看[来來]|踩[过過]的坑|代[价價]是|说实话|說實話/gi]
  ];
  function voiceProof(prose, quotes, artifacts, zh, recurring = false) {
    const anchors = [];
    const counts2 = { measurement: 0, version: 0, artifact: 0, stance: 0 };
    const add = (kind, start, length) => {
      anchors.push({ kind, start, end: start + length });
      counts2[kind]++;
    };
    for (const part of prose) {
      for (const [kind, pattern] of patterns) {
        for (const hit of part.text.matchAll(pattern)) add(kind, part.start + hit.index, hit[0].length);
      }
    }
    for (const quote of quotes) if (quote[0].trim().length >= 4) add("artifact", quote.index, quote[0].length);
    for (const item of artifacts) add("artifact", item.start, item.end - item.start);
    anchors.sort((a, b) => a.start - b.start);
    let end = 0;
    const distinct = anchors.filter((anchor) => {
      if (anchor.start < end) {
        counts2[anchor.kind]--;
        return false;
      }
      end = anchor.end;
      return true;
    });
    const body = prose.map((part) => part.text).join(" ");
    const long = zh ? (body.match(new RegExp("\\p{Script=Han}", "gu"))?.length ?? 0) >= (recurring ? 120 : 250) : (body.match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/gi)?.length ?? 0) >= (recurring ? 100 : 150);
    return {
      anchorCount: distinct.length,
      personalStanceCount: counts2.stance,
      counts: counts2,
      anchors: distinct,
      guard: voiceGuard(zh),
      nudge: !anchors.length && long ? zh ? "暂未检测到一手实测锚点或明确个人观点——比起替换同义词，先补入 1–2 个亲测数据、真实案例或你自己的直接判断更有用。" : "No first-hand anchors or personal stance detected yet — before swapping synonyms, add 1–2 concrete numbers, real examples, or your own direct take." : null
    };
  }
  var authority = /\b(?:studies show|experts agree|research suggests|many believe|it is widely known)\b|据研究表明|业内普遍认为|专家指出|众所周知|大量数据显示/gi;
  var metaphor = /\b(?:connective tissue|load-bearing assumption|tapestry of|delicate dance of)\b|底层逻辑闭环|关键抓手/gi;
  var actor = /\b(?:decisions were made|mistakes were made|the release slipped|the timeline was impacted)\b(?!\s+by\b)|项目出现延期|方案已做调整|决定已经做出/gi;
  var intro = /^(?:[\w-]+(?: [\w-]+){0,4} is an? [^.!?\n]{1,55}? that\b|in today['’]s (?:fast[- ]paced|ever[- ]evolving|rapidly changing)|in this article,? we will explore\b|here(?: is|['’]s) what you need to know:|所谓[^。\n]{1,32}?是指|在当今快速发展的|本文将深入探讨|接下[来來][让讓]我[们們](?:一起)?深入看看)/i;
  var ending = /^(?:[总總]而言之|综上所述|綜上所述|展望未[来來]|未[来來]可期|[让讓]我[们們]拭目以待|ultimately,? the future belongs to\b|in conclusion\b|to sum up\b|looking ahead\b|the future is bright\b)/i;
  var linked = /\b(?:first|second|next|finally|then|because|although|though|since|but|yet|however|therefore|so|thus|which means|as a result|while|instead|despite)\b|因为|虽然|也就是说|因此|所以|但是|然而|尽管|却|于是|导致|由于/i;
  function shortClaim(value, zh) {
    if (/^(?:I |We |我|说实话|在我看来|honestly |probably )/i.test(value)) return false;
    if (!/[.。]$/.test(value) || linked.test(value) || /[,，;；:：\d]|^[-*#>]/.test(value)) return false;
    if (zh && !/了|是|已|仍|照样|依然|失败|翻车|有效|无效|增加|下降|饱和/.test(value)) return false;
    if (!zh && !/\b(?:is|are|was|were|has|have|can|will|still|fails?|works?|[a-z]{3,}ed)\b/i.test(value)) return false;
    return zh ? /^[\p{Script=Han}]{4,14}。$/u.test(value) : /^[A-Z][\w'-]*(?: [\w'-]+){2,6}\.$/.test(value);
  }
  function voiceCues(text, prose, zh) {
    const cues = [];
    const first = text.search(/\S/);
    let last = 0;
    for (const split of text.trimEnd().matchAll(/\r?\n[ \t]*\r?\n/g)) last = split.index + split[0].length;
    for (const part of prose) {
      let previous;
      for (const sentence of editorialSentences(part.text, part.start)) {
        const value = sentence.text.trim();
        const start = sentence.start + sentence.text.length - sentence.text.trimStart().length;
        const mark = (ruleId, hit) => {
          const at = start + hit.index;
          cues.push({ ruleId, start: at, end: at + hit[0].length });
        };
        const open = start === first && intro.exec(value);
        const close = start >= last && ending.exec(value);
        if (open) mark("editorial-opener", open);
        if (close) mark("editorial-ending", close);
        const after = text.slice(start + value.length, start + value.length + 24);
        const cited = /\[\d+\]|https?:|doi:|\b(?:19|20)\d\d\b|et al\.|《|来源|据.{2,16}(大学|研究院)/i.test(value) || /^\s*(?:https?:|\[)/.test(after);
        if (!cited) for (const hit of value.matchAll(authority)) mark("phantom-authority", hit);
        for (const hit of value.matchAll(metaphor)) mark("ornate-filler", hit);
        for (const hit of value.matchAll(actor)) mark("missing-actor", hit);
        if (shortClaim(value, zh)) {
          if (previous && !/\n/.test(text.slice(previous.start + previous.text.length, start))) {
            cues.push({ ruleId: "unlinked-claims", start: previous.start, end: start + value.length });
            previous = void 0;
          } else previous = { text: value, start };
        } else previous = void 0;
      }
    }
    return cues;
  }

  // ../web/src/lib/editorial-audit.ts
  var han = new RegExp("\\p{Script=Han}", "u");
  var hanCount = (text) => text.match(new RegExp("\\p{Script=Han}", "gu"))?.length ?? 0;
  var regionalQuotes = /«[^»\r\n]+»|„[^“\r\n]+“|『[^』\r\n]+』/gu;
  var pairedQuotes = /“[^”\r\n]+”|‘[^’\r\n]+’|「[^」\r\n]+」|『[^』\r\n]+』|"[^"\r\n]+"/gu;
  var layerAQuotes = /“[^”\r\n]+”|‘[^\r\n]+?\u2019(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])'[^\r\n]+?'(?![\p{L}\p{N}])|「[^」\r\n]+」|『[^』\r\n]+』|"[^"\r\n]+"/gu;
  var tableRow = /^[ \t]*\|[^\r\n]*\|[ \t]*$|^[ \t]*[^\r\n|]+\|[^\r\n]*(?=\r?\n[ \t]*:?-{3,}[^\r\n]*\|)/gm;
  var evidence = /\d|\b(?:for example|for instance|measured|benchmark|logs? show)\b|例如|譬如|实测|實測|日志显示|日誌顯示/u;
  var abstractZh = /显著提升|顯著提升|大幅优化|大幅優化|全面改善|有效赋能|有效賦能|持续增强|持續增強/u;
  var abstractEn = /\b(?:(?:significantly|substantially|dramatically) (?:improv(?:e|es|ed|ing)|enhanc(?:e|es|ed|ing)|optimiz(?:e|es|ed|ing))|drive[sn]? meaningful (?:change|growth)|unlock[sn]? new possibilities)\b/i;
  var zhContrast = /(?:不只是[^。！？；!?]{1,60}?更是|不是[^。！？；!?]{1,60}?而是|并非[^。！？；!?]{1,60}?而是|並非[^。！？；!?]{1,60}?而是|不在[于於][^。！？；!?]{1,60}?而在[于於]|表面[^。！？；!?]{1,60}?实则|表面[^。！？；!?]{1,60}?實則|[与與]其[说說][^。！？；!?]{1,60}?不如[说說])[^。！？；!?]{1,45}/gu;
  var enContrast = /\b(?:not(?: just| only)?|isn['’]t just)[^.!?]{1,100}?(?:,\s*but|[—–;]\s*(?:but|it['’]s|it is)|,\s*it['’]s)\b[^.!?]{1,80}/gi;
  var question = /[?？]+$/u;
  var sequence = /\b(?:first|second|finally)\b|首先|其次|先[^。！？\r\n]{1,32}?(?:再|然后|然後)/iu;
  var passive = /\b(?:was|were|been|is|are)\s+\w+(?:ed|en)\b|被[^，。！？\r\n]{2,24}/iu;
  var parallel = new RegExp("\\b[\\w-]+,\\s+[\\w-]+,\\s+(?:and\\s+)?[\\w-]+\\b|\\p{Script=Han}{1,8}、\\p{Script=Han}{1,8}、\\p{Script=Han}{1,8}", "u");
  var ambiguousEditorialDiction = /^(?:tapestry|beacon|crucible|cornerstone|realm|landscape|robust|testament|pivotal|leverage|foster|underscore|holistic|护城河|護城河|说实话|說實話|底层逻辑|底層邏輯)$/iu;
  var contextual = /^(?:值得注意的是|不可否认的是|不可否認的是|需要指出的是|显而易见|顯而易見|换句话说|換句話說|由此可见|由此可見|不难发现|不難發現|综上所述|綜上所述|总而言之|總而言之|随着时代的发展|在当今时代|展望未来|furthermore|moreover|additionally|in summary|to sum up|in conclusion|in today['’]s .+|at its core|in essence|here['’]s the (?:catch|thing)|the question is|with (?:that|this) in mind|having said that|that being said|looking ahead|to put it simply)$/iu;
  var skipEditorialLexical = (phrase) => ambiguousEditorialDiction.test(phrase) || contextual.test(phrase);
  var contextualLegacyRules = /* @__PURE__ */ new Set([
    "en-contrast",
    "en-about",
    "zh-contrast",
    "zh-escalation",
    "en-triad",
    "zh-steps",
    "en-setup",
    "en-uplift",
    "zh-essence",
    "zh-four-character-stack",
    "bold-label",
    "bold-list-density"
  ]);
  var precisionRules = [
    ...voiceRules,
    {
      id: "adjacent-isomorphism",
      weight: "cadence",
      label: "Repeated sentence frame",
      reason: "Adjacent sentences repeat their opening, clause lengths, and overall form.",
      suggestion: "Keep distinct points and vary the repeated frame where it helps the reader.",
      guidanceZh: "保留各句不同的信息，调整重复句式。"
    },
    {
      id: "zh-stacked-modifier",
      weight: "structure",
      label: "定语层层叠加",
      reason: "同一个中心词前积叠了长定语。",
      suggestion: "先交代中心词，分开说明各层限定条件。"
    },
    {
      id: "zh-temporal-shell",
      weight: "structure",
      label: "句首时间叠壳",
      reason: "时间从句和主句表达了同一时点。",
      suggestion: "直接写出触发条件和动作，保留有实际作用的时间关系。"
    },
    {
      id: "zh-topic-shell",
      weight: "structure",
      label: "空泛话题壳",
      reason: "话题壳复述了主句中的主体。",
      suggestion: "让实际主体进入主句，保留有意义的范围限定。"
    },
    {
      id: "zh-meta-opener",
      weight: "setup",
      label: "段首元话语",
      reason: "段首先评价接下来的泛泛陈述。",
      suggestion: "从陈述本身写起，保留真正的例外、证据或承接。"
    },
    {
      id: "zh-redundant-restatement",
      weight: "structure",
      label: "同义重复",
      reason: "后一分句在改述已说过的内容。",
      suggestion: "保留较清楚的表述，合并之前先检查限定条件。"
    },
    {
      id: "editorial-opener",
      priority: -1,
      weight: "setup",
      label: "Stock introduction",
      reason: "The opening announces the discussion before naming its subject.",
      suggestion: "Start with the specific subject, event, or action.",
      guidanceZh: "从具体主题、事件或行动写起。"
    },
    {
      id: "editorial-ending",
      weight: "structure",
      label: "Stock conclusion",
      reason: "A broad closing line takes the place of a specific outcome or implication.",
      suggestion: "End with a supported consequence, next action, or an intentional open question.",
      guidanceZh: "用有依据的结果、下一步或刻意留白收束。"
    },
    {
      id: "abstract-claim-cluster",
      weight: "structure",
      label: "Unsupported claim cluster",
      reason: "Adjacent improvement claims offer no local measurement or example.",
      suggestion: "Ask the author for evidence before making the claims more specific.",
      guidanceZh: "请作者补充依据，再把结论写具体。"
    },
    {
      id: "release-stock-claim",
      weight: "structure",
      label: "Unscoped release claim",
      reason: "The announcement promises quality without stating the user-visible change.",
      suggestion: "State who is affected and what changed, within the known rollout scope.",
      guidanceZh: "交代受影响的用户和实际改动，保留已知发布范围。"
    }
  ];
  var preservation = {
    protected: "Kept code, links, tables and quoted material verbatim.",
    quotes: "Kept regional quotation marks and the quoted text.",
    questions: "Kept questions that can carry the writer’s argument or voice.",
    parallel: "Kept inline lists and parallel phrasing.",
    passive: "Kept passive phrasing where the actor may be unknown or irrelevant.",
    sequence: "Kept words that state a real sequence.",
    contrast: "Kept isolated contrasts that may clarify a distinction.",
    diction: "Kept context-dependent words that may carry literal, technical or figurative meaning."
  };
  var preservationZh = {
    protected: "保留代码、链接、表格和引用内容。",
    quotes: "保留地区引号和引文。",
    questions: "保留表达论点或作者口吻的问句。",
    parallel: "保留句内并列和列举。",
    passive: "保留施事未知或无关时的被动表达。",
    sequence: "保留表达实际次序的词语。",
    contrast: "保留可能用于辨析或纠正事实的单处对比。",
    diction: "保留可能具有字面、技术或比喻含义的词语。"
  };
  function protectedEditorialProse(text, { keepQuoteDelimiters = true, regional = false } = {}) {
    const notes = /* @__PURE__ */ new Set();
    const excluded = segment(text).filter((part) => part.excluded);
    let cursor = 0;
    const quotePattern2 = keepQuoteDelimiters ? pairedQuotes : layerAQuotes;
    const quotes = [...text.matchAll(regional ? new RegExp(`${regionalQuotes.source}|${quotePattern2.source}`, "gu") : quotePattern2)].filter(({ index }) => {
      while (excluded[cursor] && excluded[cursor].end <= index) cursor++;
      return !excluded[cursor] || index < excluded[cursor].start;
    });
    const urls = bareUrlRanges(text);
    const artifacts = [
      ...urls.filter(({ start: start2, end }) => /^[\w.-]+\.(?:json|csv|log|tsx?|py|md)$/i.test(text.slice(start2, end))),
      ...excluded.filter((part) => part.codeStyle === "inline" && /^`(?:npm|pnpm|git|curl) .+`$/.test(part.text))
    ];
    const protectedRanges = [...excluded, ...urls, ...quotes.map((hit) => {
      const trim = !keepQuoteDelimiters && /^[“‘]/u.test(hit[0]) ? 1 : 0;
      return { start: hit.index + trim, end: hit.index + hit[0].length - trim };
    }), ...[...text.matchAll(tableRow)].map((hit) => ({ start: hit.index, end: hit.index + hit[0].length }))].sort((a, b) => a.start - b.start);
    if (quotes.length) notes.add("quotes");
    if (protectedRanges.length) notes.add("protected");
    const prose = [];
    let start = 0;
    for (const range of protectedRanges) {
      if (range.start > start) prose.push({ text: text.slice(start, range.start), start });
      start = Math.max(start, range.end);
    }
    if (start < text.length) prose.push({ text: text.slice(start), start });
    return { prose, notes, quotes, artifacts };
  }
  var hasEvidence = (text) => evidence.test(text);
  var countUnits = (text, zh) => zh ? hanCount(text) : text.match(/\b[\w’'-]+\b/g)?.length ?? 0;
  function skeleton(text, zh) {
    const clauses = text.split(/[,，;；:：]/u).map((clause) => countUnits(clause, zh));
    const cadence = zh ? /^[\p{Script=Han}]{2,4}/u.exec(text)?.[0] : new RegExp("^(?:\\p{L}+\\s+){1,2}\\p{L}+", "u").exec(text.toLowerCase())?.[0].split(/\s+/).slice(0, 2).join(" ");
    return { clauses, cadence, length: clauses.reduce((sum, clause) => sum + clause, 0) };
  }
  function redundantRestatement(previous, restated) {
    const normalize = (text) => text.replace(/优化|優化|改善|改进|改進/g, "改善").replace(/变快|變快|更快|加快|提速/g, "提速").replace(/降低|减少|減少/g, "减少").replace(/\W/gu, (char) => han.test(char) ? char : "");
    const first = normalize(previous), second = normalize(restated);
    if (first.length < 6 || second.length < 6 || /\d|可能|也许|也許|未必|至少|至多|不再|没有|沒有|并未|並未/.test(previous + restated)) return false;
    const pairs = new Set(first.slice(1).split("").map((char, i) => first[i] + char));
    const shared = second.slice(1).split("").filter((char, i) => pairs.has(second[i] + char)).length;
    return shared / (second.length - 1) >= 0.8 && Math.min(first.length, second.length) / Math.max(first.length, second.length) >= 0.75;
  }
  function inspectEditorialStructure(text, prose, notes, locale, language, register2, options) {
    const structural = [];
    const punctuation = [];
    const authorGaps = [];
    const zhVariant = options.zhVariant && options.zhVariant !== "auto" ? options.zhVariant : /「[^」]+」|『[^』]+』|[體灣與並發說為國學時這後優]/u.test(text) ? "zh-Hant" : "zh-Hans";
    const add = (ruleId, start, end) => structural.push({ ruleId, start, end });
    const mark = (ruleId, at, hit) => add(ruleId, at, at + hit.length);
    const contrasts = [];
    const fiction = register2 === "fiction";
    const deep = options.mode === "deep";
    for (const part of prose) {
      if (parallel.test(part.text)) notes.add("parallel");
      if (sequence.test(part.text)) notes.add("sequence");
      if (passive.test(part.text)) notes.add("passive");
      const local = editorialSentences(part.text, part.start).map((sentence) => ({
        ...sentence,
        start: sentence.start + sentence.text.length - sentence.text.trimStart().length,
        text: sentence.text.trim()
      }));
      const isZh = (sentence) => locale !== "en" && han.test(sentence.text) && (sentence.language === "zh" || locale === "zh");
      const eligible = (sentence) => locale === "auto" || isZh(sentence) === (locale === "zh");
      const ordinary = (value) => !/^(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|\|)/.test(value);
      const paragraphStart = (at) => {
        const lineBreak = text.lastIndexOf("\n", at - 1);
        if (text.slice(lineBreak + 1, at).trim()) return false;
        if (lineBreak < 0) return true;
        const priorBreak = text.lastIndexOf("\n", lineBreak - 1);
        return !text.slice(priorBreak + 1, lineBreak).trim();
      };
      const coveredEnd = (sentence) => sentence.start + sentence.text.length;
      const openings = local.map((sentence) => skeleton(sentence.text, isZh(sentence)));
      let cadenceRun = false;
      let pendingGaps = [];
      const finishGaps = () => {
        if (pendingGaps.length >= 2) {
          const first = pendingGaps[0], last = pendingGaps[pendingGaps.length - 1];
          const start = first.start, end = coveredEnd(last);
          add("abstract-claim-cluster", start, end);
          authorGaps.push({ start, end, prompt: isZh(first) ? "[Author detail needed: 哪个实际指标、日期或可核实的例子能支持这些变化？]" : "[Author detail needed: What concrete metric, date, or real example supports these claims?]" });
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
        if (isQuestion) notes.add("questions");
        if (!eligible(sentence) || !ordinary(value) || isQuestion) {
          finishGaps();
          cadenceRun = false;
          continue;
        }
        for (const hit of value.matchAll(zh ? zhContrast : enContrast)) {
          const formula = !specific && (zh && /^[与與]其[说說]/u.test(hit[0]) || paragraphStart(start) && (zh ? /^(?:真正(?:重要|关键|關鍵)的)?不是.{1,50}而是.{0,30}(?:价值|價值|未来|未來|变革|變革|可能性)/u.test(value) : /^it(?:['’]s| is) not just\b.*?—\s*it(?:['’]s| is)\b.*\b(?:future|transformation|possibilities|paradigm|a new way)\b/i.test(value)));
          contrasts.push({
            ruleId: zh ? "zh-contrast" : "en-contrast",
            start: start + hit.index,
            end: start + hit.index + hit[0].length,
            formula
          });
        }
        const now = openings[index], before = openings[index - 1];
        const similar = !fiction && adjacent && ordinary(prev.text) && !question.test(prev.text) && isZh(prev) === zh && !specific && !hasEvidence(prev.text) && !sequence.test(prev.text + value) && now.length >= (zh ? 10 : 7) && now.cadence && now.cadence === before.cadence && now.clauses.length === before.clauses.length && now.clauses.every((length, i) => Math.abs(length - before.clauses[i]) <= Math.max(2, length * 0.2));
        if (similar && !cadenceRun) add("adjacent-isomorphism", prev.start, coveredEnd(sentence));
        cadenceRun = !!similar;
        if (zh && !fiction) {
          const stack = new RegExp("\\p{Script=Han}{3,28}?的\\p{Script=Han}{3,20}?的(?=\\p{Script=Han}{2,})", "gu");
          for (const hit of value.matchAll(stack)) {
            if (hit[0].length > 15) mark("zh-stacked-modifier", start + hit.index, hit[0]);
          }
          const temporal = /^[当當]([^，。！？]{2,42}?)(?:的?时候|的?時候|时|時)[，,](?:\s*(?:我们|我們|系统|系統))?(?:就|便|才|会|會)?([^，。！？]{2,42})/u.exec(value);
          if (temporal && !specific && /(?:的时候|的時候)[，,](?:(?:我们|我們|系统|系統)?(?:就|便|才|会|會|即可|才能|可以))|(?:时候|時候|时|時)[，,](?:此时|此時|这时|這時|这个时候|這個時候)/u.test(temporal[0])) {
            mark("zh-temporal-shell", start, temporal[0].split(/[，,]/u)[0]);
          }
          const topic = /^(?:[对對][于於]([^，。]{2,22})[来來][说說]|就([^，。]{2,22})而言|在([^，。]{2,22})方面)[，,]\s*/u.exec(value);
          if (topic && value.slice(topic[0].length).startsWith(topic[1] ?? topic[2] ?? topic[3])) {
            mark("zh-topic-shell", start, topic[0].replace(/[，,]\s*$/u, ""));
          }
          const meta = /^(?:值得注意的是|不可否[认認]的是|需要指出的是|[显顯]而易[见見])(?=[，,\s])/u.exec(value);
          if (meta && paragraphStart(start) && !specific && !/^(?:[，,\s]*(?:这|這|那|上述|前述|该|該|其|另一个|另一個|只有|例外))/u.test(value.slice(meta[0].length))) {
            mark("zh-meta-opener", start, meta[0]);
          }
          const restatement = /^(?:[这這]意[味謂]着|[这這]表明|[换換]句[话話][说說])[，,\s]*/u.exec(value);
          if (restatement && adjacent && redundantRestatement(prev.text, value.slice(restatement[0].length))) {
            mark("zh-redundant-restatement", start, restatement[0].trimEnd().replace(/[，,]$/u, ""));
          }
        }
        if (register2 === "release-notes" && !specific) {
          const claim = /^(?:we(?:['’]re| are) (?:thrilled|excited) to (?:announce|introduce) (?:a |an )?(?:major|groundbreaking|powerful|transformative)|(?:隆重|重磅)[发發]布[^。！？]{0,22}(?:全面升[级級]|全新体[验驗]))/iu.exec(value);
          if (claim) mark("release-stock-claim", start, claim[0]);
        }
        if (deep && !fiction) {
          const claim = (zh ? abstractZh : abstractEn).test(value);
          if (!adjacent || !claim || hasEvidence([prev?.text ?? "", value, next?.text ?? ""].join(" "))) finishGaps();
          if (claim && !hasEvidence([prev?.text ?? "", value, next?.text ?? ""].join(" "))) pendingGaps.push(sentence);
        }
      }
      finishGaps();
      for (const paragraph of part.text.matchAll(/[^\r\n]+(?:\r?\n(?![ \t]*\r?\n)[^\r\n]+)*/g)) {
        const value = paragraph[0];
        if (locale === "en" || hanCount(value) < 10 || !ordinary(value.trim())) continue;
        const bold = [...value.matchAll(/(?<!\*)\*\*([^*\r\n]+)\*\*(?!\*)/gu)];
        if (!fiction && bold.length >= 3 && bold.reduce((sum, hit) => sum + hanCount(hit[1]), 0) >= 0.28 * hanCount(value)) {
          const first = bold[0], at = part.start + paragraph.index + first.index;
          punctuation.push({
            start: at,
            end: at + first[0].length,
            label: "中文正文加粗过密",
            reason: "同一段的大量文字被加粗。",
            suggestion: "保留帮助读者区分重点的加粗。"
          });
        }
      }
      for (const hit of part.text.matchAll(/[!！]{2,}|[,;:?]/gu)) {
        const start = part.start + hit.index, end = start + hit[0].length;
        if (hit[0].length > 1) {
          if (register2 !== "fiction" && register2 !== "social") punctuation.push({
            start,
            end,
            label: "Repeated exclamations",
            reason: "An exclamation run can obscure the emphasis in analytical prose.",
            suggestion: "Check whether a single mark carries the intended emphasis."
          });
        } else if (locale !== "en" && new RegExp("\\p{Script=Han}[ \\t]{0,2}$", "u").test(text.slice(Math.max(0, start - 4), start)) && new RegExp("^[ \\t]{0,2}\\p{Script=Han}", "u").test(text.slice(end, end + 4))) {
          punctuation.push({
            start,
            end,
            label: "中文正文半角标点",
            reason: "中文语句中混用了半角标点。",
            suggestion: "需要统一中文排版时，复核这处标点是否应改为全角。"
          });
        }
      }
    }
    contrasts.forEach((cue, index) => {
      const neighbor = (other) => !!other && other.ruleId === cue.ruleId && Math.abs(other.start - cue.start) <= 500;
      if (!fiction && (cue.formula || neighbor(contrasts[index - 1]) || neighbor(contrasts[index + 1]))) {
        const { ruleId, start, end } = cue;
        add(ruleId, start, end);
      } else notes.add("contrast");
    });
    if (prose.some((part) => part.text.split(/[\s，。；、]+/u).some((word) => ambiguousEditorialDiction.test(word)))) notes.add("diction");
    const copy2 = language === "zh" ? preservationZh : preservation;
    return { structural, punctuation, authorGaps, zhVariant, preservedNotes: [...notes].map((note) => copy2[note]) };
  }

  // ../web/src/lib/editorial-rules.ts
  var registers = ["general", "technical", "editorial", "social"];
  var editorialRegisters = [...registers, "release-notes", "pr-review", "postmortem", "fiction"];
  var isRegister = (value) => editorialRegisters.some((register2) => register2 === value);
  var isTechnicalRegister = (register2) => register2 === "technical" || register2 === "release-notes" || register2 === "pr-review" || register2 === "postmortem";
  var basePresets = {
    general: {
      label: "General",
      lexical: 4,
      structure: 5,
      setup: 5,
      steps: 5,
      cadence: 5,
      engagement: 5,
      en: "Use a plain, balanced voice appropriate to the audience.",
      zh: "使用清楚、平实且符合受众习惯的语气。"
    },
    technical: {
      label: "Technical & PR",
      lexical: 3,
      structure: 4,
      setup: 8,
      steps: 0,
      cadence: 2,
      engagement: 4,
      en: "Preserve precise terms and valid procedures. Put the change, its reason, and the verification up front wherever the source supports them.",
      zh: "保留准确术语和合理操作步骤。原文有依据时，优先交代改动、原因和验证结果。"
    },
    editorial: {
      label: "Editorial",
      lexical: 4,
      structure: 7,
      setup: 5,
      steps: 5,
      cadence: 8,
      engagement: 5,
      en: "Keep the author’s point of view. Vary sentence length where the argument changes pace and end on a concrete point.",
      zh: "保留作者立场。论述推进处调整句长，让段落落到具体结论。"
    },
    social: {
      label: "Social",
      lexical: 3,
      structure: 4,
      setup: 3,
      steps: 4,
      cadence: 6,
      engagement: 9,
      en: "Keep a concise opening hook and a conversational voice. Keep a genuine question when it serves the reader.",
      zh: "保留简洁、有用的开头和自然口语。问题对读者有实际价值时予以保留。"
    }
  };
  var registerPresets = {
    ...basePresets,
    "release-notes": { ...basePresets.technical, label: "Release notes" },
    "pr-review": { ...basePresets.technical, label: "PR review" },
    postmortem: { ...basePresets.technical, label: "Postmortem" },
    fiction: { ...basePresets.editorial, label: "Fiction", lexical: 2, cadence: 0 }
  };
  function phrasePattern(phrases, bounded) {
    const alternatives = [...phrases].sort((a, b) => b.length - a.length).map((phrase) => phrase.replaceAll("'", "['’]").replaceAll(" ", "[ \\t]+")).join("|");
    return new RegExp(bounded ? `(?<![\\p{L}\\p{N}_])(?:${alternatives})(?![\\p{L}\\p{N}_])` : alternatives, "giu");
  }
  var lexicon = [
    { id: "lexical-vocabulary", category: "vocabulary", pattern: phrasePattern(vocabulary, true), reason: "This stock word can blur the specific action or outcome.", suggestion: "Name the action, result, or thing in plain language." },
    { id: "lexical-transition", category: "transition", pattern: phrasePattern(transitions, true), reason: "This lead-in often delays the point or repeats a transition.", suggestion: "Start with the next claim or state how it follows from the previous sentence." },
    { id: "lexical-chinese", category: "chinese", pattern: phrasePattern([...chinese, ...chineseReviewPhrases], false), reason: "这种套语容易让文字像模板，掩盖实际动作或结果。", suggestion: "写明谁做了什么、改变了什么，或直接写出结论。" }
  ];
  var expandedLexicon = [
    { ...lexicon[0], pattern: phrasePattern(expandedVocabulary, true) },
    lexicon[1],
    { ...lexicon[2], pattern: phrasePattern([...expandedChinese, ...chineseReviewPhrases], false) }
  ];
  var fourCharacters = [
    ...[...chinese, ...chineseReviewPhrases].filter((phrase) => new RegExp("^\\p{Script=Han}{4}$", "u").test(phrase)),
    "高效协同",
    "深度赋能",
    "精准发力",
    "价值共创",
    "全面赋能",
    "多元协同",
    "持续优化",
    "系统推进"
  ].join("|");
  var genericModifiers = "clear|concise|compelling|effective|efficient|engaging|impactful|innovative|scalable|seamless|simple|strong|sustainable|faster|smarter|better";
  var triad = new RegExp([
    /\b(?:whether|from)\b[^.!?\r\n]{1,70}?,[^.!?\r\n]{1,70}?,?[ \t]+(?:or|and)[ \t]+[^.!?\r\n]{1,60}/i.source,
    /\b(?:we|it|they) (?:can |will |must )?([a-z]+)\b[^,.!?\r\n]{1,35},[ \t]*(?:we|it|they) (?:can |will |must )?\1\b[^,.!?\r\n]{1,35},[ \t]*(?:and )?(?:we|it|they) (?:can |will |must )?\1\b[^,.!?\r\n]{1,35}/i.source,
    `\\b(?:${genericModifiers}),[ \\t]*(?:${genericModifiers}),?[ \\t]+and[ \\t]+(?:${genericModifiers})\\b`
  ].join("|"), "gi");
  var fourCharacterStack = new RegExp(`(?:${fourCharacters})(?:[、，,][ \\t]*(?:${fourCharacters})){2,}`, "gu");
  var structuralRules = [
    {
      id: "en-contrast",
      locale: "en",
      weight: "structure",
      pattern: /\b(?:(?:not[ \t]+(?:just|only|merely)|isn['’]t[ \t]+just)\b[^.!?\r\n]{1,100}?(?:\bbut\b|\brather\b|\bit['’]s\b)|(?:it['’]s|it is) not\b[^.!?\r\n]{1,100}?[,—–;][ \t]*(?:it['’]s|it is|but|rather)\b)[^.!?\r\n]{1,80}/gi,
      label: "Rhetorical reversal",
      reason: "A paired reversal can bury the actual claim.",
      suggestion: "Lead with the actual claim. Keep a contrast when it corrects a real misconception.",
      guidanceZh: "先写出实际结论，确实需要纠正误解时再保留对比。"
    },
    {
      id: "en-about",
      locale: "en",
      weight: "structure",
      pattern: /\bit['’]s not about\b[^.!?\r\n]{1,100}?(?:it['’]s about|but about)[^.!?\r\n]{1,80}/gi,
      label: "Paired “about” framing",
      reason: "The framing repeats instead of developing the point.",
      suggestion: "Name what matters and explain its effect.",
      guidanceZh: "直接交代重点与实际影响。"
    },
    {
      id: "en-triad",
      locale: "en",
      weight: "cadence",
      pattern: triad,
      label: "Three-part framing",
      reason: "The same structure can flatten distinct ideas into a stock list.",
      suggestion: "Keep each example that contributes evidence. Vary the phrasing or explain why each matters.",
      guidanceZh: "保留有证据的例子，调整措辞或说明每项的作用。"
    },
    {
      id: "en-setup",
      locale: "en",
      weight: "setup",
      pattern: /\bin today['’]s (?:fast[- ]paced|rapidly changing|ever[- ]evolving)(?: [a-z][a-z-]*){0,4}(?=[ \t]*[,.:!—–]|$)/gim,
      label: "Stock opening",
      reason: "A generic backdrop delays the topic.",
      suggestion: "Open with the subject, current situation, or decision.",
      guidanceZh: "从主题、具体情况或决策写起。"
    },
    {
      id: "en-uplift",
      locale: "en",
      weight: "structure",
      pattern: /\b(?:the future looks bright|only time will tell|(?:serves?|stands?) as a testament to)\b/gi,
      label: "Stock uplift",
      reason: "A broad uplift can stand in for a conclusion or evidence.",
      suggestion: "End with the concrete outcome or remaining uncertainty supported by the draft.",
      guidanceZh: "用原文支持的结果或仍存在的不确定性收束。"
    },
    {
      id: "en-chat-open",
      locale: "en",
      weight: "setup",
      pattern: /(?:^|(?<=[.!?][ \t]))[ \t]*(?:certainly!|(?:here['’]s|here is) a (?:quick )?breakdown\b)/gim,
      label: "Chat opening",
      reason: "This opener addresses a prior request that the reader may not have seen.",
      suggestion: "Start with the actual answer or the subject of the draft.",
      guidanceZh: "直接写出答案或稿件主题。"
    },
    {
      id: "en-chat-close",
      locale: "en",
      weight: "engagement",
      pattern: /\b(?:hope this helps|feel free to ask|let me know if you (?:have any questions|need anything else))\b[^.!?\r\n]{0,50}[.!?]?(?=[\s]*$)/gi,
      label: "Chat sign-off",
      reason: "The sign-off can read like a reply pasted into a standalone draft.",
      suggestion: "Close on the point or a next action the reader can use.",
      guidanceZh: "用要点或读者可以采取的下一步收尾。"
    },
    {
      id: "zh-contrast",
      locale: "zh",
      weight: "structure",
      pattern: /(?:不(?:是|在于)[^。！？；\r\n]{1,60}?而(?:是|在于)|并非[^。！？；\r\n]{1,60}?而是|不只是[^。！？；\r\n]{1,60}?更是|与其说[^。！？；\r\n]{1,60}?不如说)[^。！？；\r\n]{1,45}/gu,
      label: "二元对比壳",
      reason: "固定反转可能让读者绕一圈才看到主张。",
      suggestion: "先写出实际结论，确实需要纠正误解时再保留对比。"
    },
    {
      id: "zh-escalation",
      locale: "zh",
      weight: "structure",
      pattern: /不仅[^。！？；\r\n]{1,60}?(?:更|而且|还)[^。！？；\r\n]{1,45}/gu,
      label: "不仅……更……",
      reason: "固定递进句式密集出现时会让段落结构趋同。",
      suggestion: "直接说明两个事实，必要时交代它们的关系。"
    },
    {
      id: "zh-steps",
      locale: "zh",
      weight: "steps",
      pattern: /(?:第一步[^。！？；\r\n]{1,55}?[。！？；]?[ \t]*(?:\r?\n[ \t]*)?第二步|(?<![优首领当率])先[^。！？；\r\n]{1,55}?(?:再|然后))[^。！？；\r\n]{1,45}/gu,
      label: "仪式感分步壳",
      reason: "把观点硬拆成步骤会藏起动作之间的关系。",
      suggestion: "明确实际动作和依赖关系。操作顺序确有必要时保留步骤。"
    },
    {
      id: "zh-essence",
      locale: "zh",
      weight: "structure",
      pattern: /真正重要的是|真正决定[^。！？；\r\n]{1,30}?的是|本质上|核心在于|底层逻辑/gu,
      label: "本质宣称壳",
      reason: "强调某个说法很根本，无法代替对原因的说明。",
      suggestion: "写清实际原因或机制，以及原文中能支撑它的事实。"
    },
    {
      id: "zh-engagement",
      locale: "zh",
      weight: "engagement",
      pattern: /(?:(?:你[^。！？；!?\r\n]{1,64}|[^。！？；!?\r\n]{0,55}(?:吗|呢))[？?][\s“”「」]*(?:(?:欢迎|可以|不妨|来)?[ \t]*(?:在)?(?:评论区|留言区|评论里|留言里)(?:[ \t]*[，,])?|(?:留言)?(?:告诉我|聊聊|说说))|欢迎在(?:评论区|留言区)|留言告诉我)[^。！？；!?\r\n]{0,55}[。！？!?]?[”’」』]?[\s]*$/gu,
      label: "强行互动结尾壳",
      reason: "套用互动语容易冲淡真正需要读者回应的问题。",
      suggestion: "删去空泛的互动邀请。有真实问题时，说明希望读者回应什么。"
    },
    {
      id: "zh-four-character-stack",
      locale: "zh",
      weight: "structure",
      pattern: fourCharacterStack,
      label: "四字格抽象词堆叠",
      reason: "连续的抽象词难以说明行动与结果。",
      suggestion: "写出原文支持的动作、负责人或结果。"
    },
    {
      id: "bold-label",
      weight: "structure",
      pattern: /^[ \t]*(?:[-*+] |\d+\. )?\*\*[^*\r\n]{1,55}(?::\*\*|\*\*:)/gm,
      label: "Bold-colon lead-in",
      reason: "Repeated bold labels give the draft a template-like rhythm.",
      suggestion: "Start the list item with its action or turn the label into a true heading.",
      guidanceZh: "从实际动作写起，或把标签改为有导航作用的标题。"
    },
    {
      id: "bold-list-density",
      weight: "cadence",
      pattern: /^[ \t]*(?:[-*+] |\d+\. )\*\*[^*\r\n]{1,55}\*\*[^\r\n]*(?:\r?\n[ \t]*(?:[-*+] |\d+\. )\*\*[^*\r\n]{1,55}\*\*[^\r\n]*){3,}/gm,
      label: "Dense bold-label list",
      reason: "A run of bold labels gives every item the same visual emphasis.",
      suggestion: "Keep emphasis only where it helps readers scan or take action.",
      guidanceZh: "只给有助于扫描或执行的内容加粗。"
    },
    {
      id: "dense-dashes",
      weight: "cadence",
      label: "Dense em dashes",
      reason: "Frequent em dashes can make interruptions predictable.",
      suggestion: "Review recurring dash interruptions and keep those that clarify the sentence.",
      guidanceZh: "检查重复的破折号，只保留有助于理解的停顿。"
    },
    {
      id: "zh-dense-dashes",
      locale: "zh",
      weight: "cadence",
      label: "中文破折号过密",
      reason: "一小段文字里反复用破折号打断句子。",
      suggestion: "检查重复的破折号，只保留有助于理解的停顿。"
    },
    {
      id: "uniform-rhythm",
      weight: "cadence",
      label: "Uniform sentence rhythm",
      reason: "This passage uses sentences of very similar lengths.",
      suggestion: "Split one long idea or join two related short sentences where it helps the meaning.",
      guidanceZh: "在不损失意思的前提下，调整同长句式。"
    },
    {
      id: "en-false-agency",
      locale: "en",
      weight: "structure",
      priority: 1,
      registers: ["general", "editorial", "social"],
      pattern: /\b(?:this|the|our) (?:approach|framework|solution|strategy|initiative|methodology|architecture|mechanism)[ \t]+(?:(?:seamlessly|effectively|fundamentally|directly)[ \t]+)?(?:empowers?|(?:seamlessly[ \t]+enables?)|(?:enables?|allows?)[ \t]+(?:teams?|users?|organizations?|people)[ \t]+to[ \t]+(?:effortlessly|seamlessly)\b|(?:effectively|fundamentally)[ \t]+drives?)\b/gi,
      label: "False agency",
      reason: "An abstract subject claims to act while leaving the executor or action unclear.",
      suggestion: "Name the person, team, or component that performs the action and say what they do.",
      guidanceZh: "点明真实执行者（人、团队或组件），用具体动词写出动作。"
    },
    {
      id: "zh-false-agency",
      locale: "zh",
      weight: "structure",
      priority: 1,
      registers: ["general", "editorial", "social"],
      pattern: /(?:该|本|这一?|此)(?:方案|机制|架构|框架|策略|举措|模式|路径)(?:(?:全面|有效|深度|精准|持续|有力|全方位)(?:地)?(?:赋能|助力|驱动|引领)|赋能)/gu,
      label: "虚假主语",
      reason: "抽象主语掩盖了实际执行者和具体动作。",
      suggestion: "点明真实执行者（人、团队或组件），用具体动词写出动作。"
    },
    {
      id: "en-nominalization",
      locale: "en",
      weight: "structure",
      priority: 1,
      registers: ["general", "editorial", "social"],
      pattern: /\b(?:(?:conduct(?:s|ed|ing)?|perform(?:s|ed|ing)?)[ \t]+(?:an?|the)[ \t]+(?:(?:comprehensive|thorough|systematic|detailed|in-depth)[ \t]+)?(?:evaluation|assessment|analysis)[ \t]+of|(?:make[sd]?|made|making)[ \t]+(?:an?|the)[ \t]+optimization[ \t]+to|facilitat(?:e[sd]?|ing)[ \t]+the[ \t]+implementation[ \t]+of)\b/gi,
      label: "Nominalization",
      reason: "A light verb and abstract noun package an action that can be stated directly.",
      suggestion: "Use the specific verb, such as evaluate, assess, analyze, optimize, or implement. Keep any distinction that matters.",
      guidanceZh: "用直接动词写明动作，例如评估、分析、优化或实施，并保留有意义的区别。"
    },
    {
      id: "zh-nominalization",
      locale: "zh",
      weight: "structure",
      priority: 1,
      registers: ["general", "editorial", "social"],
      pattern: /(?:进行|开展|实施)(?:全面(?:深入)?|系统性?|深入|综合|细致|专项)(?:的)?(?:优化评估|梳理分析|分析梳理|分析研判|评估|分析|梳理|优化)|实现(?:高效率|高效)(?:的)?(?:落地推进|推进落地)/gu,
      label: "名词化僵化",
      reason: "虚动词和抽象名词拉长了一个可以直接表述的动作。",
      suggestion: "删去空泛的包装，直接写明要评估、分析、优化或实施什么。"
    },
    {
      id: "pr-claims",
      weight: "structure",
      priority: 1,
      registers: ["technical", "pr-review", "release-notes"],
      pattern: /\b(?:(?:this|the)[ \t]+(?:PR|pull request|change)[ \t]+(?:implements?|introduces?|delivers?|provides?)[ \t]+(?:a|an)[ \t]+(?:(?:comprehensive|robust|scalable|seamless|innovative)(?:,[ \t]*|[ \t]+)(?:and[ \t]+)?){2,4}(?:solution|implementation|approach|framework)|seamlessly[ \t]+integrates?[ \t]+with[ \t]+(?:the[ \t]+)?existing[ \t]+architecture)\b/gi,
      label: "Unsupported PR claim",
      reason: "The description makes a broad claim without naming a change or giving evidence.",
      suggestion: "Describe the change, its reason, and how it was verified. Keep claims the source supports.",
      guidanceZh: "写明实际改动、原因和验证方式，只保留有依据的结论。"
    },
    {
      id: "redundant-narrator-comment",
      weight: "structure",
      priority: 1,
      label: "Redundant narrator comment",
      reason: "The comment states the same operation as the next line of code.",
      suggestion: "Review this comment. Keep it if it explains intent, a constraint, or an edge case.",
      guidanceZh: "检查该注释，仅保留能说明意图、约束或边界情况的内容。"
    },
    {
      id: "decorative-emoji-headings",
      weight: "structure",
      priority: 1,
      label: "Decorative emoji headings",
      reason: "Three or more headings in this document start with decorative emoji.",
      suggestion: "Use headings that help readers scan the document. Keep emoji where they carry meaning.",
      guidanceZh: "用标题帮助读者浏览，只保留传递实际含义的 Emoji。"
    }
  ];
  var structureById = Object.fromEntries([...structuralRules, ...precisionRules, ...nativeStructures].map((rule2) => [rule2.id, rule2]));
  var editorialRules = { lexical: lexicon, expandedLexical: expandedLexicon, structural: structuralRules };

  // ../web/src/lib/naturalness.ts
  var dimensions = {
    directness: { label: "Directness", zh: "直白度", tip: "Lead with the point and remove stock lead-ins.", tipZh: "直接写结论，删去模板化铺垫。" },
    rhythm: { label: "Rhythm", zh: "句式节奏", tip: "Vary repeated sentence lengths and list patterns where it aids comprehension.", tipZh: "在有助阅读的地方调整同长句与机械排比。" },
    specificity: { label: "Specificity", zh: "具体度", tip: "Name the action, result, or subject using details already in the draft.", tipZh: "用稿件已有的细节写清动作、结果或对象。" },
    structure: { label: "Structure", zh: "骨架自然度", tip: "Keep contrasts, steps, and endings that serve the argument.", tipZh: "只保留对论述有作用的对比、步骤与结尾。" },
    cleanliness: { label: "Cleanliness", zh: "格式洁净度", tip: "Review stray invisible characters and formatting artifacts.", tipZh: "检查意外混入的隐形字符与格式残留。" }
  };
  function summarizeNaturalness(penalties, hasProse) {
    return Object.keys(dimensions).map((id) => ({
      id,
      ...dimensions[id],
      score: hasProse || id === "cleanliness" && penalties[id] > 0 ? Math.max(0, Math.round(100 - penalties[id])) : null
    }));
  }

  // ../web/src/lib/code-review.ts
  var isUnifiedDiff = (text) => /^diff --git .+ .+$/m.test(text) || /^--- [^\r\n]+\r?\n\+\+\+ [^\r\n]+\r?\n@@ -\d/m.test(text);
  function sourceLines(text) {
    return [...text.matchAll(/^[^\r\n]+/gm)].map((hit) => ({ text: hit[0], start: hit.index, added: true }));
  }
  function reviewDocuments(text, diff2) {
    const lines = sourceLines(text);
    if (!diff2) return [{ markdown: true, hunks: [lines] }];
    const documents = [];
    let document2;
    let hunk;
    let remaining = 0;
    for (const line of lines) {
      const header = /^@@ -\d+(?:,\d+)? \+\d+(?:,(\d+))? @@/.exec(line.text);
      if (line.text.startsWith("diff --git ")) {
        document2 = void 0;
        remaining = 0;
      } else if (document2 && header) {
        hunk = [];
        document2.hunks.push(hunk);
        remaining = Number(header[1] ?? 1);
      } else if (remaining && hunk && /^[+ ]/.test(line.text)) {
        hunk.push({ text: line.text.slice(1), start: line.start + 1, added: line.text[0] === "+" });
        remaining--;
      } else if (!remaining && line.text.startsWith("+++ ")) {
        const path = line.text.slice(4).split("	", 1)[0].trim();
        document2 = { markdown: /(?:\.(?:md|mdx|markdown)|(?:^|\/)README)"?$/i.test(path), hunks: [] };
        documents.push(document2);
      }
    }
    return documents;
  }
  var narratorPairs = [
    [/^increment (?:the )?([\w$]+)[.!]?$/i, /^\s*(?:(?:\+\+)([\w$]+)|([\w$]+)\s*(?:\+\+|\+=\s*1))\s*;?\s*$/],
    [/^return (?:the )?([\w$]+)[.!]?$/i, /^\s*return\s+([\w$]+)\s*;?\s*$/],
    [/^initialize (?:the )?variables?[.!]?$/i, /^\s*(?:(?:let|const|var)\s+)?[\w$]+\s*=\s*(?:\[\s*\]|\{\s*\}|[0-9]+|null|None|true|false|True|False|["']["'])\s*;?\s*$/],
    [/^loop through (?:the )?([\w$]+)[.!]?$/i, /^\s*for\s*\(?(?:(?:const|let|var)\s+)?[\w$]+\s+(?:of|in)\s+([\w$]+)\s*(?:\)\s*\{|:)?\s*$/],
    [/^import (?:the )?necessary modules[.!]?$/i, /^\s*(?:import\s+\S|from\s+[\w.]+\s+import\b)/],
    [/^handle (?:the )?error[.!]?$/i, /^\s*(?:\}?\s*catch\s*\([^)]*\)\s*\{|except(?:\s+[\w.]+)?\s*:)/]
  ];
  function narratorComment(line, next, adjacent) {
    if (!line.added || !next || !adjacent) return null;
    const comment = /^([ \t]*)(?:\/\/|#)[ \t]+(.+?)\s*$/.exec(line.text);
    if (!comment) return null;
    for (const [caption, operation] of narratorPairs) {
      const cue = caption.exec(comment[2]);
      if (!cue) continue;
      const code = operation.exec(next.text);
      if (code && (!cue[1] || cue[1].toLowerCase() === (code[1] ?? code[2])?.toLowerCase())) {
        return { start: line.start + comment[1].length, end: line.start + line.text.trimEnd().length };
      }
    }
    return null;
  }
  var decorativeHeading = /^ {0,3}#{1,6}[ \t]+(?:🚀|✨|🔥|💡|🎯)\uFE0F?(?=[ \t]+\S|[ \t]*$)/u;
  function markdownReviewLines(lines) {
    const projected = lines.map((line) => line.text).join("\n");
    const parts = segment(projected);
    let part = 0;
    let offset = 0;
    return lines.map((line) => {
      const start = offset;
      const end = start + line.text.length;
      offset = end + 1;
      while (parts[part] && parts[part].end <= start) part++;
      const first = parts[part];
      if (first?.excluded && (first.codeStyle === "fenced" || first.kind === "quote")) return { ...line, text: "" };
      let visible = line.text;
      for (let index = part; parts[index]?.start < end; index++) {
        const range = parts[index];
        if (!range.excluded) continue;
        const from = Math.max(0, range.start - start);
        const to = Math.min(line.text.length, range.end - start);
        visible = visible.slice(0, from) + "\0".repeat(to - from) + visible.slice(to);
      }
      return { ...line, text: visible };
    });
  }

  // ../web/src/lib/native-cadence.ts
  var cjk = { zh: new RegExp("\\p{Script=Han}", "gu"), ja: /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}ー]/gu };
  var counts = (text, language) => language === "zh" || language === "ja" ? text.match(cjk[language])?.length ?? 0 : text.match(new RegExp("\\p{L}[\\p{L}\\p{M}]*(?:[’'-]\\p{L}[\\p{L}\\p{M}]*)*", "gu"))?.length ?? 0;
  function ngrams(prose, size) {
    const frequencies = /* @__PURE__ */ new Map();
    let total = 0;
    for (const hit of prose.matchAll(new RegExp("\\p{Script=Han}+", "gu"))) {
      const chars = [...hit[0]];
      for (let i = 0; i <= chars.length - size; i++) {
        const gram = chars.slice(i, i + size).join("");
        frequencies.set(gram, (frequencies.get(gram) ?? 0) + 1);
        total++;
      }
    }
    let repeated = 0;
    for (const n of frequencies.values()) if (n > 1) repeated += n;
    return {
      total,
      unique: frequencies.size,
      lexicalDiversity: total ? frequencies.size / total : null,
      repetitionRate: total ? repeated / total : null
    };
  }
  function nativeCadence(source, prose, language) {
    let end = 0;
    const masked = prose.map((part) => {
      const previous = end;
      end = part.start + part.text.length;
      return source.slice(previous, part.start).replace(/[^\r\n]/gu, (ch) => " ".repeat(ch.length)) + part.text;
    }).join("").replace(/^[ \t]*(?:[-*+]|\d+[.)])[ \t]+|\b[vV]?\d+(?:\.\d+)+\b/gmu, (hit) => " ".repeat(hit.length));
    const pieces = language === "zh" || language === "ja" ? [...masked.matchAll(language === "zh" ? /[^。！？；\r\n]+[。！？；]?/gu : /[^。！？\r\n]+[。！？]?/gu)].map((hit) => ({ text: hit[0].trim(), start: hit.index + hit[0].length - hit[0].trimStart().length })) : editorialSentences(masked);
    const lengths = pieces.map((piece) => ({ ...piece, words: counts(piece.text, language) })).filter((piece) => piece.words > 0);
    const totalUnits = lengths.reduce((sum, sentence) => sum + sentence.words, 0);
    const mean = totalUnits / Math.max(1, lengths.length);
    const variance = lengths.length < 2 ? null : lengths.reduce((sum, sentence) => sum + (sentence.words - mean) ** 2, 0) / lengths.length;
    const burstinessCv = variance === null ? null : Math.sqrt(variance) / mean;
    const minimumUnits = language === "zh" ? 60 : language === "ja" ? 50 : 30;
    const enough = totalUnits >= minimumUnits;
    const bigrams = enough && language === "zh" ? ngrams(masked, 2) : null;
    const trigrams = enough && language === "zh" ? ngrams(masked, 3) : null;
    const flatChinese = language === "zh" && lengths.length >= 6 && burstinessCv !== null && burstinessCv <= 0.25 && lengths.every(({ words }) => words >= 8 && words <= 32 && Math.abs(words - mean) <= mean * 0.4) && lengths.reduce((max, s) => Math.max(max, s.words), 0) - lengths.reduce((min, s) => Math.min(min, s.words), Infinity) <= 14;
    return {
      lengths,
      variance,
      uniform: enough && lengths.length >= 3 && burstinessCv !== null && (burstinessCv <= 0.12 || flatChinese),
      metrics: {
        unit: language === "zh" ? "han-character" : language === "ja" ? "japanese-character" : "word",
        totalUnits,
        minimumUnits,
        status: enough ? "ok" : "insufficient_length",
        burstinessCv,
        bigrams,
        trigrams
      }
    };
  }

  // ../web/src/lib/ai-tell-engine.ts
  var encoder = new TextEncoder();
  var invisibles = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u00A0\u00AD\u034F\u061C\u1680\u180E\u2000-\u200F\u2028-\u202F\u205F\u2060-\u206F\u3000\uFEFF\u{E0000}-\u{E007F}]/gu;
  var spaces = /^[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000]$/u;
  var quotePattern = /[“”‘’]/g;
  var han2 = new RegExp("\\p{Script=Han}", "u");
  var wordSegmenters = {
    en: new Intl.Segmenter("en", { granularity: "word" }),
    zh: new Intl.Segmenter("zh", { granularity: "word" })
  };
  function wordCount(text, locale) {
    let count = 0;
    for (const word of wordSegmenters[locale === "auto" ? "en" : locale].segment(text)) if (word.isWordLike) count++;
    return count;
  }
  function chinesePunctuationContext(text, locale) {
    if (locale === "zh") return () => true;
    if (!han2.test(text)) return () => false;
    const ranges = sentences(text, 0).filter((sentence) => sentence.language === "zh");
    let index = 0;
    return (at) => {
      while (index < ranges.length && ranges[index].start + ranges[index].text.length <= at) index++;
      return index < ranges.length && at >= ranges[index].start;
    };
  }
  function invisibleReplacement(text, char, start) {
    if (/[\u200C\u200D]/.test(char) && meaningfulJoiner(text, start)) return void 0;
    if (/^[\u{E0020}-\u{E007F}]$/u.test(char)) {
      const before = text.slice(Math.max(0, start - 16), start);
      const flagAt = before.lastIndexOf("🏴");
      if (flagAt !== -1) {
        const flagStart = start - before.length + flagAt;
        const flag = /^🏴[\u{E0061}-\u{E007A}]{1,6}\u{E007F}/u.exec(text.slice(flagStart, flagStart + 16));
        if (flag && start < flagStart + flag[0].length) return void 0;
      }
    }
    if (spaces.test(char)) return " ";
    if (char === "\u2028") return "\n";
    if (char === "\u2029") return "\n\n";
    return "";
  }
  function invisibleDescriptor(char) {
    const point = codePoint(char);
    const descriptor = describeInvisible(char);
    if (char.codePointAt(0) >= 917504) return { label: "TAG", name: "Unicode tag character" };
    if (char === "͏") return { label: "CGJ", name: "Combining grapheme joiner" };
    if (char === "\u2028") return { label: "LS", name: "Line separator" };
    if (char === "\u2029") return { label: "PS", name: "Paragraph separator" };
    return { label: descriptor.label === point ? "CTRL" : descriptor.label, name: descriptor.name };
  }
  function invisibleMatches(text) {
    return [...text.matchAll(invisibles)].map((match) => {
      const [char] = match;
      const start = match.index;
      const point = codePoint(char);
      const { label, name } = invisibleDescriptor(char);
      const replacement = invisibleReplacement(text, char, start);
      const suggestion = replacement === void 0 ? "Keep this character; it joins visible content." : replacement === "" ? "Remove the copy artifact if it was unintentional." : spaces.test(char) ? "Replace with an ordinary space." : "Normalize to a line break.";
      return {
        category: "invisible",
        start,
        end: start + char.length,
        label,
        codePoint: point,
        replacement,
        reason: `${name} can be hidden in copied text and affect search, rendering, or selection.`,
        suggestion
      };
    });
  }
  function addOffsets(text, matches) {
    let at = 0, byteOffset = 0, line = 1;
    return matches.sort((a, b) => a.start - b.start || a.end - b.end).map((match) => {
      if (match.start > at) {
        const prefix = text.slice(at, match.start);
        byteOffset += encoder.encode(prefix).length;
        line += prefix.match(/\r\n|[\r\n\u2028\u2029]/g)?.length ?? 0;
        at = match.start;
      }
      return { ...match, text: text.slice(match.start, match.end), byteOffset, line };
    });
  }
  function structuralMatch(ruleId, start, end) {
    const { label, reason, suggestion } = structureById[ruleId];
    return { category: "structural", ruleId, start, end, label, reason, suggestion };
  }
  function scoringOwners(size, candidates) {
    const accepted = [];
    const owners = new Uint32Array(candidates.length ? size : 0);
    for (const cue of candidates.sort((a, b) => (structureById[a.ruleId].priority ?? 0) - (structureById[b.ruleId].priority ?? 0) || b.end - b.start - (a.end - a.start) || a.start - b.start)) {
      if (owners.subarray(cue.start, cue.end).some(Boolean)) continue;
      accepted.push(cue);
      owners.fill(accepted.length, cue.start, cue.end);
    }
    return {
      accepted,
      covering: ({ start, end }) => accepted[owners.subarray(start, end).find(Boolean) - 1]?.ruleId
    };
  }
  function editorialProse(text, register2) {
    if (isUnifiedDiff(text)) return [];
    return segment(text).filter((part) => !part.excluded).flatMap((part) => {
      const protectedRanges = bareUrlRanges(part.text);
      if (register2 === "technical") {
        for (const quote of part.text.matchAll(/“[^”\r\n]+”|「[^」\r\n]+」|『[^』\r\n]+』|"[^"\r\n]+"|\[\d+(?:[ \t]*,[ \t]*\d+)*\]|【[^】\r\n]*†[^】\r\n]*】/gu)) {
          protectedRanges.push({ start: quote.index, end: quote.index + quote[0].length });
        }
        protectedRanges.sort((a, b) => a.start - b.start);
      }
      let start = 0;
      const ranges = [];
      for (const range of protectedRanges) {
        if (range.start > start) ranges.push({ text: part.text.slice(start, range.start), start: part.start + start });
        start = Math.max(start, range.end);
      }
      if (start < part.text.length) ranges.push({ text: part.text.slice(start), start: part.start + start });
      return ranges;
    });
  }
  var exactTerms = /^robust (?:estimator|regression|statistics|standard error)\b/i;
  function codeReviewCues(text, diff2) {
    const candidates = [];
    const headingGroups = [];
    for (const { markdown, hunks } of reviewDocuments(text, diff2)) {
      const headings = [];
      let headingCount = 0;
      for (const lines of hunks) {
        if (!diff2 || !markdown) {
          for (const [index, line] of lines.entries()) {
            const next = lines[index + 1];
            const adjacent = diff2 || !!next && /^\r?\n$/.test(text.slice(line.start + line.text.length, next.start));
            const comment = narratorComment(line, next, adjacent);
            if (comment) candidates.push(structuralMatch("redundant-narrator-comment", comment.start, comment.end));
          }
        }
        if (!markdown) continue;
        for (const line of markdownReviewLines(lines)) {
          const heading = decorativeHeading.exec(line.text);
          if (heading) {
            headingCount++;
            if (line.added) headings.push(structuralMatch(
              "decorative-emoji-headings",
              line.start + heading[0].search(/#/),
              line.start + heading[0].trimEnd().length
            ));
          }
          if (!diff2 || !line.added) continue;
          for (const hit of line.text.matchAll(structureById["pr-claims"].pattern)) {
            candidates.push(structuralMatch("pr-claims", line.start + hit.index, line.start + hit.index + hit[0].length));
          }
        }
      }
      if (headingCount >= 3 && headings.length) {
        candidates.push(...headings);
        headingGroups.push(headings);
      }
    }
    return { candidates, headingGroups };
  }
  function auditAiTells(text, locale = "auto", expanded = false, register2 = "general", options) {
    const preset = registerPresets[register2];
    const diff2 = isUnifiedDiff(text);
    const protectedText = options && protectedEditorialProse(text, { regional: !!options.language && options.language !== "en" });
    if (protectedText && diff2) {
      protectedText.notes.add("protected");
      protectedText.prose = [];
    }
    const detected = options?.language === "auto" ? detectLanguage(diff2 ? text : protectedText ? protectedText.prose.map((part) => part.text).join(" ") : text) : options?.language;
    const native = detected && detected !== "en" ? detected : null;
    const hardOnly = options?.intensity === "hard";
    const contextual2 = !!options && (!options.language || !!options.mode || native === "zh");
    const prose = protectedText && (native || contextual2) ? protectedText.prose : editorialProse(text, register2);
    const technical = isTechnicalRegister(register2);
    const invisible2 = contextual2 || native || technical || diff2 ? prose.flatMap((part) => invisibleMatches(part.text).map((match) => ({
      ...match,
      start: match.start + part.start,
      end: match.end + part.start
    }))) : invisibleMatches(text);
    const matches = [...invisible2];
    const { candidates: structural, headingGroups } = !hardOnly && (technical || diff2) ? codeReviewCues(text, diff2) : { candidates: [], headingGroups: [] };
    const legacy = locale === "auto" ? legacyLanguage(diff2 ? text : prose.map((part) => part.text).join(" ")) : locale;
    const language = detected ?? legacy;
    const ruleLocale = detected === "zh" ? "zh" : detected === "en" && options?.language !== "auto" ? "en" : detected ? "auto" : locale;
    const voiceSource = !diff2 && (language === "en" || language === "zh") ? protectedText ?? protectedEditorialProse(text) : null;
    if (voiceSource && !hardOnly && register2 !== "fiction") {
      for (const frame of editorialFrames(text, voiceSource.prose, language === "zh", technical)) {
        const cue = structuralMatch(frame.ruleId, frame.start, frame.end);
        if (frame.suggestion) cue.suggestion = frame.suggestion;
        structural.push(cue);
      }
      for (const { ruleId, start, end } of voiceCues(text, voiceSource.prose, language === "zh")) {
        const cue = structuralMatch(ruleId, start, end);
        if (language === "zh") cue.suggestion = structureById[ruleId].guidanceZh ?? cue.suggestion;
        structural.push(cue);
      }
    }
    const precision = !hardOnly && protectedText && contextual2 && (language === "en" || language === "zh") && inspectEditorialStructure(text, prose, protectedText.notes, ruleLocale, language, register2, options);
    if (precision) {
      if (!diff2) {
        let current = 0;
        const protectedCandidates = [...structural].sort((a, b) => a.start - b.start);
        const permitted = new Set(protectedCandidates.filter((cue) => {
          while (prose[current] && prose[current].start + prose[current].text.length <= cue.start) current++;
          const range = prose[current];
          return range && cue.start >= range.start && cue.end <= range.start + range.text.length;
        }));
        structural.splice(0, structural.length, ...structural.filter((cue) => permitted.has(cue)));
      }
      structural.push(...precision.structural.map(({ ruleId, start, end }) => structuralMatch(ruleId, start, end)));
      matches.push(...precision.punctuation.filter((point) => !native || point.label !== "中文正文半角标点").map((point) => ({ category: "punctuation", ...point })));
    }
    const chineseDashes = [];
    const inChinese = chinesePunctuationContext(text, ruleLocale);
    const profile = native ?? (language === "zh" ? "zh" : null);
    const cadence = profile ? nativeCadence(text, prose, profile) : null;
    for (const part of prose) {
      const lexical = native && !hardOnly && register2 !== "fiction" ? nativeLexical(part.text, part.start, native, technical) : [];
      matches.push(...lexical);
      if (native && !hardOnly && register2 !== "fiction") {
        structural.push(...nativeShape(part.text, part.start, native, technical).filter((cue) => preset[structureById[cue.ruleId].weight]).map((cue) => structuralMatch(cue.ruleId, cue.start, cue.end)));
      }
      if (native === "zh" || native === "ja") {
        const label = native === "zh" ? "正文半角标点" : "本文中の半角記号";
        const cjk2 = /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
        for (const hit of part.text.matchAll(/[,;:!?]/gu)) {
          const before = part.text.slice(Math.max(0, hit.index - 4), hit.index).trimEnd();
          const after = part.text.slice(hit.index + 1, hit.index + 5).trimStart();
          if (!cjk2.test([...before].at(-1) ?? "") || !cjk2.test(after) && (!/[!?]/u.test(hit[0]) || after && !/^[\r\n]/u.test(after))) continue;
          matches.push({
            category: "punctuation",
            ruleId: `native-${native}-width`,
            start: part.start + hit.index,
            end: part.start + hit.index + 1,
            label,
            replacement: native === "ja" && hit[0] === "," ? "、" : String.fromCharCode(hit[0].charCodeAt(0) + 65248),
            reason: native === "zh" ? "中文正文中混用了半角标点。" : "和文の中に半角の句読点が混じっています。",
            suggestion: native === "zh" ? "统一中文排版时，把这处标点改成全角。" : "和文の組版に合わせて、全角の記号にそろえましょう。"
          });
        }
      }
      if (native && native !== "zh" || hardOnly) continue;
      for (const rule2 of expanded ? editorialRules.expandedLexical : editorialRules.lexical) {
        if (ruleLocale === "zh" && rule2.category !== "chinese" || ruleLocale === "en" && rule2.category === "chinese") continue;
        let current = 0;
        for (const hit of part.text.matchAll(rule2.pattern)) {
          const start = part.start + hit.index;
          if (technical && exactTerms.test(part.text.slice(hit.index, hit.index + 40))) continue;
          const plain = hit[0].toLowerCase().replaceAll("’", "'").replace(/\s+/g, " ");
          if (/^(?:说实话|說實話|我觉得|我猜|i think|probably|honestly)$/i.test(plain)) continue;
          if (contextual2 && (skipEditorialLexical(plain) || register2 === "fiction")) continue;
          if (native === "zh" && technical && exemptTechnicalChinese.test(plain)) continue;
          while (lexical[current] && lexical[current].end <= start) current++;
          if (lexical[current] && lexical[current].start < start + hit[0].length) continue;
          const alternative = simpleReplacements.get(plain);
          const replacement = alternative && /^[A-Z]/.test(hit[0]) ? alternative[0].toUpperCase() + alternative.slice(1) : alternative;
          matches.push({
            category: rule2.category,
            ruleId: rule2.id,
            start,
            end: start + hit[0].length,
            label: hit[0],
            reason: rule2.reason,
            suggestion: replacement ? `Try “${replacement}” if it fits the context.` : rule2.suggestion,
            replacement
          });
        }
      }
      for (const rule2 of editorialRules.structural) {
        if (contextual2 && (contextualLegacyRules.has(rule2.id) || register2 === "fiction")) continue;
        if (native === "zh" && (rule2.id === "zh-escalation" || rule2.id === "bold-label" || rule2.id === "bold-list-density")) continue;
        if (!("pattern" in rule2) || !preset[rule2.weight] || "locale" in rule2 && ruleLocale !== "auto" && rule2.locale !== ruleLocale) continue;
        if ("registers" in rule2 && !rule2.registers.includes(register2)) continue;
        for (const hit of part.text.matchAll(rule2.pattern)) {
          if (rule2.id === "zh-engagement" && text.slice(part.start + hit.index + hit[0].length).trim()) continue;
          if ((rule2.id === "bold-label" || rule2.id === "bold-list-density") && part.start + hit.index > 0 && text[part.start + hit.index - 1] !== "\n") continue;
          const leading = hit[0].length - hit[0].trimStart().length;
          const start = part.start + hit.index + leading;
          structural.push(structuralMatch(rule2.id, start, part.start + hit.index + hit[0].trimEnd().length));
        }
      }
      let chineseDashEnd = -1;
      for (const hit of part.text.matchAll(/[—–“”‘’…]/g)) {
        const start = part.start + hit.index;
        if (start < chineseDashEnd) continue;
        if (inChinese(start)) {
          if (/[“”‘’]/.test(hit[0])) continue;
          if (hit[0] === "—" && part.text[hit.index + 1] === "—") {
            chineseDashEnd = start + 2;
            if (native === "zh" && /^[ \t]*$/u.test(text.slice(text.lastIndexOf("\n", start - 1) + 1, start))) continue;
            chineseDashes.push({
              category: "punctuation",
              start,
              end: chineseDashEnd,
              label: "中文破折号",
              reason: "这一段频繁使用破折号打断句子。",
              suggestion: "只保留有助于理解的停顿，其他地方可改写句子。"
            });
            continue;
          }
        }
        if (native === "zh") continue;
        if (contextual2) {
          if (hit[0] === "—") chineseDashes.push({
            category: "punctuation",
            start,
            end: start + 1,
            label: "Em dash",
            reason: "Repeated dash interruptions can give prose a predictable rhythm.",
            suggestion: "Keep dashes that serve the writer’s cadence."
          });
          continue;
        }
        if (technical && hit[0] === "–" && /\d/.test(text[start - 1] ?? "") && /\d/.test(text[start + 1] ?? "")) continue;
        const dash = /[—–]/.test(hit[0]);
        matches.push({
          category: "punctuation",
          start,
          end: start + 1,
          label: dash ? hit[0] === "—" ? "Em dash" : "En dash" : "Smart punctuation",
          reason: dash ? "Repeated dash interruptions can give prose a predictable rhythm." : "Rich-text punctuation can survive a paste into a plain-text editor.",
          suggestion: dash ? "Try a comma, parentheses, or two sentences if the break is doing too much work." : "Use the plain-text form if your editor requires it.",
          replacement: dash ? void 0 : straightenQuotes(hit[0]).replace("…", "...")
        });
      }
    }
    const lengths = cadence?.lengths ?? prose.flatMap((part) => editorialSentences(part.text, part.start)).map((sentence) => ({ ...sentence, words: wordCount(sentence.text, language === "zh" ? "zh" : "en") })).filter((sentence) => sentence.words > 0);
    const words = lengths.reduce((sum, sentence) => sum + sentence.words, 0);
    const mean = words / Math.max(1, lengths.length);
    const variance = cadence ? cadence.variance : lengths.length < 2 ? null : lengths.reduce((sum, sentence) => sum + (sentence.words - mean) ** 2, 0) / lengths.length;
    const uniform = cadence?.uniform ?? (lengths.length >= 3 && variance !== null && variance <= 2);
    if (profile === "zh" && cadence?.metrics.status === "insufficient_length") {
      for (let i = structural.length - 1; i >= 0; i--) {
        if (structureById[structural[i].ruleId].weight === "cadence" && structural[i].ruleId !== "native-zh-bold") structural.splice(i, 1);
      }
    }
    const owners = scoringOwners(text.length, structural);
    if (headingGroups.length) {
      const accepted = new Set(owners.accepted);
      for (const headings of headingGroups) {
        for (const heading of headings.filter((match) => accepted.has(match)).slice(1)) {
          heading.coveredBy = "decorative-emoji-headings";
        }
      }
    }
    for (const match of matches) {
      if (match.category === "invisible") continue;
      const owner = owners.covering(match);
      if (owner) match.coveredBy = owner;
    }
    const dashes = matches.filter((match) => match.label === "Em dash");
    const emDashCount = dashes.length + chineseDashes.length;
    const emDashesPer100Words = words ? emDashCount * 100 / words : 0;
    const eligibleDashes = dashes.filter((match) => !match.coveredBy);
    if (words && eligibleDashes.length >= 3 && eligibleDashes.length * 100 / words >= 3) {
      const first = eligibleDashes[0];
      owners.accepted.push(structuralMatch("dense-dashes", first.start, first.end));
      for (const dash of eligibleDashes) dash.coveredBy = "dense-dashes";
    }
    const unclaimedChineseDashes = chineseDashes.filter((dash) => !owners.covering(dash));
    if ((!contextual2 || native === "zh") && unclaimedChineseDashes.length >= 3) {
      const hanCount2 = prose.reduce((sum, part) => sum + (part.text.match(new RegExp("\\p{Script=Han}", "gu"))?.length ?? 0), 0);
      if ((native ? preset.cadence && !technical : true) && unclaimedChineseDashes.length * 100 >= 3 * (hanCount2 || words)) {
        const first = unclaimedChineseDashes[0];
        owners.accepted.push(structuralMatch("zh-dense-dashes", first.start, first.end));
        for (const dash of unclaimedChineseDashes) dash.coveredBy = "zh-dense-dashes";
        matches.push(...unclaimedChineseDashes);
      }
    }
    const scored = matches.filter((match) => !match.coveredBy);
    const count = (category) => scored.filter((match) => match.category === category).length;
    const transitions2 = count("transition");
    const vocabulary2 = count("vocabulary") + count("chinese");
    const clichés = transitions2 + vocabulary2;
    const punctuation = matches.filter((match) => match.category === "punctuation").length;
    const requiredCleanup = invisible2.filter((match) => match.replacement !== void 0).length;
    const structurePoints = (key) => preset[structureById[key].weight];
    const recurring = !hardOnly && register2 !== "fiction" && clichés + owners.accepted.filter(
      (cue) => !cue.coveredBy && structureById[cue.ruleId].weight !== "cadence"
    ).length >= 2;
    const proof = voiceSource && voiceProof(voiceSource.prose, voiceSource.quotes, voiceSource.artifacts, language === "zh", recurring);
    const firstPersonNote = lengths.length < 6 && !!proof?.personalStanceCount && proof.anchorCount >= 2;
    const repeated = profile === "zh" && (cadence?.metrics.bigrams?.repetitionRate ?? 0) > 0.78 && (cadence?.metrics.trigrams?.repetitionRate ?? 0) > 0.7;
    if (!hardOnly && (uniform && !firstPersonNote || repeated) && (!contextual2 || profile) && (!profile || preset.cadence)) {
      const conflicts = matches.concat(owners.accepted).sort((a, b) => a.start - b.start);
      let cursor = 0;
      const sentence = lengths.find(({ start, text: value }) => {
        while (cursor < conflicts.length && conflicts[cursor].end <= start) cursor++;
        return !conflicts[cursor] || conflicts[cursor].start >= start + value.length;
      });
      if (sentence) {
        const cue = structuralMatch(repeated ? "native-zh-ngram" : "uniform-rhythm", sentence.start, sentence.start + sentence.text.trimEnd().length);
        if (profile && !repeated) {
          cue.label = { zh: "句长接近", ja: "文の長さの偏り", es: "Longitud de frase uniforme", fr: "Longueur des phrases uniforme", de: "Gleich lange Sätze" }[profile];
          cue.reason = nativeCopy[profile].rhythm;
          cue.suggestion = nativeCopy[profile].revise;
        }
        owners.accepted.push(cue);
      }
    }
    const density = voiceSource && proof && !hardOnly && register2 !== "fiction" ? densityCues(text, voiceSource.prose, proof.anchors, language === "zh") : [];
    const densityCount = new Set(density.map((hit) => hit.ruleId)).size;
    const densityMatches = density.map(({ start, end, ruleId, size }) => {
      const cue = structuralMatch(ruleId, start, end);
      const dry = ruleId === "evidence-desert";
      cue.matchedText = excerpt(text.slice(start, end));
      if (language === "zh") {
        cue.label = dry ? "长段缺少实据" : "重复铺陈";
        cue.reason = dry ? `连续 ${size} 字缺少具体数据或案例。` : "多句话反复表达同一个意思。";
        cue.suggestion = cue.reason + structureById[ruleId].guidanceZh;
      } else if (dry) cue.suggestion = `${size} words without a concrete reference. ${cue.suggestion}`;
      return cue;
    });
    const scoredStructure = owners.accepted.filter((match) => !match.coveredBy);
    const structuralWeight = scoredStructure.reduce((sum, match) => sum + structurePoints(match.ruleId), densityCount * preset.structure);
    const structuralByWeight = (key) => scoredStructure.reduce((sum, match) => sum + (structureById[match.ruleId].weight === key ? structurePoints(match.ruleId) : 0), 0);
    const weights = {
      invisible: Math.min(25, 5 * requiredCleanup),
      clichés: Math.min(40, clichés * preset.lexical),
      punctuation: Math.min(15, count("punctuation") + (words ? Math.round(eligibleDashes.filter((match) => !match.coveredBy).length * 100 / words) : 0)),
      structure: Math.min(20, structuralWeight)
    };
    const naturalness = summarizeNaturalness({
      directness: transitions2 * preset.lexical * 3 + structuralByWeight("setup") * 4,
      rhythm: structuralByWeight("cadence") * 4 + (!hardOnly && !contextual2 && !profile && !firstPersonNote && uniform && !owners.accepted.some((match) => match.ruleId === "uniform-rhythm") ? preset.cadence * 4 : 0),
      specificity: densityCount * 12 + vocabulary2 * preset.lexical * 3 + (recurring && proof?.nudge ? 15 : 0),
      structure: (structuralByWeight("structure") + structuralByWeight("steps") + structuralByWeight("engagement")) * 4,
      cleanliness: requiredCleanup * 10 + weights.punctuation * 4
    }, words > 0 || diff2 && scoredStructure.length > 0);
    return {
      score: Object.values(weights).reduce((sum, points) => sum + points, 0),
      weights,
      scoreMeaning: "Rule-based surface tells and copy artifacts. The score does not estimate AI authorship.",
      offsetUnits: "start/end: UTF-16 code units (zero-based, end exclusive). byteOffset: UTF-8 bytes (zero-based). line: one-based.",
      locale,
      language,
      register: register2,
      naturalness,
      matches: addOffsets(text, matches.concat(owners.accepted, densityMatches)),
      counts: { invisible: invisible2.length, clichés, punctuation, emDashes: emDashCount, structural: scoredStructure.length + densityMatches.length },
      rhythm: { sentenceCount: lengths.length, sentenceLengths: lengths.map((sentence) => sentence.words), variance, uniform },
      emDashesPer100Words,
      words,
      ...proof ? { voiceProof: proof } : {},
      ...cadence ? { nativeCadence: cadence.metrics } : {},
      ...precision ? {
        mode: options?.mode ?? "safe",
        zhVariant: precision.zhVariant,
        preservedNotes: precision.preservedNotes,
        authorGaps: addOffsets(text, precision.authorGaps.map((gap) => ({
          category: "structural",
          label: "Author detail needed",
          reason: gap.prompt,
          suggestion: gap.prompt,
          ...gap
        }))).map(({ start, end, byteOffset, line, text: text2, suggestion }) => ({ start, end, byteOffset, line, text: text2, prompt: suggestion }))
      } : {}
    };
  }
  var straightenQuotes = (text) => text.replace(quotePattern, (char) => /[“”]/.test(char) ? '"' : "'");

  // ../web/src/lib/style-guide.ts
  function styleMatches(text, rules2, caseSensitive = false) {
    if (!rules2.length) return [];
    const prose = segment(text).filter((part) => !part.excluded);
    return addOffsets(text, rules2.flatMap((rule2) => {
      const literal2 = rule2.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const left = /^[\p{Script=Latin}\p{N}_]/u.test(rule2.find) ? "(?<![\\p{L}\\p{N}_])" : "";
      const right = /[\p{Script=Latin}\p{N}_]$/u.test(rule2.find) ? "(?![\\p{L}\\p{N}_])" : "";
      const pattern = new RegExp(left + literal2 + right, caseSensitive ? "gu" : "giu");
      return prose.flatMap((part) => [...part.text.matchAll(pattern)].map((hit) => ({
        category: "custom",
        start: part.start + hit.index,
        end: part.start + hit.index + hit[0].length,
        label: rule2.find,
        reason: rule2.note || "Matches a custom style rule.",
        suggestion: rule2.replace === void 0 ? "Review in context." : "Apply your preferred wording.",
        replacement: rule2.replace
      })));
    }));
  }

  // ../web/src/lib/rewrite-engine.ts
  var isCliché = (tell) => ["vocabulary", "transition", "chinese"].includes(tell.category);
  function auditWriting(text, locale = "auto", rules2 = [], register2 = "general", options) {
    const audit = auditAiTells(text, locale, true, register2, options);
    const shells = audit.matches.filter((match) => match.category === "structural" && !match.matchedText && match.ruleId !== "uniform-rhythm");
    const prose = rules2.length && options?.language && audit.language !== "en" ? protectedEditorialProse(text, { regional: true }).prose : rules2.length && (register2 === "technical" || isUnifiedDiff(text)) ? editorialProse(text, register2) : null;
    let partIndex = 0;
    let shellIndex = 0;
    const custom = styleMatches(text, rules2).filter((match) => {
      if (!prose) return true;
      while (partIndex < prose.length && prose[partIndex].start + prose[partIndex].text.length <= match.start) partIndex++;
      const part = prose[partIndex];
      return part && match.start >= part.start && match.end <= part.start + part.text.length;
    }).map((match) => {
      while (shellIndex < shells.length && shells[shellIndex].end <= match.start) shellIndex++;
      const shell = shells[shellIndex];
      return shell && shell.start < match.end ? { ...match, coveredBy: shell.ruleId } : match;
    });
    let ruleIndex = 0;
    const builtIn = audit.matches.filter((tell) => {
      if (!isCliché(tell)) return true;
      while (ruleIndex < custom.length && custom[ruleIndex].end <= tell.start) ruleIndex++;
      return !custom[ruleIndex] || custom[ruleIndex].start >= tell.end;
    });
    const unclaimedCustom = custom.filter((match) => !match.coveredBy);
    const clichés = builtIn.filter((tell) => isCliché(tell) && !tell.coveredBy).length + unclaimedCustom.length;
    const weights = { ...audit.weights, clichés: Math.min(40, clichés * registerPresets[register2].lexical) };
    return {
      ...audit,
      weights,
      score: Object.values(weights).reduce((sum, points) => sum + points, 0),
      counts: { ...audit.counts, clichés, custom: custom.length },
      matches: [...custom, ...builtIn].sort((a, b) => a.start - b.start)
    };
  }

  // src/popup.ts
  var register = "general";
  var editorialAudit = auditWriting("");
  var example = `# A quick update

In today's fast-paced digital world, it's important to note that this is not just software, but a new way of thinking. Let's dive into the details.

值得注意的是，这不仅提高了效率，更改变了团队协作的方式。随着人工智能的不断发展，内容创作正在被重塑。

Visit [our guide](https://example.com/guide?utm_source=chatgpt.com&id=42) for more.​  

【†source】`;
  var esc = (s) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  var categoryNames = { format: "复制与格式残留", typography: "排版与字符", pattern: "模板化表达", link: "链接隐私" };
  var original = "";
  var ignored = /* @__PURE__ */ new Set();
  var analysis = analyze("");
  var opts = { ...defaultOptions };
  var result = "";
  var preview = false;
  var selected = /* @__PURE__ */ new Set();
  var stale = false;
  var showHighlights = true;
  var app = document.querySelector("#app");
  function renderHighlighted() {
    const previewEl = document.querySelector("#sourcePreview");
    if (!previewEl) return;
    const findings = analysis.findings.filter((f) => !f.ignored && f.ruleId !== "CHAR01" && (selected.size === 0 || selected.has(f.category)));
    let pos = 0, html = "";
    for (const f of [...findings].sort((a, b) => a.start - b.start)) {
      if (f.start < pos) continue;
      html += esc(original.slice(pos, f.start)) + `<mark class="${f.category} ${f.cleanable ? "solid" : "dashed"}" data-finding="${f.id}">${esc(original.slice(f.start, f.end))}</mark>`;
      pos = f.end;
    }
    previewEl.innerHTML = html + esc(original.slice(pos));
  }
  function chips() {
    return Object.keys(categoryNames).map((k) => {
      const n = analysis.findings.filter((f) => f.category === k && !f.ignored).length;
      return `<button class="chip ${k} ${n ? "" : "empty"} ${selected.has(k) ? "selected" : ""}" data-chip="${k}" ${n ? "" : "disabled"}><i></i>${categoryNames[k]} <b>${n}</b></button>`;
    }).join("");
  }
  function findingCard(f) {
    return `<article class="finding ${f.category}" data-find="${f.id}"><div><span class="pill">${f.cleanable ? "可清理" : "需复核"}</span><strong>${esc(f.label)}</strong> <code>${esc(f.text)}</code></div><p>${esc(f.why)}</p><div class="finding-actions"><button data-ignore="${f.id}">${f.ignored ? "已忽略" : "忽略此项"}</button><button data-locate="${f.id}">定位</button></div></article>`;
  }
  function diff() {
    if (!result) return '<p class="muted">选择清理项后，先在这里查看改动。</p>';
    const same = result === original;
    return same ? '<p class="muted">当前选项没有产生可应用的改动。</p>' : `<div class="diff"><del>${esc(original)}</del><ins>${esc(result)}</ins></div>`;
  }
  function editorialPanel() {
    const structural = editorialAudit.matches.filter((match) => match.category === "structural");
    return `<article class="pane" aria-label="自然文风诊断"><div class="pane-head"><h2>自然文风诊断</h2>
    <label>体裁 <select id="editorialRegister">${registers.map((value) => `<option value="${value}" ${value === register ? "selected" : ""}>${esc(registerPresets[value].label)}</option>`).join("")}</select></label></div>
    <p class="hint">${stale ? "重新体检后查看当前稿件结果。" : `写作线索 ${editorialAudit.score}/100 · 套话 ${editorialAudit.counts.clichés} · 结构骨架 ${structural.length}`}</p>
    ${stale ? "" : `<ul class="editorial-dimensions">${editorialAudit.naturalness.map((item) => `<li>${item.zh} <b>${item.score ?? "—"}</b></li>`).join("")}</ul>
    ${editorialAudit.voiceProof?.nudge ? `<p class="hint">${esc(editorialAudit.voiceProof.nudge)}</p>` : ""}
    ${structural.length ? `<details><summary>查看结构骨架线索</summary><ul>${structural.slice(0, 30).map((match) => `<li><strong>${esc(match.label)}</strong> · 第 ${match.line} 行 <code>${esc(match.matchedText ?? match.text)}</code><br/>${esc(match.suggestion)}</li>`).join("")}</ul></details>` : ""}`}
    </article>`;
  }
  function render() {
    const has = !!original.trim(), active = analysis.findings.filter((f) => !f.ignored), nohits = has && !active.length && !editorialAudit.matches.length;
    const formattedDensity = analysis.density === null ? "短文本仅显示次数" : `${analysis.density} 处 / 千可见字符`;
    const hadFocus = document.activeElement?.id === "editor", caret = hadFocus ? document.activeElement.selectionStart : 0;
    app.innerHTML = `<header><span class="brand"><span>◇</span> NoAITell</span><div class="taglines"><b>Spot AI writing patterns. Keep your meaning.</b><span>检查并清理 AI 文本中的格式残留与模板化表达</span></div><div class="local" title="文本不出本机">⌾ 本地运行 · 不上传</div></header>
<section class="summary"><div><small>句式命中密度</small><strong>${has ? formattedDensity : "—"}</strong></div><div><small>格式命中</small><strong>${has ? analysis.formatHits : "—"}</strong></div><div><small>待复核</small><strong>${has ? analysis.reviewCount : "—"}</strong></div><p>数值不代表 AI 生成概率。隐形字符：${has ? analysis.invisibleCount : "—"} 处</p></section>
<nav class="chips">${chips()}</nav>${stale ? '<div class="stale">文本已修改，结果可能过期 <button id="rescan">重新体检</button></div>' : ""}
<article class="pane"><div class="pane-head"><h2>原文 · 检测</h2><button id="example">试个示例</button><label><input id="hide" type="checkbox" ${showHighlights ? "" : "checked"}/> 隐藏高亮</label></div><textarea id="editor" placeholder="粘贴或输入文本，在本地开始检查…">${esc(original)}</textarea>${showHighlights && has ? '<div class="preview-label">检测预览（不影响编辑；隐形字符只计入统计，不做内联高亮）</div><div id="sourcePreview" class="source-preview"></div>' : ""}${!has ? '<div class="empty-state">粘贴一段文字开始检查，或 <button id="example2">试个示例</button></div>' : ""}</article>
${has ? editorialPanel() : ""}
<article class="pane"><div class="pane-head"><h2>清理选项</h2><div class="view-toggle"><button data-view="result" class="${preview ? "" : "active"}">结果</button><button data-view="diff" class="${preview ? "active" : ""}">Diff</button></div></div><p class="hint">可控、可撤销；句式与引用仅提示，不会改写。</p><div class="options">${[["invisible", "去隐形字符"], ["markdown", "清理 Markdown 残留"], ["typography", "统一英文标点"], ["tracking", "去链接跟踪参数"], ["whitespace", "合并多余空白"], ["homoglyph", "修正同形字"]].map(([k, n]) => `<label><input type="checkbox" data-option="${k}" ${opts[k] ? "checked" : ""}/> ${n}</label>`).join("")}</div><div class="mode"><button data-mode="plain" class="${opts.plainText ? "active" : ""}">纯文本发布</button><button data-mode="markdown" class="${!opts.plainText ? "active" : ""}">保留 Markdown</button></div></article>
<section class="actions"><button id="clean" class="primary" ${has ? "" : "disabled"}>清理所选项</button><button id="high" ${has ? "" : "disabled"}>仅清理高置信项</button>${result ? `<button id="copy">复制结果</button><button id="restore">恢复原文</button>` : ""}<span class="count">${result ? `已处理 ${clean(original, opts).processed} 项 · 剩余待复核 ${clean(original, opts).remaining} 项` : ""}</span></section>
<article class="pane"><div class="pane-head"><h2>结果 · 改动对照</h2></div><div class="result-body ${preview ? "diff-view" : ""}">${preview ? diff() : result ? "<pre>" + esc(result) + "</pre>" : nohits ? '<div class="nohits">未发现当前规则覆盖的问题<br/><small>基于当前规则与统计特征，不构成「真人证明」。</small></div>' : '<p class="muted">清理结果会显示在这里，原文永不被覆盖。</p>'}</div></article>
<article class="pane"><div class="pane-head"><h2>检测详情 <small>${active.length} 项</small></h2></div><div class="findings">${active.length ? active.map(findingCard).join("") : '<p class="muted">扫描结果会逐项显示在这里。</p>'}</div></article>
<footer class="privacy">检测与清理全部在本机完成，文本不会离开设备；不判断文本由谁写成，不构成「真人证明」。</footer>`;
    if (hadFocus) {
      const e = document.querySelector("#editor");
      e?.focus();
      e?.setSelectionRange(caret, caret);
    }
    renderHighlighted();
    bind();
  }
  function scan() {
    analysis = analyze(original, ignored);
    editorialAudit = auditWriting(original, "auto", [], register, { language: "auto" });
    stale = false;
    render();
  }
  function doClean(high = false) {
    const copy2 = { ...opts };
    if (high) {
      copy2.typography = false;
      copy2.homoglyph = true;
    }
    result = clean(original, copy2).text;
    preview = true;
    render();
  }
  function bind() {
    document.querySelector("#editorialRegister")?.addEventListener("change", (event) => {
      const value = event.currentTarget.value;
      if (!isRegister(value)) return;
      register = value;
      scan();
      document.querySelector("#editorialRegister")?.focus();
    });
    const editor = document.querySelector("#editor");
    editor?.addEventListener("input", () => {
      original = editor.value;
      if (result || analysis.findings.length || editorialAudit.matches.length) {
        stale = true;
        render();
      } else scan();
    });
    document.querySelector("#example")?.addEventListener("click", () => {
      original = example;
      ignored.clear();
      scan();
    });
    document.querySelector("#example2")?.addEventListener("click", () => {
      original = example;
      scan();
    });
    document.querySelector("#rescan")?.addEventListener("click", scan);
    document.querySelector("#hide")?.addEventListener("change", (e) => {
      showHighlights = !e.target.checked;
      render();
    });
    document.querySelectorAll("[data-chip]").forEach((b) => b.onclick = () => {
      const c = b.dataset.chip;
      selected.has(c) ? selected.delete(c) : selected.add(c);
      render();
    });
    document.querySelectorAll("[data-option]").forEach((i) => i.onchange = () => {
      opts[i.dataset.option] = i.checked;
      render();
    });
    document.querySelectorAll("[data-mode]").forEach((b) => b.onclick = () => {
      opts.plainText = b.dataset.mode === "plain";
      render();
    });
    document.querySelector("#clean")?.addEventListener("click", () => doClean());
    document.querySelector("#high")?.addEventListener("click", () => doClean(true));
    document.querySelector("#copy")?.addEventListener("click", () => navigator.clipboard?.writeText(result));
    document.querySelector("#restore")?.addEventListener("click", () => {
      result = "";
      preview = false;
      render();
    });
    document.querySelectorAll("[data-view]").forEach((b) => b.onclick = () => {
      preview = b.dataset.view === "diff";
      render();
    });
    document.querySelectorAll("[data-ignore]").forEach((b) => b.onclick = () => {
      ignored.add(b.dataset.ignore);
      scan();
    });
    document.querySelectorAll("[data-locate]").forEach((b) => b.onclick = () => {
      const f = analysis.findings.find((x) => x.id === b.dataset.locate);
      if (f) {
        const e = document.querySelector("#editor");
        e?.focus();
        e?.setSelectionRange(f.start, f.end);
      }
    });
  }
  render();
})();
