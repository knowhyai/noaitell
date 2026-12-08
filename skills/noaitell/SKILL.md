---
name: noaitell
description: "Audit English and Chinese drafts locally, prepare source-preserving edits for a publication venue, measure an author's voice, clean text or Word files, and inspect or scrub image metadata."
---

# NoAITell

Run the bundled script with Node.js 18 or newer. Drafts, samples and outputs
stay in the authorized local environment. The installer downloads the skill
once. The audit measures editorial cues and copy artifacts, with no claim
about who wrote the text.

## Audit by venue

| Register | Start with |
| --- | --- |
| `general` | The point of a mixed-purpose draft |
| `technical` | A concrete problem, constraint or procedure |
| `editorial` | The observation that drives the argument |
| `social` | A specific observation, useful question or example |
| `release-notes` | What changes for users |
| `pr-review` | The finding, with a file and line |
| `postmortem` | The affected service, time window and observed impact |
| `fiction` | A character acting, noticing or deciding |

Use **Safe** for routine review. It checks local cues, repeated contrast,
adjacent sentence frames and Chinese copy artifacts. Use **Deep** for
drafts that need structural work or evidence. It adds checks for stock
openings, generic endings and clusters of unsupported claims.

```sh
node "<skill_dir>/noaitell.mjs" audit draft.md --register editorial
node "<skill_dir>/noaitell.mjs" audit draft.txt --register release-notes --mode deep
node "<skill_dir>/noaitell.mjs" audit draft.docx --register fiction --zh-variant zh-Hant
git diff --no-ext-diff origin/main...HEAD | node "<skill_dir>/noaitell.mjs" audit - --register pr-review
```

Standard input accepts UTF-8. Chinese variant defaults to `auto`. Use
`zh-Hans` or `zh-Hant` when the intended convention is known.

Review `audit.matches`, `preservedNotes` and `authorGaps` together. Offsets
use zero-based UTF-16 units and UTF-8 bytes, with one-based line numbers.
Word locations refer to text extracted from supported body, header and
footer parts. A `coveredBy` cue shares its scoring interval with another cue.
Use cadence statistics as observations. Compare scores on the same draft,
register, mode and Chinese variant.

Choose the relevant reference for the edit.

- [Technical and PR](references/tech-pr.md) covers changelogs, incident reports, PR reviews, READMEs and procedures.
- [English editorial](references/en-editorial.md) covers general, editorial, social and fiction prose in English.
- [中文文风精修](references/zh-editorial.md) covers Chinese editorial structure and typography.

## Preserve information and voice

**Information Conservation Lock.** Preserve facts, numbers, dates, names,
attributions, citations, terminology and original uncertainty. A claim
qualified by “might” stays qualified. Preserve code blocks, inline code,
URLs, tables and quotes verbatim.

Keep purposeful metaphors, rhetorical questions, single inline lists,
passive voice with an unknown or irrelevant actor, legitimate sequences and
regional quotation marks. Decide if a cue gets in the reader’s way before
editing it.

Safe review uses two passes. Review the observed cues, then compare the
revision to the source. Deep review uses three passes.

1. Check venue and structure. Ask `[Author detail needed]` questions
   for missing evidence. Preserve the original scope while answers are pending.
2. Make the three to five highest-impact prose and rhythm edits when supported.
   Use fewer where appropriate.
3. Compare with the original for information conservation, protected spans
   and voice. Re-audit under the same settings.

```sh
node "<skill_dir>/noaitell.mjs" audit draft.md --register postmortem --mode deep --prompt
node "<skill_dir>/noaitell.mjs" audit draft.md --register editorial --prompt --voice-sample own-writing.txt
node "<skill_dir>/noaitell.mjs" voice-card sample1.md sample2.md --locale auto
```

### Voice Matching

Use author-owned excerpts with a comparable audience. A measured voice habit
takes precedence over a conflicting generic editing rule. The prompt contains
draft text and measured habits, so keep it in the authorized context.
The voice card accepts one to five UTF-8 files, up to 8,000 characters each
and 24,000 total. It reports rhythm and diction, plus a separate literal ban
list. Supply `--ban "phrase"` for each custom entry, up to 30. Copy
`portablePromptBlock` into the writer’s instructions and preserve the author’s
own intended phrasing and quotations.

### Review a local PR and README

Confirm the intended base and review scope before collecting the diff.
A PR review needs the post-change file, its path and relevant line numbers.
Use the diff to locate changes and read surrounding source when behavior
depends on context. Scope verification claims to the tests and environments
actually observed.

For release notes, check whether users need to change a setting or migrate.
For postmortems, keep timestamps, time zones, unresolved hypotheses and
follow-up owners together. List missing evidence as author questions.

## Mechanical cleanup

### Write a reviewed derivative

```sh
node "<skill_dir>/noaitell.mjs" clean draft.md draft-cleaned.md
node "<skill_dir>/noaitell.mjs" clean manuscript.docx manuscript-cleaned.docx
node "<skill_dir>/noaitell.mjs" image-inspect export.png
node "<skill_dir>/noaitell.mjs" image-strip ai-c2pa export.png export-cleaned.png
```

Text cleanup writes a new file and preserves Markdown syntax. Word cleanup
targets supported text runs. For images, use `ai-c2pa` for recognized
generation fields and embedded C2PA, `gps` for recognized location fields,
or `all` for broader scrubbing with ICC profiles kept. Verify orientation and
color, and keep signed originals when provenance matters.

## Maintenance

Run `npm ci --prefix web`, then `cd skill && npm ci && npm run build && npm test`
from the repository root. Ship the generated CLI with this file and the
`references/` directory.
