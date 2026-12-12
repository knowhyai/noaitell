export const frameRules = [
  { id: 'zh-manual-list', weight: 'steps', priority: -1, label: '说明书式机械列举',
    reason: '连续几项用同一个开头，读者看不出主次。',
    suggestion: '先说最重要的一项，补一个实际场景，说明为什么优先处理它。操作有先后顺序时保留步骤。' },
  { id: 'zh-couplet', weight: 'structure', priority: -1, label: '工整对偶',
    reason: '对称的句式可能遮住判断的依据。',
    suggestion: '直接写出你的判断，再说清谁会受到什么具体影响。' },
  { id: 'zh-callback', weight: 'engagement', priority: -1, label: '首尾呼应式反问',
    reason: '模板式互动可能让读者等不到你的答案。',
    suggestion: '直接亮明你的结论或下一步打算。需要读者反馈时，问一个具体问题。' },
  { id: 'en-stacked-hook', weight: 'structure', label: 'Stacked one-line hook',
    reason: 'Several short lines build suspense before giving the reader a claim.',
    suggestion: 'Lead with the claim and connect it to the example that changed your mind.' },
] as const;

type Part = { start: number; text: string };
type Frame = { ruleId: typeof frameRules[number]['id'] | 'en-about'; suggestion?: string; start: number; end: number };
const ordinal = /^第([一二三四五六七八九十])([种类个点步])(.+)/u;
const concrete = /\d|`|实测|我觉得|命令|运行|执行|输入|安装|\b(?:npm|git|curl|python|docker)\b/i;
const couplet = /[^，。！？；,\s]{1,16}事小[，,]\s*[^，。！？；,\s]{1,24}事大|表面上.{1,40}?(?:本质上|实际上|实质上).{1,40}|看似.{1,32}?实则.{1,32}|(?:说到底|归根结底)[，,]\s*.{0,32}?从来不是.{1,40}|(?:工具|技术)本身没有对错[，,]\s*关键在于.{1,40}|问题从来不在.{1,40}?而在于.{1,40}/gu;
const closing = /回到(?:开头|最初|最开始)的问题(?:[：:]\s*)?|(?:换成你|如果是你|换作是你)[，,]\s*(?:你?会)?.{1,48}?吗|不妨问自己一个问题|欢迎在评论区(?:聊聊|留言|分享你的看法)/u;

// Keep one highlight per run. Only claim the opening so a later item can
// still own a distinct rhetorical cue. A protected span breaks the run.
function* lists(lines: Part[]): Generator<Frame> {
  for (let i = 0; i < lines.length; i++) {
    const first = ordinal.exec(lines[i].text);
    if (!first || first[1] !== '一') continue;
    let n = 1;
    while (i + n < lines.length) {
      const item = ordinal.exec(lines[i + n].text);
      if (!item || item[1] !== '一二三四五六七八九十'[n] || item[2] !== first[2]) break;
      n++;
    }
    if (n < 2) continue;
    const second = lines[i + 1].text.slice(3);
    if (n === 2 && !(first[3].startsWith('是') && second.startsWith('是')) &&
        (first[3].length < 2 || first[3].slice(0, 2) !== second.slice(0, 2))) continue;
    if (lines.slice(i, i + n).some(line => concrete.test(line.text))) continue;
    const { start, text } = lines[i];
    yield { ruleId: 'zh-manual-list', start, end: start + text.length };
  }
}

export function* editorialFrames(source: string, prose: Part[], zh: boolean, technical: boolean): Generator<Frame> {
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
        yield { ruleId: 'en-about', start, end: start + hit[0].length };
      }
      const hook = /^(?:Read that again|Let that sink in|Here's the truth|The truth\?|The secret\?|Hard truth|Unpopular opinion|Stop scrolling)[.:!?]*[ \t]*\r?\n(?:\s*[A-Za-z’']+(?: +[A-Za-z’']+){0,6}[.!?][ \t]*(?:\r?\n|$)){3,}/im.exec(part.text);
      if (hook) yield { ruleId: 'en-stacked-hook', start: part.start + hook.index, end: part.start + hook.index + hook[0].trimEnd().length };
      continue;
    }
    const lines = [...part.text.matchAll(/[^。！？；!?\r\n]+/gu)].filter(hit => hit[0].trim()).map(hit => ({
      start: part.start + hit.index + hit[0].length - hit[0].trimStart().length, text: hit[0].trim(),
    }));
    if (!technical) yield* lists(lines);
    for (const { start, text } of lines) {
      if (!concrete.test(text)) for (const hit of text.matchAll(couplet)) {
        const suggestion = hit[0].startsWith('看似') ? '指出具体错在哪里，给出读者可以核对的例子。'
          : hit[0].startsWith('表面上') ? '说明判断背后的原因，补上从现象到结论的依据。'
          : undefined;
        yield { ruleId: 'zh-couplet', start: start + hit.index, end: start + hit.index + hit[0].length, suggestion };
      }
      if (callback || start < tail) continue;
      const hit = closing.exec(text);
      if (hit) {
        callback = true;
        yield { ruleId: 'zh-callback', start: start + hit.index, end: start + text.length };
      }
    }
  }
}
