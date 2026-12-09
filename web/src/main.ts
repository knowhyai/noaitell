import { bindCleanupGuide, type GuideState } from './cleanup-guide';
import { languageLabels, type CleanupIntensity } from './lib/cleanup-goal';
import { isLanguageOption, languageOptions, type LanguageOption } from './engine/language';
import type { EditorialOptions } from './lib/editorial-audit';
import { hasPro, paintProStatus, onProAccessChange, proStatusMarkup, withCurrentPro } from './pro-access';
import landing from '../content/locales/en/home.json';
import { DAILY_LIMIT, WORD_LIMIT, consumeUse, countWords, deviceStore, usedToday } from './quota';
import './style.css';
import type { Tell } from './lib/ai-tell-engine';
import { buildEditorialPrompt } from './lib/editorial-prompt';
import { extractVoiceFingerprint, MAX_VOICE_SAMPLE_LENGTH, type VoiceFingerprint } from './lib/voice-fingerprint';
import { isRegister, registers, registerPresets, type Register } from './lib/editorial-rules';
import { auditWriting, replacementEdit, rewriteAiTells } from './lib/rewrite-engine';
import { mergeStyleRules, validateStyleRules, STYLE_GUIDE_KEY, type StyleRule } from './lib/style-guide';
import { inspectLocalFile, inspectOfficeProperties, type FileInspection } from './lib/file-hygiene';
import { cleanDocx, readDocx, zipCleanedFiles } from './lib/docx-cleaner';
import { bindStyleGuide, savedStyleRules, styleGuideMarkup } from './style-guide-panel';
import { plainTextFromHtml } from './lib/rich-paste';
import { annotatedText, auditSamples, bindTellDetails, copyText, sideBySide, telemetry, tellDetailHint, tellLegend } from './tell-workbench';
import { analyze, defaultOptions, type Analysis, type CleanOptions, type Finding } from './engine';
import { cleanDetailed, type CleanDetail } from './engine/clean';
import { esc } from './escape';
import { englishFinding } from './finding-copy';
import { examples } from './examples';
import { explain, layoutXray, truncationNotice, xrayCounts, xrayHtml, type XRayGroup } from './xray';
import { ACCEPT_ATTRIBUTE, ACCEPTED_EXTENSIONS, FILE_LIMITS, FileTextError, batchReport, cleanedName, downloadBlob, downloadText, extension, fileMime, formatSize, freeSkipReason, mergeCleaned, mergeName, readFailure, readFileText, rejectionNote, resultName, validateFiles, type BatchSummary, type FileLike } from './files';
const categoryNames={format:'Copy and formatting',pattern:'Writing patterns',typography:'Typography and characters',link:'Link privacy'} as const;
type Tab='edit'|'xray'|'diff';
type Cat=keyof typeof categoryNames;
type XRayPill=XRayGroup|'total';
interface BatchItem { id:string; name:string; size:number; source?:Blob; text:string; status:BatchSummary['status']; note:string; counts?:ReturnType<typeof xrayCounts>; cleaned?:CleanDetail; package?: ReturnType<typeof readDocx>; inspection?: FileInspection; processed?: { text?: string; bytes?: Uint8Array<ArrayBufferLike> } }
const cats=Object.keys(categoryNames) as Cat[];
const sixOptions=[['invisible','Remove invisible characters'],['markdown','Clean Markdown residue'],['typography','Normalize English punctuation'],['tracking','Remove tracking parameters'],['whitespace','Normalize whitespace'],['homoglyph','Normalize mixed-script lookalikes']] as Array<[keyof CleanOptions,string]>;
const legendItems=[['format','Copy and formatting'],['typography','Typography and characters'],['pattern','Writing patterns'],['link','Link privacy']] as Array<[Cat,string]>;
let original=document.querySelector<HTMLTextAreaElement>('#static-editor')?.value || '', ignored=new Set<string>(), analysis:Analysis=analyze(''), opts:CleanOptions={...defaultOptions}, result='', preview=false, stale=false, showHighlights=true, activeTab:Tab='edit', openSections=new Set<Cat>(cats), cleanupOpen=false, navIndex:number|null=null, composing=false;
let lastClean:CleanDetail|null=null, rescanTimer:ReturnType<typeof setTimeout>|undefined;
// R2: X-Ray focus and detail line, the file loaded into the editor, and the multi-file list.
let xrayFocus:XRayPill|null=null, xrayDetail='', sourceName='', sourceSize=0, notice='', batch:BatchItem[]=[], fileSeq=0, batchRunning=false;
const RESCAN_DELAY=700;
const XRAY_DETAIL_HINT='Hover or focus a badge to see its name and code point.';
const app=document.querySelector<HTMLDivElement>('#app')!;
const flagship = app.dataset?.workbench === 'flagship';
const samples = flagship ? auditSamples : examples;
if (flagship && !original) {
  original = auditSamples[0].text;
  activeTab = 'xray';
}
let register: Register = 'general';
let language: LanguageOption = 'auto';
let intensity: CleanupIntensity = 'balanced';
const guideState: GuideState = {};
const editorialOptions = (): EditorialOptions => ({ language, intensity, ...(intensity === 'deep' ? { mode: 'deep' } : {}) });
let tellAudit: ReturnType<typeof auditWriting> | null = null;
let rewriteResult: ReturnType<typeof rewriteAiTells> | null = null;
let styleRules = flagship ? savedStyleRules() : [];
let styleOpen = false;
let styleMessage = '';
let previousEdit: string | null = null;
let flagshipMarkdown = true;
let artifactResult = false;
let voiceSample = '';
let voiceOpen = false;
let voiceFingerprint: VoiceFingerprint | null = null;
const hasResult = () => !!result || (flagship && (artifactResult || lastClean !== null));
const active=()=>analysis.findings.filter(f=>!f.ignored);
// Invisible characters are counted in statistics only and never rendered as inline marks in the editor.
const renderable=()=>analysis.findings.filter(f=>!f.ignored&&f.ruleId!=='CHAR01');
const sortedActive=()=>[...active()].sort((a,b)=>a.start-b.start);
// The backdrop mirrors the textarea with transparent text and category backgrounds only;
// marks are skipped entirely while stale so highlights can never sit at wrong offsets.
function renderBackdrop(){ const bd=document.querySelector<HTMLDivElement>('#backdrop'); if(!bd)return; let pos=0,html=''; const findings=showHighlights&&!stale?renderable():[]; for(const f of [...findings].sort((a,b)=>a.start-b.start)){ if(f.start<pos)continue; html+=esc(original.slice(pos,f.start))+`<mark class="${f.category}" data-finding="${f.id}">${esc(original.slice(f.start,f.end))}</mark>`;pos=f.end;} bd.innerHTML=html+esc(original.slice(pos))+'\n\u200b'; syncScroll(); }
function syncScroll(){ const ed=document.querySelector<HTMLTextAreaElement>('#editor'), bd=document.querySelector<HTMLElement>('#backdrop'); if(!ed||!bd)return; bd.scrollTop=ed.scrollTop; // 16px = .editor-backdrop padding; a classic scrollbar shrinks the textarea's wrap width, so the backdrop needs the same inset.
const scrollbarWidth = ed.offsetWidth - ed.clientWidth;
if (scrollbarWidth > 0) bd.style.paddingRight = (16 + scrollbarWidth) + 'px';
else if (bd.style.paddingRight) bd.style.paddingRight = ''; }
function findingRow(f:Finding){const copy=englishFinding(f);return `<article class="finding ${f.category}" data-find="${f.id}"><div class="finding-head"><span class="pill">${f.cleanable?'Cleanable':'Review'}</span><strong>${esc(copy.label)}</strong> <code data-source-text>${esc(f.text)}</code></div><p>${esc(copy.why)}</p><div class="finding-actions"><button data-ignore="${f.id}">${f.ignored?'Ignored':'Ignore'}</button><button data-locate="${f.id}">Locate</button></div></article>`}
// A long text can hold tens of thousands of matches, and drawing every card froze the page. The list shows
// the first few hundred; the counts above it stay complete and Previous/Next still walk every match.
const CARD_LIMIT=200;
function group(k:Cat){ const list=active().filter(f=>f.category===k), open=openSections.has(k);
 const body=!list.length?'<p class="muted group-empty">No matches in this category</p>':list.slice(0,CARD_LIMIT).map(findingRow).join('')+(list.length>CARD_LIMIT?`<p class="muted group-more">Showing the first ${CARD_LIMIT} of ${list.length} matches. Previous and Next still step through every match.</p>`:'');
 return `<section class="group ${open?'open':''}" data-group="${k}"><button class="group-head" data-acc="${k}" aria-expanded="${open}"><span class="count ${k}">${list.length}</span><span class="gname">${categoryNames[k]}</span><span class="chev">▾</span></button><div class="group-body">${body}</div></section>`; }
function findingsSection(){ const list=active(), has=!!original.trim(); if(!has)return '<p class="muted">Findings will appear here.</p>'; if(!list.length)return '<div class="zero">No issues found by current rules</div>'; return cats.map(group).join(''); }
function diff(){ if(!hasResult())return '<p class="muted">Select cleanup options to preview changes.</p>'; const same=result===original; if(flagship)return sideBySide(original,result); return same?'<p class="muted">These options produce no changes.</p>':`<div class="diff"><del>${esc(original)}</del><ins>${esc(result)}</ins></div>`; }
function tabBtn(id:Tab,label:string,enabled:boolean,count=0){return `<button data-tab="${id}" class="${activeTab===id?'active':''}" aria-pressed="${activeTab===id}" ${enabled?'':'disabled'}>${label}${id==='xray'&&count?` <small class="tab-count">${count}</small>`:''}</button>`}
// X-Ray is built only while its tab is shown, so large texts cost nothing in the other views.
function flagshipXray() {
  return `${tellLegend}<div class="tell-text" id="xray-output" data-tell-text tabindex="0" role="region" aria-label="X-Ray highlights">${annotatedText(original,tellAudit?.matches ?? [])}</div>`;
}
function xrayPanel(){ const found=xrayCounts(analysis.findings), done=lastClean?xrayCounts(lastClean.processedFindings):null;
 const pill=(group:XRayPill,label:string)=>`<button type="button" class="xray-pill ${group}" data-xray="${group}" aria-pressed="${xrayFocus===group}">${group==='total'?'':`<i class="dot ${group}" aria-hidden="true"></i>`}<span>${label}</span><b>${group==='total'?(lastClean?lastClean.changes.length:'—'):found[group]}</b>${done&&group!=='total'?`<small>${done[group]} cleaned</small>`:''}</button>`;
 const view=!stale&&original?layoutXray(original,analysis.findings):null;
 return `<div class="xray-bar"><div class="xray-pills" role="group" aria-label="X-Ray categories">${pill('invisible','Invisible characters')}${pill('space','Unusual spaces')}${pill('typography','Typography &amp; dashes')}${pill('total','Total changes')}</div><p class="xray-explain" id="xray-explain">${esc(explain(xrayFocus,found,lastClean))}</p></div><div class="xray-output${xrayFocus&&xrayFocus!=='total'?' focus-'+xrayFocus:''}" id="xray-output" tabindex="0" role="region" aria-label="X-Ray view of your text">${view?xrayHtml(view)+(view.truncated?`<p class="xray-truncated">${esc(truncationNotice(view))}</p>`:''):`<p class="xray-stale">Text changed. Check again to refresh the X-Ray.</p>${esc(original)}`}</div><p class="xray-detail" id="xray-detail" aria-live="polite">${esc(xrayDetail||XRAY_DETAIL_HINT)}</p>`; }
function examplesRow() {
  const buttons = samples.map(e => `<button type="button" data-example="${e.id}" title="${esc(e.title)}">${esc(e.label)}</button>`).join('');
  return flagship
    ? `<details class="sample-menu"><summary>Samples</summary><div>${buttons}</div></details>`
    : `<div class="examples" role="group" aria-label="Try an example"><span class="examples-label">Try an example:</span>${buttons}</div>`;
}
const flagshipAccept = Object.keys(fileMime).join(',');
const wordLimitLabel = WORD_LIMIT.toLocaleString('en-US');
function fileZone(){ const extensions = flagship ? 'Office, PDF, text, or image' : '.txt or .md'; return `<section class="file-zone" aria-label="Local files">${flagship ? `<h2>Batch Files</h2>` : ''}<div id="dropzone" class="dropzone" role="button" tabindex="0" aria-label="Load ${extensions} files from this device. Files are read in your browser and never uploaded."><input id="file-input" type="file" aria-label="Select local draft files" accept="${flagship ? flagshipAccept : ACCEPT_ATTRIBUTE}" multiple hidden><svg class="dz-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 16V4m0 0L7 9m5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg><span class="dz-text"><strong>Drop ${extensions} files here</strong> or <span class="dz-browse">browse this device</span><small>${flagship ? 'DOCX, XLSX, PPTX, PDF, SVG, HTML, MD, TXT, PNG, JPG, WebP. ' : ''}Files are read in your browser only and never uploaded. Up to ${FILE_LIMITS.maxFiles} files, ${FILE_LIMITS.maxBytes / 1024 / 1024} MB each.</small></span></div>${sourceName?`<p class="file-chip" role="status">Loaded <strong>${esc(sourceName)}</strong> · ${formatSize(sourceSize)} · read locally, never uploaded. Use Clear to remove it.</p>`:''}${notice?`<p class="file-note" role="status">${esc(notice)}</p>`:''}${batch.length?fileList():''}</section>`; }
function fileRow(item:BatchItem){ const counts=item.counts?`${item.counts.invisible} invisible · ${item.counts.space} ${item.counts.space===1?'space':'spaces'} · ${item.counts.typography} typography`:'';
 const words = item.status === 'ready' && item.text ? countWords(item.text) : 0;
 const wordCount = words ? `${words} ${words===1?'word':'words'} · ` : '';
 const inspection = item.inspection && (item.inspection.findings.length || item.inspection.warnings.length)
  ? `<details class="file-inspection"><summary>${item.inspection.findings.length} findings${item.inspection.warnings.length ? ' · limits apply' : ''}</summary><ul>${item.inspection.findings.map(finding => `<li><strong>${esc(finding.label)}</strong> ${esc(finding.detail)}</li>`).join('')}${item.inspection.warnings.map(warning => `<li>${esc(warning)}</li>`).join('')}</ul></details>` : '';
 const status=item.status==='reading'?'Reading…':item.status==='ready'?`${wordCount}${esc(item.note || 'ready')}`:item.status==='cleaned'?`Cleaned · ${esc(item.note)}`:item.status==='skipped'?`Skipped · ${esc(item.note)}`:`Failed · ${esc(item.note)}`;
 return `<li class="file-row ${item.status}" data-file="${item.id}"><span class="file-name" title="${esc(item.name)}">${esc(item.name)}</span><span class="file-size">${formatSize(item.size)}</span><div class="file-counts">${counts}${inspection}</div><span class="file-status">${status}</span><span class="file-actions">${item.text&&!item.package&&ACCEPTED_EXTENSIONS.includes(extension(item.name))?`<button type="button" data-file-open="${item.id}">Open</button>`:''}${item.status==='ready'?`<button type="button" data-file-clean="${item.id}">Clean</button>`:''}${item.cleaned||item.processed?`<button type="button" data-file-download="${item.id}">Download</button>`:''}${item.status!=='reading'?`<button type="button" data-file-remove="${item.id}">Remove</button>`:''}</span></li>`; }
function fileList(){ const ready=batch.filter(i=>i.status==='ready').length, done=batch.filter(i=>i.cleaned || i.processed).length;
 const mergeable=batch.some(i=>i.cleaned || i.processed?.text !== undefined);
 return `<div class="file-list" aria-labelledby="file-list-title"><div class="file-list-head"><h2 id="file-list-title">Files <small>${batch.length}</small></h2><div class="file-list-actions"><button type="button" id="batch-clean" ${ready&&!batchRunning?'':'disabled'}>Clean all</button><button type="button" id="batch-merge" ${mergeable?'':'disabled'}>Download merged</button>${flagship && batch.length >= 2 ? `<button type="button" id="batch-zip" ${done >= 2 ? '' : 'disabled'}>Download ZIP</button>` : ''}<button type="button" id="batch-report">Download report</button><button type="button" id="batch-clear">Clear list</button></div></div><p class="file-list-note">${hasPro() ? 'Pro includes unlimited batch cleanings.' : `Each cleaned file uses one of your daily cleanings (${DAILY_LIMIT} per day, ${wordLimitLabel} words each on the Free plan).`} Files never leave this device.</p><ul class="file-rows">${batch.map(fileRow).join('')}</ul></div>`; }
function flagshipToolbar(has: boolean) {
  return `<div class="flagship-actions"><div><button id="clean-rewrite" class="primary" ${has?'':'disabled'}>${intensity === 'hard' ? 'Clean Hard Tells' : 'Clean &amp; Rewrite Clichés'}</button>
    <button id="clean-artifacts" ${has?'':'disabled'}>Clean All Artifacts</button>
    <button id="copy-prompt" ${has&&!stale?'':'disabled'}>Copy Humanizer Prompt</button>
    ${previousEdit !== null ? '<button id="undo-highlight">Undo last edit</button>' : ''}
    ${hasResult() ? `<button id="copy-clean">Copy Clean Text</button><button id="discard-preview">Discard preview</button><button data-download-as="txt">Download .txt</button><button data-download-as="md">Download .md</button>` : ''}
    </div><div class="flagship-status"><label><input id="flagship-markdown" type="checkbox" ${flagshipMarkdown?'checked':''}> Strip Markdown</label><span data-copy-status role="status"></span></div>
    <div data-cleanup-guide></div>
    <details class="voice-panel"${voiceOpen ? ' open' : ''}>
      <summary>Match My Voice (optional)</summary>
      <label for="voice-sample">Your writing sample</label>
      <textarea id="voice-sample" rows="3" maxlength="${MAX_VOICE_SAMPLE_LENGTH}" aria-describedby="voice-help" autocomplete="off" spellcheck="false"></textarea>
      <p id="voice-help">Paste one or two paragraphs in English or Chinese. Only style measurements go into the prompt. The sample stays in this tab.</p>
      <dl data-voice-metrics aria-live="polite">
        <div><dt>Average sentence</dt><dd data-voice-average>—</dd></div>
        <div><dt>Short sentences</dt><dd data-voice-short>—</dd></div>
        <div><dt>Sentence length variation</dt><dd data-voice-variation>—</dd></div>
        <div><dt>Dashes per 100</dt><dd data-voice-dashes>—</dd></div>
      </dl>
    </details>
    <details class="editorial-prompt" ${has && !stale ? '' : 'hidden'}><summary>Preview rewrite prompt</summary><pre tabindex="0" aria-label="Two-pass rewrite prompt"></pre></details></div>`;
}
function render(){
 if(activeTab==='diff'&&!result&&!flagship)activeTab='edit';
 const has=!!original.trim(), nActive=active().length, nRender=renderable().length;
 const formattedDensity=analysis.density===null?'Short text: counts only':`${analysis.density} per 1,000 visible characters`;
 const pageNote='Remove AI tells, make text sound natural. Check formatting and writing patterns locally.';
 const existingGuide = flagship ? app.querySelector<HTMLDetailsElement>('#style-guide') : null;
 if (existingGuide) styleOpen = existingGuide.open;
 const existingVoicePanel = flagship ? app.querySelector<HTMLDetailsElement>('.voice-panel') : null;
 if (existingVoicePanel) voiceOpen = existingVoicePanel.open;
 const focusedSample = existingVoicePanel?.querySelector<HTMLTextAreaElement>('textarea:focus');
 const promptOpen = flagship && !!app.querySelector<HTMLDetailsElement>('.editorial-prompt')?.open;
 const currentRewrite = artifactResult ? rewriteResult : null;
 const ae=document.activeElement as HTMLTextAreaElement|null; let refocus=false, selStart=0, selEnd=0, scrollTop=0; if(ae&&ae.id==='editor'&&typeof ae.setSelectionRange==='function'){refocus=true;selStart=ae.selectionStart;selEnd=ae.selectionEnd;scrollTop=ae.scrollTop;}
 const nSelected=sixOptions.filter(([k])=>opts[k]).length;
 const legend=has&&nRender>0&&!stale&&showHighlights?`<div class="legend">${legendItems.map(([k,n])=>`<span class="legend-item"><i class="dot ${k}"></i>${n}</span>`).join('')}</div>`:'';
 const pills=xrayCounts(analysis.findings), nXray=has&&!stale?pills.invisible+pills.space+pills.typography:0;
 const clearButton = `<button type="button" id="clear" ${original||(!flagship&&batch.length)?'':'disabled'}>${flagship?'Clear &amp; Paste Your Text':'Clear'}</button>`;
 const xrayScroll=document.querySelector<HTMLElement>('#xray-output')?.scrollTop??0;
 const detectedLanguage = language === 'auto' && tellAudit && !stale ? ` · ${languageLabels[tellAudit.language]}` : '';
 const languageControl = flagship ? `<div class="editorial-register language-pill"><label for="editorial-language">Language</label>
    <select id="editorial-language" data-language="${tellAudit && !stale ? tellAudit.language : ''}">${languageOptions.map(value =>
      `<option value="${value}" ${language === value ? 'selected' : ''}>${languageLabels[value]}${value === 'auto' ? detectedLanguage : ''}</option>`).join('')}</select></div>` : '';
 const registerControl = flagship ? `<div class="editorial-register"><label for="editorial-register">Register</label>
   <select id="editorial-register">${registers.map(value => `<option value="${value}" ${value === register ? 'selected' : ''}>${esc(registerPresets[value].label)}</option>`).join('')}</select></div>` : '';
 app.innerHTML=`<main class="${flagship?'flagship-workbench':''}"><div class="workbench-meta"><div class="workbench-access"><p class="quota-note" role="status">${(quotaMessage && !/^\d+ free uses left today\.$/.test(quotaMessage) ? quotaMessage : '') || `${DAILY_LIMIT-usedToday(deviceStore())} free uses left today · ${wordLimitLabel} words per use · No login`}</p>${proStatusMarkup}</div>${flagship&&tellAudit&&!stale?`<a class="compact-tell-score" href="#tell-telemetry">${currentRewrite ? `Score ${currentRewrite.beforeScore} → ${currentRewrite.afterScore}` : `Score ${tellAudit.score}/100`}</a>`:''}${languageControl}${registerControl}</div>${flagship ? '' : `<p class="page-note">${pageNote}</p>`}
${stale?`<div class="stale">${rescanTimer!==undefined?'Text changed, checking again…':'Text changed, results may be out of date'} <button id="rescan">Check again</button></div>`:''}
<div class="workspace"><section class="panes"><nav class="tabs" aria-label="Workbench view">${tabBtn('edit',flagship?'Edit':'Input / Edit',true)}${tabBtn('xray',flagship?'X-Ray Highlight':'X-Ray',true,flagship?tellAudit?.matches.length:nXray)}${tabBtn('diff',flagship?'Side-by-Side Diff':'Cleanup Diff',flagship?has:!!result)}</nav>
<div class="edit-hint">${flagship ? `${clearButton}<button type="button" id="browse-draft">Open file</button>${examplesRow()}<span class="char-count">${analysis.visibleChars} characters</span>` : `${examplesRow()}<div class="edit-tools">${clearButton}<span class="char-count">Characters ${analysis.visibleChars}</span></div>`}</div>
<div class="tab-body">
<div class="tab-panel ${activeTab==='edit'?'active':''}" data-panel="edit"><div class="editor-stack"><div id="backdrop" class="editor-backdrop" aria-hidden="true"></div><textarea aria-label="Source text" id="editor" placeholder="Paste or type text to check locally…">${esc(original)}</textarea></div></div>
<div class="tab-panel ${activeTab==='xray'?'active':''}" data-panel="xray">${!has?`<p class="panel-hint muted">Paste text, open a ${flagship ? '.docx, .txt or .md' : '.txt or .md'} file, or pick a sample to see the X-Ray view.</p>`:activeTab==='xray'?(flagship&&!stale?flagshipXray():xrayPanel()):''}</div>
<div class="tab-panel ${activeTab==='diff'?'active':''}" data-panel="diff"><div class="pane-head"><h2>Result · Changes</h2><div><button data-view="result" class="${preview?'':'active'}">Result</button><button data-view="diff" class="${preview?'active':''}">Diff</button></div></div><div class="result-body ${preview?'diff-view':''}">${currentRewrite ? `<p class="rewrite-summary" aria-live="polite"><strong>AI Tell Score <span>${currentRewrite.beforeScore} → ${currentRewrite.afterScore}</span></strong><span>${currentRewrite.replacements.length} phrases rewritten · ${currentRewrite.removedInvisibleCount} invisible ${currentRewrite.removedInvisibleCount === 1 ? 'character' : 'characters'} cleaned</span></p>` : ''}${preview?diff():hasResult()?'<pre>'+esc(result)+'</pre>':'<p class="muted">Your result appears here. Your source stays unchanged.</p>'}</div></div>
</div>${flagship ? flagshipToolbar(has) : `<div class="clean-action"><button id="clean" class="primary" ${has?'':'disabled'}>${esc(landing.toolCopy.cleanLabel)}</button><p class="trust-line">${esc(landing.toolCopy.trustLine)}</p></div>`}${flagship&&has&&activeTab==='xray'&&!stale?`<div class="tell-detail" data-tell-detail aria-live="polite">${tellDetailHint}</div>`:''}</section>
${flagship ? telemetry(stale?null:tellAudit,'tell-telemetry',stale?'':original,!!currentRewrite) : ''}
${flagship ? styleGuideMarkup(styleOpen, styleRules, styleMessage) : ''}
${fileZone()}
<aside class="controls"><div class="drawer-head"><span>Check and clean</span><button data-drawer="close">Collapse</button></div><div class="controls-inner">
<section class="stats-block">${legend}<div class="pane-head"><h2>Source · Check</h2><label><input id="hide" type="checkbox" ${showHighlights?'':'checked'}/> Hide highlights</label></div>${has?`<div class="stats"><div><strong>${formattedDensity}</strong><small>Pattern density</small></div><div><strong>${analysis.formatHits}</strong><small>Format matches</small></div><div><strong>${analysis.reviewCount}</strong><small>For review</small></div></div><p class="disclaimer">Counts do not represent AI generation probability. Invisible characters: ${analysis.invisibleCount} matches${analysis.scaffoldChains>0?`<br/>Found ${analysis.scaffoldChains} ordered scaffold chain(s) (may overlap findings above); excluded from pattern density. Structural reference only, not an authorship judgment.`:''}</p>`:'<p class="empty-stats">Paste text to see pattern density and findings. Try an example above to explore a sample.</p>'}</section>
<section class="findings"><div class="findings-head"><h2>Findings <small>${nActive} items</small></h2><div class="nav-btns"><button data-nav="prev" ${nActive?'':'disabled'}>Previous</button><button data-nav="next" ${nActive?'':'disabled'}>Next</button></div></div>${findingsSection()}</section>
<section class="cleanup"><button class="cleanup-head" data-cleanup="toggle" aria-expanded="${cleanupOpen}"><span>Cleanup options · Selected ${nSelected}/6 · Output: ${opts.plainText?'Plain text':'Keep Markdown'} · Preview changes, keep source</span><span class="cleanup-toggle">${cleanupOpen?'Collapse':'Expand'}</span></button>${cleanupOpen?`<div class="cleanup-body"><p class="cleanup-note">You control the changes; ignored findings stay untouched.</p><div class="opt-grid">${sixOptions.map(([k,n])=>`<label><input type="checkbox" data-option="${k}" ${opts[k]?'checked':''}/> ${n}</label>`).join('')}</div><div class="mode"><button data-mode="plain" class="${opts.plainText?'active':''}">Plain text</button><button data-mode="markdown" class="${!opts.plainText?'active':''}">Keep Markdown</button></div></div>`:''}<div class="secondary">${flagship?`<button id="clean" ${has?'':'disabled'}>Apply cleanup options</button>`:''}<button id="high" class="quiet" ${has?'':'disabled'}>Clean high-confidence only</button>${result?`<button id="copy" class="quiet">Copy result</button><button id="download" class="quiet" title="${esc(resultName(sourceName,!opts.plainText))}">Download</button><button id="restore" class="quiet">Restore source</button>`:''}</div><p class="clean-stats">${lastClean?`Cleaned ${lastClean.processed} items · ${lastClean.remaining} findings remain (including unselected items and review suggestions)`:''}</p></section>
</div></aside></div>
<div class="drawer-scrim" data-drawer="close"></div>
<nav class="mobile-bar"><span>Matches <b>${nActive}</b></span><button data-drawer="toggle">Review findings</button></nav></main>`;
 if(hasPro())paintProStatus(app);
 if(activeTab==='edit')renderBackdrop();
 const output=document.querySelector<HTMLElement>('#xray-output'); if(output)output.scrollTop=xrayScroll;
 bind();
 if (focusedSample) {
   const sample = app.querySelector<HTMLTextAreaElement>('#voice-sample');
   sample?.focus({ preventScroll: true });
   sample?.setSelectionRange(focusedSample.selectionStart, focusedSample.selectionEnd);
   if (sample) sample.scrollTop = focusedSample.scrollTop;
 }
 const promptPreview = flagship ? app.querySelector<HTMLDetailsElement>('.editorial-prompt') : null;
 if (promptOpen && promptPreview) {
   promptPreview.open = true;
   updatePromptPreview(promptPreview);
 }
if (flagship && activeTab === 'xray' && tellAudit && !stale) bindTellDetails(app, tellAudit.matches, replaceTell, original);
if(refocus){const ed=document.querySelector<HTMLTextAreaElement>('#editor'); ed?.focus(); ed?.setSelectionRange(selStart,selEnd); if(ed)ed.scrollTop=scrollTop; syncScroll();}
}
function scan(){ if(rescanTimer!==undefined){clearTimeout(rescanTimer);rescanTimer=undefined;} navIndex=null; xrayDetail=''; analysis=analyze(original,ignored);tellAudit=flagship&&original?auditWriting(original, 'auto', styleRules, register, editorialOptions()):null;stale=false;render(); }
function scheduleRescan(){ if(rescanTimer!==undefined)clearTimeout(rescanTimer); rescanTimer=setTimeout(()=>{rescanTimer=undefined;scan();},RESCAN_DELAY); }
let quotaMessage='';
function doClean(high=false){const quota=consumeUse(original,deviceStore());quotaMessage=quota.message;if(!quota.ok){render();return;}artifactResult=false;const copy={...opts};if(high){copy.typography=false;copy.homoglyph=true;}lastClean=cleanDetailed(original,copy,new Set(analysis.findings.filter(f=>f.ignored).map(f=>f.id)));result=lastClean.text;preview=true;activeTab='diff';render();}
function cleanArtifacts(rewriteClichés: boolean) {
  const quota = consumeUse(original, deviceStore());
  quotaMessage = quota.message;
  if (!quota.ok) { scan(); return; }
  lastClean = null;
  rewriteResult = rewriteAiTells(original, { stripMarkdown: flagshipMarkdown, rewriteClichés, customRules: styleRules, register, language, intensity });
  result = rewriteResult.cleanedText;
  artifactResult = true;
  preview = true;
  activeTab = 'diff';
  scan();
  app.querySelector<HTMLButtonElement>('[data-tab="diff"]')?.focus({ preventScroll: true });
}
function replaceTell(tell: Tell, choice = tell.replacement) {
  if (choice === undefined || stale || original.slice(tell.start, tell.end) !== tell.text) return;
  const { start, end, replacement } = replacementEdit(original, tell, choice);
  previousEdit = original;
  original = original.slice(0, start) + replacement + original.slice(end);
  ignored.clear();
  result = '';
  artifactResult = false;
  lastClean = null;
  scan();
  const nearby = [...app.querySelectorAll<HTMLButtonElement>('[data-tell]')].find(button =>
    button.dataset.tell?.split(',').some(id => (tellAudit?.matches[Number(id)].start ?? -1) >= tell.start));
  (nearby ?? app.querySelector<HTMLButtonElement>('[data-tab="xray"]'))?.focus({ preventScroll: true });
}
// Puts text into the editor and opens it in X-Ray; the file name only decides the download name.
function loadText(text:string,name=''){ artifactResult=false; previousEdit=null; original=text; sourceName=name; ignored.clear(); result=''; lastClean=null; preview=false; xrayFocus=null; activeTab='xray'; scan(); if(flagship){const output=app.querySelector<HTMLElement>('#xray-output');if(output)output.scrollTop=0;}else revealXray(); }
// On a phone the pills and explanation fill the first screen, so after an explicit load the annotated text is
// brought into view. Nothing scrolls on wider screens or unless the visitor asked for the load.
function revealXray(){ if(typeof window==='undefined'||typeof window.matchMedia!=='function'||!window.matchMedia('(max-width: 767px)').matches)return; const behavior=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'; document.querySelector<HTMLElement>('.panes')?.scrollIntoView?.({block:'start',behavior}); }
function clearAll(){
  artifactResult=false; previousEdit=null; original=''; sourceName=''; sourceSize=0;
  if(!flagship){ batch=[]; notice=''; }
  result=''; lastClean=null; preview=false; ignored.clear(); xrayFocus=null; activeTab='edit'; voiceSample=''; voiceFingerprint=null;
  scan();
  if(flagship)app.querySelector<HTMLTextAreaElement>('#editor')?.focus({preventScroll:true});
}
function useExample(id:string){ const example=samples.find(e=>e.id===id); if(!example)return; if(flagship) { language='auto'; intensity='balanced'; } sourceName=''; sourceSize=0; loadText(example.text);
  if (flagship) app.querySelector<HTMLElement>('.sample-menu summary')?.focus({ preventScroll: true });
}
const itemOf=(id:string)=>batch.find(item=>item.id===id);
async function acceptFiles(files:FileLike[]){
 const {accepted,rejected}=validateFiles(files, FILE_LIMITS, flagship), notes=rejected.map(r=>rejectionNote(r.reason,r.file.name,FILE_LIMITS,flagship));
 if (flagship && batchRunning) return;
 if (flagship && accepted.length > FILE_LIMITS.maxFiles - batch.length) {
  accepted.splice(FILE_LIMITS.maxFiles - batch.length);
  notes.push(`The batch holds up to ${FILE_LIMITS.maxFiles} files. Remove a file before adding more.`);
 }
 if(!accepted.length){ notice=notes.join(' '); render(); return; }
 // One file opens in the workbench unless a file list is already open; several files open the list.
 if(!flagship&&accepted.length===1&&!batch.length){
  const file=accepted[0]!; notice=`Reading ${file.name} locally…`; render();
  try{ const {text,undecodable}=await readFileText(file as Blob); sourceSize=file.size; notice=[...notes,undecodable?`${file.name} has bytes that are not valid text; they appear as �.`:''].filter(Boolean).join(' '); loadText(text,file.name); }
  catch(error){ notice=[...notes,error instanceof FileTextError?rejectionNote(error.reason,file.name):`${file.name} could not be read.`].join(' '); render(); }
  return; }
 batch.push(...accepted.map(file=>({ id:'f'+(++fileSeq), name:file.name, size:file.size, source:file as Blob, text:'', status:'reading' as const, note:'' })));
 notice=notes.join(' '); batchRunning=true; render();
 for(const item of batch.filter(i=>i.status==='reading')){
  try {
    const ext = extension(item.name);
    if (flagship && ext === '.docx') {
      item.package = readDocx(new Uint8Array(await item.source!.arrayBuffer()));
      item.text = item.package.text;
      const properties = inspectOfficeProperties(item.package.files);
      const blocked = Object.keys(item.package.files).some(name => name.startsWith('_xmlsignatures/'));
      item.inspection = { text: item.text, findings: properties.findings, blocked,
        warnings: blocked ? ['This Word document is digitally signed. Editing it would invalidate the signature.'] : [],
        clean: () => { throw new Error('Use the Word cleaning pipeline.'); } };
    } else if (flagship && !ACCEPTED_EXTENSIONS.includes(ext)) {
      item.inspection = inspectLocalFile(new Uint8Array(await item.source!.arrayBuffer()), ext);
      item.text = item.inspection.text;
    } else {
      item.text = (await readFileText(item.source!)).text;
      if (flagship) item.inspection = inspectLocalFile(new TextEncoder().encode(item.text), ext);
    }
    if (item.inspection?.blocked) {
      item.status = 'skipped';
      item.note = item.inspection.warnings.join(' ');
    } else {
      if (flagship && ACCEPTED_EXTENSIONS.includes(ext) && !item.text.trim()) throw new FileTextError('empty');
      if (item.inspection) item.note = item.inspection.findings.length ? 'Ready to clean' : 'No supported metadata or invisible characters found';
      if (!flagship) item.counts = xrayCounts(analyze(item.text).findings);
      item.status = 'ready';
    }
  } catch (error) {
    item.status = 'error';
    item.note = flagship && error instanceof Error && !(error instanceof FileTextError) ? error.message : readFailure(error);
  } finally {
    item.source = undefined;
  }
  render(); await new Promise<void>(resolve=>setTimeout(resolve,0)); }
 batchRunning=false; render();
}
// Every cleaning goes through the same daily allowance as pasted text, whatever its source.
// "exhausted" means the allowance itself is spent, so a batch stops there; a plain "skipped" file costs nothing.
function cleanFile(item:BatchItem): 'cleaned'|'skipped'|'exhausted'{ const skip=hasPro()?null:freeSkipReason(item.text); if(skip){ item.status='skipped'; item.note=skip; return 'skipped'; }
 if (flagship) {
   if (!hasPro() && usedToday(deviceStore()) >= DAILY_LIMIT) {
     item.note = quotaMessage = 'You have used today’s 3 free cleanings. Come back tomorrow.';
     return 'exhausted';
   }
   try {
     const options = { customRules: styleRules, stripMarkdown: flagshipMarkdown && !/\.md$/i.test(item.name) };
     const textFile = ACCEPTED_EXTENSIONS.includes(extension(item.name));
     const word = item.package && { ...item.package, files: { ...item.package.files } };
     if (word) inspectOfficeProperties(word.files).strip(word.files);
     const cleaned = word ? cleanDocx(word, options) : textFile
       ? rewriteAiTells(new TextDecoder().decode(item.inspection!.clean()), options) : null;
     const bytes = cleaned && 'bytes' in cleaned ? cleaned.bytes : textFile ? undefined : item.inspection!.clean();
     const text = cleaned && 'cleanedText' in cleaned ? cleaned.cleanedText : undefined;
     const quota = consumeUse(item.text, deviceStore(), undefined, true);
     quotaMessage = quota.message;
     if (!quota.ok) { item.note = quota.message; return 'exhausted'; }
     item.processed = { bytes, text };
     item.status = 'cleaned';
     item.note = cleaned
       ? `AI Tell Score ${cleaned.beforeScore} → ${cleaned.afterScore} · ${cleaned.removedInvisibleCount} invisible cleaned · ${'replacementCount' in cleaned ? cleaned.replacementCount : cleaned.replacements.length} phrases rewritten`
       : item.inspection!.findings.length ? 'Supported findings cleaned' : 'No supported changes needed';
     return 'cleaned';
   } catch {
     item.status = 'error';
     item.note = 'Could not clean this file.';
     return 'skipped';
   }
 }
 const quota=consumeUse(item.text,deviceStore()); quotaMessage=quota.message; if(!quota.ok){ item.status='skipped'; item.note=quota.message; return 'exhausted'; }
 item.cleaned=cleanDetailed(item.text,{...opts},new Set()); item.status='cleaned'; item.note=`${item.cleaned.processed} ${item.cleaned.processed===1?'change':'changes'}`; return 'cleaned'; }
function cleanAllFiles(){ let exhausted=false; for(const item of batch){ if(exhausted||item.status!=='ready')continue; if(cleanFile(item)==='exhausted')exhausted=true; } render(); }
function showTab(tab:Tab){ if(tab==='diff'&&!result&&!flagship)return; if(tab==='xray'){ if(activeTab!==tab){activeTab=tab;render();if(flagship)app.querySelector<HTMLButtonElement>('[data-tab="xray"]')?.focus({preventScroll:true});} return; } activeTab=tab; document.querySelectorAll('[data-tab]').forEach(b=>{const selected=(b as HTMLElement).dataset.tab===tab;b.classList.toggle('active',selected);b.setAttribute?.('aria-pressed',String(selected));}); document.querySelectorAll('[data-panel]').forEach(p=>p.classList.toggle('active',(p as HTMLElement).dataset.panel===tab)); if(tab==='edit')renderBackdrop(); }
function locateFinding(f:Finding){ document.body.classList.remove('drawer-open'); showTab('edit'); const ed=document.querySelector<HTMLTextAreaElement>('#editor'); ed?.focus(); ed?.setSelectionRange(f.start,f.end); syncScroll(); }
function navFinding(dir:'prev'|'next'){ const list=sortedActive(); if(!list.length)return; if(navIndex===null||navIndex>=list.length)navIndex=dir==='next'?0:list.length-1; else navIndex=(navIndex+(dir==='next'?1:-1)+list.length)%list.length; locateFinding(list[navIndex]); }
function setHot(id:string|null){ document.querySelectorAll('mark[data-finding],.xray-badge[data-finding]').forEach(m=>m.classList.toggle('hl-hot',(m as HTMLElement).dataset.finding===id)); document.querySelectorAll('.finding[data-find]').forEach(r=>r.classList.toggle('hl-hot',(r as HTMLElement).dataset.find===id)); document.querySelector('.workspace')?.classList.toggle('hl-dim',!!id); }
// Activating an X-Ray badge or pill keeps the DOM in place, so keyboard focus is never lost to a re-render.
function focusFinding(id:string){ const f=analysis.findings.find(x=>x.id===id); if(!f)return; setHot(id); navIndex=sortedActive().findIndex(x=>x.id===id); const row=document.querySelector<HTMLElement>(`.finding[data-find="${id}"]`), section=row?.closest<HTMLElement>('.group'); if(section&&!section.classList.contains('open')){ const k=section.dataset.group as Cat; openSections.add(k); section.classList.add('open'); section.querySelector('.group-head')?.setAttribute('aria-expanded','true'); } row?.scrollIntoView?.({block:'nearest'}); }
function showDetail(el?:Element|null){ const text=el?.getAttribute?.('data-xray-detail')||''; if(text===xrayDetail)return; xrayDetail=text; const line=document.querySelector<HTMLElement>('#xray-detail'); if(line)line.textContent=text||XRAY_DETAIL_HINT; }
function togglePill(el:HTMLElement){ const group=el.dataset.xray as XRayPill, next=xrayFocus===group?null:group; xrayFocus=next; document.querySelectorAll<HTMLElement>('[data-xray]').forEach(p=>p.setAttribute?.('aria-pressed',String(p.dataset.xray===next))); const output=document.querySelector<HTMLElement>('.xray-output'); if(output){ output.classList.remove('focus-invisible','focus-space','focus-typography'); if(next&&next!=='total')output.classList.add('focus-'+next); } const explainLine=document.querySelector<HTMLElement>('#xray-explain'); if(explainLine)explainLine.textContent=explain(next,xrayCounts(analysis.findings),lastClean); }
function toggleDrawer(action:string){ if(action==='close')document.body.classList.remove('drawer-open'); else document.body.classList.toggle('drawer-open'); }
function onClickDelegated(e:Event){ const el=(e.target as HTMLElement).closest<HTMLElement>('[data-tab],[data-acc],[data-ignore],[data-locate],[data-nav],[data-cleanup],[data-mode],[data-view],[data-drawer],[data-xray],[data-example],[data-file-open],[data-file-clean],[data-file-download],[data-file-remove],.xray-badge'); if(!el)return;
 if(el.dataset.tab)showTab(el.dataset.tab as Tab);
 else if(el.dataset.acc){const k=el.dataset.acc as Cat, open=!openSections.has(k); open?openSections.add(k):openSections.delete(k); el.closest('.group')?.classList.toggle('open',open); el.setAttribute('aria-expanded',String(open));}
 else if(el.dataset.ignore){ignored.add(el.dataset.ignore);scan();}
 else if(el.dataset.locate){const f=analysis.findings.find(x=>x.id===el.dataset.locate); if(f){navIndex=sortedActive().findIndex(x=>x.id===f.id); locateFinding(f);}}
 else if(el.dataset.nav)navFinding(el.dataset.nav as 'prev'|'next');
 else if(el.dataset.cleanup){cleanupOpen=!cleanupOpen;render();}
 else if(el.dataset.mode){opts.plainText=el.dataset.mode==='plain';render();}
 else if(el.dataset.view){preview=el.dataset.view==='diff';render();if(flagship)app.querySelector<HTMLButtonElement>(`[data-view="${el.dataset.view}"]`)?.focus({preventScroll:true});}
 else if(el.dataset.drawer)toggleDrawer(el.dataset.drawer);
 else if(el.dataset.xray)togglePill(el);
 else if(el.dataset.example)useExample(el.dataset.example);
 else if(el.classList.contains('xray-badge'))focusFinding(el.dataset.finding!);
 else if(el.dataset.fileOpen){const item=itemOf(el.dataset.fileOpen); if(item){sourceSize=item.size; loadText(item.text,item.name);}}
 else if(el.dataset.fileClean){const item=itemOf(el.dataset.fileClean); if(item)withCurrentPro(()=>{ if(item.status==='ready' && batch.includes(item)){cleanFile(item);render();} });}
 else if(el.dataset.fileDownload){const item=itemOf(el.dataset.fileDownload); if(item?.processed?.bytes) downloadBlob(cleanedName(item.name,true), new Blob([new Uint8Array(item.processed.bytes)],{type:fileMime[extension(item.name)]}));
 else if(item?.processed?.text !== undefined)downloadText(cleanedName(item.name),item.processed.text);
 else if(item?.cleaned)downloadText(resultName(item.name,!opts.plainText),item.cleaned.text);}
 else if(el.dataset.fileRemove){batch=batch.filter(item=>item.id!==el.dataset.fileRemove); render();}
}
// A browser also fires mouseover and mouseout when content scrolls under a pointer that never moved. Those
// synthetic events carry the last real pointer position, which is what tells them apart: a real move always
// arrives at a new position. Ignoring them keeps a highlight that was set from the keyboard from being wiped.
let pointerX=-1, pointerY=-1;
function onHover(e:MouseEvent){ if(e.clientX===pointerX&&e.clientY===pointerY)return; const t=e.target as HTMLElement; const m=t.closest<HTMLElement>('mark[data-finding],.xray-badge[data-finding]'); const row=t.closest<HTMLElement>('.finding[data-find]'); setHot(m?.dataset.finding||row?.dataset.find||null); showDetail(t.closest<HTMLElement>('[data-xray-detail]')); }
function onHoverOut(e:MouseEvent){ if(e.clientX===pointerX&&e.clientY===pointerY)return; const rel=e.relatedTarget as HTMLElement|null; if(rel&&typeof rel.closest==='function'&&(rel.closest('mark[data-finding],.xray-badge[data-finding]')||rel.closest('.finding[data-find]')))return; setHot(null); }
function onFocusIn(e:FocusEvent){ const t=e.target as HTMLElement|null; showDetail(t&&typeof t.closest==='function'?t.closest<HTMLElement>('[data-xray-detail]'):null); }
function onEditorInput(){ const editor=document.querySelector<HTMLTextAreaElement>('#editor'); if(!editor)return; original=editor.value; if(composing)return; previousEdit=null; if(flagship&&hasResult()){result='';lastClean=null;artifactResult=false;} if(result){stale=true;render();return;} if(analysis.findings.length){stale=true;scheduleRescan();render();} else scan(); }
// Backdrop marks receive no mouse events under the textarea, so the caret position
// drives the editor↔detail linkage: click/select locate the active finding at selectionStart.
function onCursor(){ const ed=document.querySelector<HTMLTextAreaElement>('#editor'); if(!ed||typeof ed.selectionStart!=='number')return; const hit=sortedActive().find(f=>f.start<=ed.selectionStart&&ed.selectionStart<f.end); if(!hit){setHot(null);return;} setHot(hit.id); navIndex=sortedActive().findIndex(x=>x.id===hit.id); document.querySelector(`.finding[data-find="${hit.id}"]`)?.scrollIntoView({block:'nearest'}); }
const hasFiles=(e:DragEvent)=>Array.from(e.dataTransfer?.types||[]).includes('Files');
function updatePromptPreview(details: HTMLDetailsElement) {
  const preview = details.querySelector('pre');
  if (preview && tellAudit && !stale) preview.textContent = buildEditorialPrompt(original, tellAudit, { voiceFingerprint, mode: editorialOptions().mode });
}

function bindVoicePanel(promptPreview: HTMLDetailsElement | null) {
  const panel = app.querySelector<HTMLDetailsElement>('.voice-panel');
  const sample = panel?.querySelector<HTMLTextAreaElement>('#voice-sample');
  if (!panel || !sample) return;
  const renderMetrics = () => {
    const voice = voiceFingerprint;
    const unit = voice?.unit;
    const values = {
      average: voice && `${voice.averageSentenceLength.toFixed(1)} ${unit}`,
      short: voice && `${Math.round(100 * voice.shortSentenceRatio)}%`,
      variation: voice && `${voice.sentenceLengthDeviation.toFixed(1)} ${unit}`,
      dashes: voice && `${voice.dashesPer100Units.toFixed(1)} / 100 ${unit}`,
    };
    for (const [key, value] of Object.entries(values)) {
      const metric = panel.querySelector<HTMLElement>(`[data-voice-${key}]`)!;
      if (metric.textContent !== (value ?? '—')) metric.textContent = value ?? '—';
    }
  };
  sample.value = voiceSample;
  renderMetrics();
  sample.addEventListener('input', () => {
    voiceSample = sample.value;
    voiceFingerprint = extractVoiceFingerprint(voiceSample);
    renderMetrics();
    if (promptPreview?.open) updatePromptPreview(promptPreview);
  });
}

function bindFlagship() {
  const status = app.querySelector<HTMLElement>('[data-copy-status]');
  app.querySelector('#clean-artifacts')?.addEventListener('click', () => withCurrentPro(() => cleanArtifacts(false)));
  app.querySelector('#clean-rewrite')?.addEventListener('click', () => withCurrentPro(() => cleanArtifacts(true)));
  const discard = () => {
    rewriteResult = null;
    result = '';
    artifactResult = false;
    lastClean = null;
    activeTab = 'edit';
    scan();
    app.querySelector<HTMLButtonElement>('[data-tab="edit"]')?.focus({ preventScroll: true });
  };
  app.querySelector('#discard-preview')?.addEventListener('click', discard);
  app.querySelector('#undo-highlight')?.addEventListener('click', () => {
    if (previousEdit === null) return;
    original = previousEdit;
    previousEdit = null;
    discard();
  });
  const panel = app.querySelector<HTMLDetailsElement>('#style-guide');
  if (panel) bindStyleGuide(panel, styleRules, (rules, action, message) => {
    const accepted = validateStyleRules(rules);
    const next = action === 'merge' ? mergeStyleRules(styleRules, accepted) : accepted;
    deviceStore().setItem(STYLE_GUIDE_KEY, JSON.stringify(next));
    styleRules = next;
    styleMessage = message;
    rewriteResult = null;
    artifactResult = false;
    result = '';
    lastClean = null;
    scan();
    app.querySelector<HTMLInputElement>('#style-guide input[name="find"]')?.focus({ preventScroll: true });
  });
  const resetEditorialPreview = () => {
    if (artifactResult) {
      artifactResult = false;
      rewriteResult = null;
      result = '';
      activeTab = 'xray';
    }
    scan();
  };
  app.querySelector<HTMLSelectElement>('#editorial-language')?.addEventListener('change', event => {
    const value = (event.currentTarget as HTMLSelectElement).value;
    if (!isLanguageOption(value) || value === language) return;
    language = value;
    resetEditorialPreview();
    app.querySelector<HTMLSelectElement>('#editorial-language')?.focus({ preventScroll: true });
  });
  const guide = app.querySelector<HTMLElement>('[data-cleanup-guide]');
  if (guide) bindCleanupGuide(guide, guideState, plan => {
    if (plan.route.input === 'local image') { window.location.assign(plan.route.href); return; }
    ({ language, intensity, register } = plan.settings);
    if (original) activeTab = 'xray';
    resetEditorialPreview();
    app.querySelector<HTMLSelectElement>('#editorial-language')?.focus({ preventScroll: true });
  });
  app.querySelector<HTMLSelectElement>('#editorial-register')?.addEventListener('change', event => {
    const value = (event.currentTarget as HTMLSelectElement).value;
    if (!isRegister(value) || value === register) return;
    register = value;
    if (artifactResult && rewriteResult) {
      const beforeScore = auditWriting(original, 'auto', styleRules, register, editorialOptions()).score;
      const afterScore = auditWriting(result, 'auto', styleRules, register, editorialOptions()).score;
      rewriteResult = { ...rewriteResult, beforeScore, afterScore, scoreDelta: beforeScore - afterScore };
    }
    scan();
    app.querySelector<HTMLSelectElement>('#editorial-register')?.focus({ preventScroll: true });
  });
  const promptPreview = app.querySelector<HTMLDetailsElement>('.editorial-prompt');
  bindVoicePanel(promptPreview);
  promptPreview?.addEventListener('toggle', () => {
    if (promptPreview.open) updatePromptPreview(promptPreview);
  });
  app.querySelector('#copy-prompt')?.addEventListener('click', () => {
    if (!tellAudit || stale) return;
    void copyText(buildEditorialPrompt(original, tellAudit, { voiceFingerprint, mode: editorialOptions().mode }), status, 'Humanizer prompt copied.');
  });
  app.querySelector('#copy-clean')?.addEventListener('click', () => void copyText(result, status, 'Clean text copied.'));
  app.querySelectorAll<HTMLButtonElement>('[data-download-as]').forEach(button => {
    button.addEventListener('click', () => downloadText(resultName(sourceName, button.dataset.downloadAs === 'md'), result));
  });
  app.querySelector<HTMLInputElement>('#flagship-markdown')?.addEventListener('change', event => {
    flagshipMarkdown = (event.currentTarget as HTMLInputElement).checked;
    if (artifactResult) {
      result = '';
      artifactResult = false;
      activeTab = 'edit';
      render();
      app.querySelector<HTMLInputElement>('#flagship-markdown')?.focus({ preventScroll: true });
    }
  });
}
function bind(){if(flagship)bindFlagship();const editor=document.querySelector<HTMLTextAreaElement>('#editor'); editor?.addEventListener('input',onEditorInput);
if (flagship) editor?.addEventListener('paste', event => {
  const html = event.clipboardData?.getData('text/html');
  if (!html) return;
  const text = plainTextFromHtml(html);
  if (!text && event.clipboardData?.getData('text/plain')) return;
  event.preventDefault();
  editor.setRangeText(text, editor.selectionStart, editor.selectionEnd, 'end');
  onEditorInput();
}); editor?.addEventListener('scroll',syncScroll); editor?.addEventListener('click',onCursor); editor?.addEventListener('select',onCursor); editor?.addEventListener('compositionstart',()=>{composing=true;if(rescanTimer!==undefined){clearTimeout(rescanTimer);rescanTimer=undefined;}}); editor?.addEventListener('compositionend',()=>{composing=false;onEditorInput()});
document.querySelector('#clear')?.addEventListener('click',clearAll);document.querySelector('#rescan')?.addEventListener('click',()=>scan());document.querySelector('#hide')?.addEventListener('change',e=>{showHighlights=!(e.target as HTMLInputElement).checked;render()});
document.querySelectorAll<HTMLInputElement>('[data-option]').forEach(i=>i.onchange=()=>{opts[i.dataset.option as keyof CleanOptions]=i.checked;render()});document.querySelector('#clean')?.addEventListener('click',()=>withCurrentPro(()=>doClean()));document.querySelector('#mobile-clean')?.addEventListener('click',()=>withCurrentPro(()=>doClean()));document.querySelector('#high')?.addEventListener('click',()=>withCurrentPro(()=>doClean(true)));document.querySelector('#copy')?.addEventListener('click',()=>{navigator.clipboard?.writeText(result);const btn=document.querySelector<HTMLButtonElement>('#copy');if(btn){btn.textContent='Copied ✓';setTimeout(()=>{if(btn.isConnected)btn.textContent='Copy result';},1600);}});document.querySelector('#download')?.addEventListener('click',()=>{if(result)downloadText(resultName(sourceName,!opts.plainText),result);});document.querySelector('#restore')?.addEventListener('click',()=>{artifactResult=false;result='';lastClean=null;preview=false;activeTab='edit';render()});
const input=document.querySelector<HTMLInputElement>('#file-input'), zone=document.querySelector<HTMLElement>('#dropzone'), pick=()=>input?.click?.();
document.querySelector('#browse-draft')?.addEventListener('click',pick);
zone?.addEventListener('click',pick);zone?.addEventListener('keydown',e=>{ if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();} });
input?.addEventListener('change',()=>{ const files=input.files?Array.from(input.files):[]; input.value=''; if(files.length)void acceptFiles(files); });
document.querySelector('#batch-clean')?.addEventListener('click',()=>withCurrentPro(cleanAllFiles));document.querySelector('#batch-merge')?.addEventListener('click',()=>{ const done=batch.filter(item=>item.cleaned || item.processed?.text !== undefined); if(done.length)downloadText(mergeName(done.map(item=>item.name),!opts.plainText),mergeCleaned(done.map(item=>({name:item.name,text:item.processed?.text ?? item.cleaned!.text})))); });document.querySelector('#batch-zip')?.addEventListener('click', () => {
 const encoder = new TextEncoder();
 const entries = batch.flatMap(item => item.processed ? [{
   name: cleanedName(item.name, true), bytes: item.processed.bytes ?? encoder.encode(item.processed.text),
 }] : []);
 if (entries.length >= 2) downloadBlob('noaitell-cleaned.zip',new Blob([new Uint8Array(zipCleanedFiles(entries))],{type:'application/zip'}));
});document.querySelector('#batch-report')?.addEventListener('click',()=>downloadText('noaitell-report.txt',batchReport(batch)));document.querySelector('#batch-clear')?.addEventListener('click',()=>{batch=[];render()});
app.onclick=onClickDelegated; app.onmouseover=onHover; app.onmouseout=onHoverOut; app.onmousemove=(e:MouseEvent)=>{pointerX=e.clientX;pointerY=e.clientY;}; app.addEventListener('focusin',onFocusIn);
// The whole workbench accepts file drops; text dragged inside the editor keeps its normal behaviour.
app.ondragover=e=>{ if(!hasFiles(e))return; e.preventDefault(); zone?.classList.add('dragging'); };
app.ondragleave=e=>{ if(e.relatedTarget&&app.contains?.(e.relatedTarget as Node))return; zone?.classList.remove('dragging'); };
app.ondrop=e=>{ if(!hasFiles(e))return; e.preventDefault(); zone?.classList.remove('dragging'); const files=e.dataTransfer?.files; if(files?.length)void acceptFiles(Array.from(files)); };
if(typeof window!=='undefined')window.onresize=syncScroll;}
onProAccessChange(() => {
  if (hasPro() && batch.some(item => item.status === 'skipped' && item.note === freeSkipReason(item.text))) {
    for (const item of batch) {
      if (item.status === 'skipped' && item.note === freeSkipReason(item.text)) {
        item.status = 'ready';
        item.note = '';
      }
    }
    render();
  } else paintProStatus(app);
});
scan();
