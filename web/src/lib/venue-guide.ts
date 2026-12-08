export const venues = ['release-notes', 'pr-review', 'postmortem', 'tech-article', 'editorial', 'fiction', 'social'] as const;
export const venueLocales = ['en', 'zh-Hans', 'zh-Hant'] as const;
export type Venue = typeof venues[number];
export type VenueLocale = typeof venueLocales[number];

type Guide = [opening: string, traps: string[], keep: string[], checks: string[]];
const guides: Record<Venue, Guide> = {
  'release-notes': [
    'Open with what users can now do or what changed for them.',
    ['A version announcement before its impact', 'Quality superlatives without a scoped change', 'A migration warning buried under feature bullets'],
    ['Version and platform scope', 'Breaking changes and migration steps', 'Exact feature names and rollout caveats'],
    ['Is the user impact in the first sentence?', 'Can affected users identify their version or platform?', 'Are required actions visible?'],
  ],
  'pr-review': [
    'Give the direct answer or finding, then cite the relevant file:line.',
    ['Generic praise before a blocking issue', 'A checklist that repeats the diff', 'A broad quality claim with no test evidence'],
    ['Exact paths, line references and code', 'Expected versus actual behavior', 'Blocking severity and unverified test scope'],
    ['Can the author navigate directly to the finding?', 'Does it name a concrete consequence?', 'Is the suggested change proportional to the issue?'],
  ],
  postmortem: [
    'State the affected service, time window, and observed impact.',
    ['A chronology that omits timestamps', 'A single confident cause asserted before evidence', 'Follow-ups with no owner or verification'],
    ['Timestamps and time zones', 'Known unknowns and competing explanations', 'Mitigation order, owners and commitments'],
    ['Can readers reconstruct the incident?', 'Is each causal claim tied to evidence?', 'Can the follow-up owner verify completion?'],
  ],
  'tech-article': [
    'Start with the real problem and the failed path that made the solution necessary.',
    ['A generic industry backdrop', 'A walkthrough with no constraints or versions', 'A conclusion that claims portability without testing'],
    ['Commands and output', 'Error messages and failed attempts', 'Version, environment and reproducibility details'],
    ['Can readers recognize the problem?', 'Does each step have its prerequisites?', 'Are portability claims scoped to tested systems?'],
  ],
  editorial: [
    'Open with the observation or argument that gives the piece its point of view.',
    ['A universal claim before the evidence', 'Repeated contrast frames across paragraphs', 'A moral that simply restates the argument'],
    ['Voice and point of view', 'Evidence and attribution', 'Meaningful questions and counterarguments'],
    ['Is the central claim clear?', 'Does each paragraph develop it?', 'Does the ending supply an implication or leave a deliberate question?'],
  ],
  fiction: [
    'Enter a scene in motion through a character’s action, perception, or decision.',
    ['A summary of the theme before the scene', 'An explanation immediately after an image', 'A moral appended once the scene has landed'],
    ['Dialogue and speech patterns', 'Purposeful imagery, fragments and repetition', 'Point of view, scene timing and ambiguity'],
    ['Does the scene begin at a moment of change?', 'Does each explanation add something the scene cannot convey?', 'Does the close respect the story’s point of view?'],
  ],
  social: [
    'Lead with a specific observation, example, or question for the intended audience.',
    ['An interchangeable hook', 'Three bullets that restate one point', 'A generic engagement request after the post ends'],
    ['Conversational phrasing', 'Deliberate emphasis and line breaks', 'Attribution, links and genuinely useful questions'],
    ['Does the first line make sense on its own?', 'Does every bullet add information?', 'Is any invitation to respond specific?'],
  ],
};

const chineseGuides: Record<Venue, Guide> = {
  'release-notes': ['先说明用户能做什么，或哪些行为发生了变化。', ['先报版本号，后讲影响', '用形容词替代改动范围', '迁移提醒埋在功能列表里'], ['版本与平台范围', '不兼容变更与迁移步骤', '功能名和发布限制'], ['首句交代用户影响了吗？', '用户能判断自己是否受影响吗？', '必要操作一眼可见吗？']],
  'pr-review': ['先给结论，再标出文件与行号（file:line）。', ['阻塞问题前堆泛泛的赞美', '检查表只复述差异', '质量结论缺少测试依据'], ['路径、行号和代码', '预期与实际行为', '严重程度和未验证范围'], ['作者能直接定位问题吗？', '交代具体后果了吗？', '建议与问题相称吗？']],
  postmortem: ['开头交代受影响服务、时间段和实际影响。', ['时间线漏掉时间戳', '证据之前先定根因', '后续事项没有负责人'], ['时间戳和时区', '未知事项和备选假设', '缓解顺序与承诺'], ['读者能还原时间线吗？', '因果说法有证据吗？', '负责人能验证完成吗？']],
  'tech-article': ['先写实际问题和走不通的路径。', ['先铺泛泛的行业背景', '步骤省略前提和版本', '把单一环境的结果当作普遍结论'], ['命令与输出', '报错和失败尝试', '版本、环境和复现条件'], ['读者能判断是否遇到同一问题吗？', '步骤写明前提了吗？', '结论有明确的测试范围吗？']],
  editorial: ['从支撑作者观点的观察或判断写起。', ['给证据前先下普遍结论', '相邻段落套同一反转', '结尾重复中心论点'], ['作者视角', '证据和出处', '有意义的问题和反方论点'], ['主张清楚吗？', '各段推进论证了吗？', '结尾提出新含义或刻意留白了吗？']],
  fiction: ['从人物的动作、感受或决定切入正在发生的场景。', ['先概括主题才进入场景', '意象刚出现就加解释', '场景结束后补教训'], ['对话和人物口吻', '有意的隐喻、短句和复现', '视角、时序和留白'], ['开头处于变化时刻吗？', '解释补足了场景无法传达的信息吗？', '结尾延续叙述视角吗？']],
  social: ['用读者关心的具体观察、事例或问题开头。', ['可替换到任何主题的开场', '三条清单重复一个意思', '结束后追加泛泛的互动请求'], ['口语用词', '有意的强调和换行', '出处、链接和真问题'], ['首句单独看也有意义吗？', '每项都增加信息吗？', '邀请回应时有具体问题吗？']],
};

const traditionalGuides: Record<Venue, Guide> = {
  'release-notes': ['先說明使用者能做什麼，或哪些行為有變動。', ['先報版本號，後談影響', '用形容詞取代變更範圍', '遷移提醒埋在功能清單裡'], ['版本與平台範圍', '不相容變更與遷移步驟', '功能名稱和發布限制'], ['首句交代使用者會受什麼影響嗎？', '使用者能判斷自己是否受影響嗎？', '必要操作一眼可見嗎？']],
  'pr-review': ['先給結論，再標出檔案與行號（file:line）。', ['在阻塞問題前堆疊泛泛的稱讚', '檢查表只複述差異', '品質結論缺少測試依據'], ['路徑、行號和程式碼', '預期與實際行為', '嚴重程度和未驗證範圍'], ['作者能直接找到問題嗎？', '有交代具體後果嗎？', '建議與問題相稱嗎？']],
  postmortem: ['開頭交代受影響的服務、時間區間和實際影響。', ['時間線漏掉時間戳記', '證據之前先定根因', '後續事項沒有負責人'], ['時間戳記和時區', '未知事項和備選假設', '緩解順序與承諾'], ['讀者能還原時間線嗎？', '因果說法有證據嗎？', '負責人能驗證完成嗎？']],
  'tech-article': ['先寫實際問題和走不通的路徑。', ['先鋪陳泛泛的產業背景', '步驟省略前提和版本', '把單一環境的結果當成通用結論'], ['指令與輸出', '錯誤訊息和失敗的嘗試', '版本、環境和重現條件'], ['讀者能判斷是否遇到相同問題嗎？', '步驟有寫明前提嗎？', '結論有明確的測試範圍嗎？']],
  editorial: ['從支撐作者觀點的觀察或判斷寫起。', ['給證據前先下普遍結論', '相鄰段落套用同一反轉', '結尾重複中心論點'], ['作者視角', '證據和出處', '有意義的問題和反方論點'], ['主張清楚嗎？', '各段有推進論證嗎？', '結尾提出新含義或刻意留白嗎？']],
  fiction: ['從人物的動作、感受或決定切入正在發生的場景。', ['先概括主題才進入場景', '意象剛出現就補解釋', '場景結束後再加教訓'], ['對話和人物口吻', '有意的隱喻、短句和反覆', '視角、時序和留白'], ['開頭處於變化時刻嗎？', '解釋補足了場景無法傳達的資訊嗎？', '結尾延續敘述視角嗎？']],
  social: ['用讀者關心的具體觀察、事例或問題開頭。', ['可套用到任何主題的開場', '三個條列重複同一個意思', '結尾追加籠統的互動邀請'], ['口語用詞', '刻意的強調和換行', '出處、連結和真問題'], ['首句單獨看也有意義嗎？', '每一項都增加資訊嗎？', '邀請回應時有具體問題嗎？']],
};

const localizedGuides = { en: guides, 'zh-Hans': chineseGuides, 'zh-Hant': traditionalGuides };

export function getVenueEditingGuide(venue: Venue, locale: VenueLocale = 'en') {
  const [openingRule, structuralTraps, preservationWhitelist, selfCheckQuestions] = localizedGuides[locale][venue];
  const punctuationAndRegister = locale === 'en'
    ? 'Use punctuation for meaning and emphasis. Keep technical notation and the voice appropriate to this venue.'
    : locale === 'zh-Hant'
      ? '繁體中文以「」為外引號、以『』為內引號。保留原有引文、技術標記和符合文體的語氣。'
      : '简体中文用“”作外引号、用‘’作内引号。保留原有引文、技术标记和符合文体的语气。';
  return { venue, locale, openingRule, structuralTraps, preservationWhitelist, punctuationAndRegister, selfCheckQuestions };
}
