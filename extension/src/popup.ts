// NoAITell Chrome 扩展弹窗。与 web/src/main.ts 复用同一份引擎(web/src/engine)与同一套工作流:
// 粘贴文本 → 按分类高亮命中 → 选择清理选项 → 清理 → 复制结果。
// 行为约束(与网页版一致):句式(pattern)与引用标记只提示、绝不自动改写;
// 不可见字符(CHAR01)只计入统计、不在正文内联高亮;零命中文案必须精确为「未发现当前规则覆盖的问题」。
import { analyze, clean, defaultOptions, type Analysis, type CleanOptions, type Finding } from '../../web/src/engine/index';

import { auditWriting } from '../../web/src/lib/rewrite-engine';
import { isRegister, registerPresets, registers, type Register } from '../../web/src/lib/editorial-rules';

let register: Register = 'general';
let editorialAudit = auditWriting('');
const example=`# A quick update\n\nIn today's fast-paced digital world, it's important to note that this is not just software, but a new way of thinking. Let's dive into the details.\n\n值得注意的是，这不仅提高了效率，更改变了团队协作的方式。随着人工智能的不断发展，内容创作正在被重塑。\n\nVisit [our guide](https://example.com/guide?utm_source=chatgpt.com&id=42) for more.\u200B\u0020\u0020\n\n【†source】`;
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const categoryNames={format:'复制与格式残留',typography:'排版与字符',pattern:'模板化表达',link:'链接隐私'} as const;
let original='', ignored=new Set<string>(), analysis:Analysis=analyze(''), opts:CleanOptions={...defaultOptions}, result='', preview=false, selected=new Set<keyof typeof categoryNames>(), stale=false, showHighlights=true;
const app=document.querySelector<HTMLDivElement>('#app')!;
function renderHighlighted(){ const previewEl=document.querySelector<HTMLDivElement>('#sourcePreview'); if(!previewEl)return; const findings=analysis.findings.filter(f=>!f.ignored&&f.ruleId!=='CHAR01'&&(selected.size===0||selected.has(f.category))); let pos=0,html=''; for(const f of [...findings].sort((a,b)=>a.start-b.start)){ if(f.start<pos)continue; html+=esc(original.slice(pos,f.start))+`<mark class="${f.category} ${f.cleanable?'solid':'dashed'}" data-finding="${f.id}">${esc(original.slice(f.start,f.end))}</mark>`;pos=f.end;} previewEl.innerHTML=html+esc(original.slice(pos)); }
function chips(){ return (Object.keys(categoryNames) as Array<keyof typeof categoryNames>).map(k=>{const n=analysis.findings.filter(f=>f.category===k&&!f.ignored).length;return `<button class="chip ${k} ${n?'':'empty'} ${selected.has(k)?'selected':''}" data-chip="${k}" ${n?'':'disabled'}><i></i>${categoryNames[k]} <b>${n}</b></button>`}).join(''); }
function findingCard(f:Finding){return `<article class="finding ${f.category}" data-find="${f.id}"><div><span class="pill">${f.cleanable?'可清理':'需复核'}</span><strong>${esc(f.label)}</strong> <code>${esc(f.text)}</code></div><p>${esc(f.why)}</p><div class="finding-actions"><button data-ignore="${f.id}">${f.ignored?'已忽略':'忽略此项'}</button><button data-locate="${f.id}">定位</button></div></article>`}
function diff(){ if(!result)return '<p class="muted">选择清理项后，先在这里查看改动。</p>'; const same=result===original; return same?'<p class="muted">当前选项没有产生可应用的改动。</p>':`<div class="diff"><del>${esc(original)}</del><ins>${esc(result)}</ins></div>`; }
function editorialPanel() {
  const structural = editorialAudit.matches.filter(match => match.category === 'structural');
  return `<article class="pane" aria-label="自然文风诊断"><div class="pane-head"><h2>自然文风诊断</h2>
    <label>体裁 <select id="editorialRegister">${registers.map(value => `<option value="${value}" ${value === register ? 'selected' : ''}>${esc(registerPresets[value].label)}</option>`).join('')}</select></label></div>
    <p class="hint">${stale ? '重新体检后查看当前稿件结果。' : `写作线索 ${editorialAudit.score}/100 · 套话 ${editorialAudit.counts.clichés} · 结构骨架 ${structural.length}`}</p>
    ${stale ? '' : `<ul class="editorial-dimensions">${editorialAudit.naturalness.map(item => `<li>${item.zh} <b>${item.score ?? '—'}</b></li>`).join('')}</ul>
    ${editorialAudit.voiceProof?.nudge ? `<p class="hint">${esc(editorialAudit.voiceProof.nudge)}</p>` : ''}
    ${structural.length ? `<details><summary>查看结构骨架线索</summary><ul>${structural.slice(0, 30).map(match => `<li><strong>${esc(match.label)}</strong> · 第 ${match.line} 行 <code>${esc(match.matchedText ?? match.text)}</code><br/>${esc(match.suggestion)}</li>`).join('')}</ul></details>` : ''}`}
    </article>`;
}
function render(){ const has=!!original.trim(), active=analysis.findings.filter(f=>!f.ignored), nohits=has&&!active.length&&!editorialAudit.matches.length; const formattedDensity=analysis.density===null?'短文本仅显示次数':`${analysis.density} 处 / 千可见字符`;
const hadFocus=document.activeElement?.id==='editor', caret=hadFocus?(document.activeElement as HTMLTextAreaElement).selectionStart:0;
app.innerHTML=`<header><span class="brand"><span>◇</span> NoAITell</span><div class="taglines"><b>Spot AI writing patterns. Keep your meaning.</b><span>检查并清理 AI 文本中的格式残留与模板化表达</span></div><div class="local" title="文本不出本机">⌾ 本地运行 · 不上传</div></header>
<section class="summary"><div><small>句式命中密度</small><strong>${has?formattedDensity:'—'}</strong></div><div><small>格式命中</small><strong>${has?analysis.formatHits:'—'}</strong></div><div><small>待复核</small><strong>${has?analysis.reviewCount:'—'}</strong></div><p>数值不代表 AI 生成概率。隐形字符：${has?analysis.invisibleCount:'—'} 处</p></section>
<nav class="chips">${chips()}</nav>${stale?'<div class="stale">文本已修改，结果可能过期 <button id="rescan">重新体检</button></div>':''}
<article class="pane"><div class="pane-head"><h2>原文 · 检测</h2><button id="example">试个示例</button><label><input id="hide" type="checkbox" ${showHighlights?'':'checked'}/> 隐藏高亮</label></div><textarea id="editor" placeholder="粘贴或输入文本，在本地开始检查…">${esc(original)}</textarea>${showHighlights&&has?'<div class="preview-label">检测预览（不影响编辑；隐形字符只计入统计，不做内联高亮）</div><div id="sourcePreview" class="source-preview"></div>':''}${!has?'<div class="empty-state">粘贴一段文字开始检查，或 <button id="example2">试个示例</button></div>':''}</article>
${has ? editorialPanel() : ''}
<article class="pane"><div class="pane-head"><h2>清理选项</h2><div class="view-toggle"><button data-view="result" class="${preview?'':'active'}">结果</button><button data-view="diff" class="${preview?'active':''}">Diff</button></div></div><p class="hint">可控、可撤销；句式与引用仅提示，不会改写。</p><div class="options">${([['invisible','去隐形字符'],['markdown','清理 Markdown 残留'],['typography','统一英文标点'],['tracking','去链接跟踪参数'],['whitespace','合并多余空白'],['homoglyph','修正同形字']] as Array<[keyof CleanOptions,string]>).map(([k,n])=>`<label><input type="checkbox" data-option="${k}" ${opts[k]?'checked':''}/> ${n}</label>`).join('')}</div><div class="mode"><button data-mode="plain" class="${opts.plainText?'active':''}">纯文本发布</button><button data-mode="markdown" class="${!opts.plainText?'active':''}">保留 Markdown</button></div></article>
<section class="actions"><button id="clean" class="primary" ${has?'':'disabled'}>清理所选项</button><button id="high" ${has?'':'disabled'}>仅清理高置信项</button>${result?`<button id="copy">复制结果</button><button id="restore">恢复原文</button>`:''}<span class="count">${result?`已处理 ${clean(original,opts).processed} 项 · 剩余待复核 ${clean(original,opts).remaining} 项`:''}</span></section>
<article class="pane"><div class="pane-head"><h2>结果 · 改动对照</h2></div><div class="result-body ${preview?'diff-view':''}">${preview?diff():result?'<pre>'+esc(result)+'</pre>':nohits?'<div class="nohits">未发现当前规则覆盖的问题<br/><small>基于当前规则与统计特征，不构成「真人证明」。</small></div>':'<p class="muted">清理结果会显示在这里，原文永不被覆盖。</p>'}</div></article>
<article class="pane"><div class="pane-head"><h2>检测详情 <small>${active.length} 项</small></h2></div><div class="findings">${active.length?active.map(findingCard).join(''):'<p class="muted">扫描结果会逐项显示在这里。</p>'}</div></article>
<footer class="privacy">检测与清理全部在本机完成，文本不会离开设备；不判断文本由谁写成，不构成「真人证明」。</footer>`;
if(hadFocus){const e=document.querySelector<HTMLTextAreaElement>('#editor'); e?.focus(); e?.setSelectionRange(caret,caret);}
renderHighlighted(); bind(); }
function scan(){analysis=analyze(original,ignored);editorialAudit=auditWriting(original,'auto',[],register,{language:'auto'});stale=false;render();}
function doClean(high=false){const copy={...opts};if(high){copy.typography=false;copy.homoglyph=true;}result=clean(original,copy).text;preview=true;render();}
function bind(){
document.querySelector<HTMLSelectElement>('#editorialRegister')?.addEventListener('change', event => {
  const value = (event.currentTarget as HTMLSelectElement).value;
  if (!isRegister(value)) return;
  register = value;
  scan();
  document.querySelector<HTMLSelectElement>('#editorialRegister')?.focus();
});
const editor=document.querySelector<HTMLTextAreaElement>('#editor'); editor?.addEventListener('input',()=>{original=editor.value;if(result||analysis.findings.length||editorialAudit.matches.length){stale=true;render();}else scan();}); document.querySelector('#example')?.addEventListener('click',()=>{original=example;ignored.clear();scan()});document.querySelector('#example2')?.addEventListener('click',()=>{original=example;scan()});document.querySelector('#rescan')?.addEventListener('click',scan);document.querySelector('#hide')?.addEventListener('change',e=>{showHighlights=!(e.target as HTMLInputElement).checked;render()});
document.querySelectorAll<HTMLButtonElement>('[data-chip]').forEach(b=>b.onclick=()=>{const c=b.dataset.chip as keyof typeof categoryNames;selected.has(c)?selected.delete(c):selected.add(c);render()});document.querySelectorAll<HTMLInputElement>('[data-option]').forEach(i=>i.onchange=()=>{opts[i.dataset.option as keyof CleanOptions]=i.checked;render()});document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(b=>b.onclick=()=>{opts.plainText=b.dataset.mode==='plain';render()});document.querySelector('#clean')?.addEventListener('click',()=>doClean());document.querySelector('#high')?.addEventListener('click',()=>doClean(true));document.querySelector('#copy')?.addEventListener('click',()=>navigator.clipboard?.writeText(result));document.querySelector('#restore')?.addEventListener('click',()=>{result='';preview=false;render()});document.querySelectorAll<HTMLButtonElement>('[data-view]').forEach(b=>b.onclick=()=>{preview=b.dataset.view==='diff';render()});document.querySelectorAll<HTMLButtonElement>('[data-ignore]').forEach(b=>b.onclick=()=>{ignored.add(b.dataset.ignore!);scan()});document.querySelectorAll<HTMLButtonElement>('[data-locate]').forEach(b=>b.onclick=()=>{const f=analysis.findings.find(x=>x.id===b.dataset.locate);if(f){const e=document.querySelector<HTMLTextAreaElement>('#editor');e?.focus();e?.setSelectionRange(f.start,f.end)}});}
render();
