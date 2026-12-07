---
name: noaitell
description: "Run local editorial style cleanup and natural voice rewriting for English and Chinese drafts, Word files, README files, PR descriptions and Git diffs. Use when asked to audit phrasing, improve cadence, compare a house voice, remove copy artifacts, or inspect and scrub image metadata on-device."
---

# NoAITell

Use the bundled Node.js 18+ script in this skill directory. It reads local
files and standard input without installing dependencies or making network
requests. The installer downloads the skill once.

Keep drafts, reference samples and outputs in the user's authorized
environment. A score summarizes observable writing cues and artifacts.
Draw conclusions about the text itself and leave authorship unclaimed.

## Step 1 — Audit the draft

Identify the destination and reader. Pick the register that fits the draft.
Use the same register throughout a before-and-after comparison.

| Register | Use it for |
| --- | --- |
| `general` | General prose and mixed-purpose notes |
| `technical` | README, PR descriptions, changelogs, docs and SOPs |
| `editorial` | Columns, articles, essays and long-form blogs |
| `social` | Posts, newsletters and informal updates |

Replace `<skill_dir>` with the installed directory. Keep the quotes around
the path. Pass a specific document or use `-` for UTF-8 stdin.

```sh
node "<skill_dir>/noaitell.mjs" audit draft.md --register editorial
node "<skill_dir>/noaitell.mjs" audit notes.txt --register social
node "<skill_dir>/noaitell.mjs" audit manuscript.docx --register general
```

Read the JSON score, component weights, source locations and naturalness
dimensions. The five dimensions cover directness, rhythm, specificity,
structure and cleanliness. Check short drafts in context.

- Use `line` to locate the cue. `start` and `end` use UTF-16 units.
  `byteOffset` counts UTF-8 bytes. Offsets are zero-based and lines are one-based.
- A `coveredBy` cue shares a scoring interval with a structural rule.
  Review it as part of that passage.
- A Word audit reports positions in extracted text from supported body,
  header and footer parts. Compare source wording against the actual file.

## Step 2 — Open one reference

Choose a single guide for this pass. Technical purpose takes precedence
when selecting the guide for a mixed-language technical document.
For general, editorial and social prose, choose the dominant language.

- README, PR, technical prose or SOP → [Technical and PR](references/tech-pr.md).
- English prose → [English editorial](references/en-editorial.md).
- Chinese prose → [中文文风精修](references/zh-editorial.md).

For mixed-language prose, apply the selected guide to the primary language
and keep the original wording of other passages unless a change is warranted.
Use rule locations from the audit across the whole file.

## Step 3 — Rewrite and review

In Pass 1, read each flagged passage with its neighbors. Edit cues that
get in the reader's way. Preserve facts, claim scope, dates, quantities,
attributions, links, citations, quoted passages, code and exact terminology.
Where the source lacks a supporting detail, retain the uncertainty or ask
for the missing evidence.

In Pass 2, read the revision as a standalone draft. Look for remaining
formulaic phrasing or mechanical rhythm. Check whether each change made
a sentence clearer or helped the reader act. Compare the final text against
the source, including its code blocks and quotes. Return the requested
format and keep the original file available for comparison.

The CLI can prepare these instructions with draft-specific cues. The
output includes the source draft, so share it only in an authorized context.

```sh
node "<skill_dir>/noaitell.mjs" audit draft.md --register editorial --prompt
```

### Voice Matching

Use an approved English or Chinese sample from the same genre when the user
provides one. The CLI measures sentence lengths, short sentences, dash use,
and voice markers locally. The prompt includes only these style traits.

```sh
node "<skill_dir>/noaitell.mjs" audit draft.md --register editorial --prompt --voice-sample my-writing.txt
```

### Review a local PR and README

Check `git status --short` and use the actual PR base. For a PR based on
local `main`, the following reviews committed changes since the merge base.

```sh
git diff --no-ext-diff --stat main...HEAD
git diff --no-ext-diff main...HEAD | node "<skill_dir>/noaitell.mjs" audit - --register technical
node "<skill_dir>/noaitell.mjs" audit pr-description.md --register technical
```

Read the destination files and verify claims about behavior or tests against
the available evidence. Check working-tree and staged edits separately if
they are in scope.

## Step 4 — Re-audit the result

Run the same audit on the edited copy. Confirm the score dropped for the
addressed cues and inspect remaining matches. If a score remains high
because the context warrants a flagged phrase, report the exception.
Keep meaningful terms, valid procedures and purposeful voice intact.

### Write a reviewed derivative

Use cleanup when the user requests removal of stray invisible characters
or normalization of punctuation such as curly English quotes. The command
writes a new file, preserves Markdown syntax and refuses existing paths.
For Word it targets supported text runs. Review the output against the
original, including punctuation, line breaks and formatting.

```sh
node "<skill_dir>/noaitell.mjs" clean draft.md draft-cleaned.md
node "<skill_dir>/noaitell.mjs" clean manuscript.docx manuscript-cleaned.docx
node "<skill_dir>/noaitell.mjs" audit draft-cleaned.md --register editorial
```

## Image metadata

```sh
node "<skill_dir>/noaitell.mjs" image-inspect export.png
node "<skill_dir>/noaitell.mjs" image-strip ai-c2pa export.png export-cleaned.png
```

Use `ai-c2pa` for recognized generation fields and embedded C2PA, `gps`
for recognized location fields, or `all` for broad scrubbing with ICC
profiles kept. Inspect both copies and verify orientation and color in a
viewer. Keep signed originals when provenance matters. The picture data
can still contain a watermark.

## Maintenance

Run `npm ci --prefix web`, then `cd skill && npm ci && npm run build && npm test`
from the repository root. Keep the generated CLI beside this file and the
guides inside `references/` so the skills installer can copy all of them.
