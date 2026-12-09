---
name: noaitell
description: "Audit English, Chinese, Japanese, Spanish, French and German drafts locally, prepare source-preserving edits for a publication venue, measure prose before and after editing, clean text or Word files, and inspect or scrub image metadata."
---

# NoAITell

Run the bundled script with Node.js 18 or newer. Drafts, samples and outputs
stay in the authorized local environment. The installer downloads the skill
once. Use `--clarify` offline to get three intake questions with defaults and a recommended workflow. The audit measures editorial cues and copy artifacts. Use it for editorial and document hygiene. It cannot determine authorship or help evade academic-integrity checks.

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
node "<skill_dir>/noaitell.mjs" --clarify --content-type wechat --lang zh --intensity deep
node "<skill_dir>/noaitell.mjs" audit draft.md --register editorial --lang auto
node "<skill_dir>/noaitell.mjs" audit draft.txt --register release-notes --mode deep
node "<skill_dir>/noaitell.mjs" audit draft.docx --register fiction --zh-variant zh-Hant
git diff --no-ext-diff origin/main...HEAD | node "<skill_dir>/noaitell.mjs" audit - --register pr-review
```

Standard input accepts UTF-8. Use `--lang auto|en|zh|ja|es|fr|de` with audit, clean, stylometry or compare. Select a language for very short or mixed drafts.
Chinese variant defaults to `auto`. Choose `--zh-variant zh-Hans` or `zh-Hant` when the intended convention is known.

Review `audit.matches`, `preservedNotes` and `authorGaps` together. Offsets
use zero-based UTF-16 units and UTF-8 bytes, with one-based line numbers.
Word locations refer to text extracted from supported body, header and
footer parts. A `coveredBy` cue shares its scoring interval with another cue.
Compare prose measures on the same draft, using the same register, mode and Chinese variant.

Choose the relevant reference for the edit.

- [Technical and PR](references/tech-pr.md) covers changelogs, incident reports, PR reviews, READMEs and procedures.
- [English editorial](references/en-editorial.md) covers general, editorial, social and fiction prose in English.
- [中文文风精修](references/zh-editorial.md) covers Chinese editorial structure and typography.

## Preserve information and voice

**Information Conservation Lock.** Preserve facts, numbers, dates, names,
attributions, citations, terminology and original uncertainty. A claim
qualified by “might” stays qualified. Preserve code blocks, inline code,
URLs, tables and quotes verbatim.

**Anti-Fake-Voice Guard.** Never invent first-person anecdotes such as “I have
seen this,” imply personal experience the source does not contain, force
contrarianism, perform candor, or adopt an artificial persona. Preserve
deliberate rough edges and precise domain terminology. Ask the author for
a real example when the article needs one.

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
node "<skill_dir>/noaitell.mjs" audit draft-a.md --register postmortem --mode deep --prompt
node "<skill_dir>/noaitell.mjs" audit draft-a.md --register editorial --prompt --voice-sample own-writing.txt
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

## Layer A → Layer B → Layer A again

Run this sequence for every editorial rewrite. Keep the original and use new
filenames at each stage. Markdown, UTF-8 text and Word drafts are supported.

1. **Layer A.** Run deterministic cleanup on the source before any model edits.
   The prompt command checks that the draft already passes this cleanup.
2. **Layer B.** Edit the Layer A derivative under both preservation guards.
   Save the revision as a separate local file.
3. **Layer A again.** Run the same cleanup on the revision to catch newly
   introduced English smart quotes, prose dashes and hidden Unicode. Review
   the final diff against the original for facts, quotations and intent.
   Cleanup preserves protected content and intentional regional typography.

```sh
node "<skill_dir>/noaitell.mjs" layer-a draft.md draft-a.md
node "<skill_dir>/noaitell.mjs" audit draft-a.md --register editorial --prompt
node "<skill_dir>/noaitell.mjs" layer-a draft-edited.md draft-final.md
node "<skill_dir>/noaitell.mjs" --compare draft.md draft-final.md --register editorial
```

Use `--stylometry draft.md` for one offline JSON report. `--compare` shows
both reports and after-minus-before changes. A final file needing Layer A
sets `layerA.status` to `needs_cleanup` and exits with status 1.
The English gauge covers 30-word MATTR, sentence-length CV, cadence cues per 100 words and a combined score.
Native Chinese reports Han-character cadence and n-grams from 60 Han characters. Japanese uses character cadence and register cues. Spanish, French and German use word cadence.
The report describes prose. Verify the facts directly.

## Standalone cleanup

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
