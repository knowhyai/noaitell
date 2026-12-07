---
name: noaitell
description: "Audit AI writing patterns, invisible Unicode and formatting residue in local Markdown, text, Word files, PR descriptions and Git diffs. Inspect or scrub PNG, JPEG and WebP metadata. Use when the user wants local editorial review, voice matching, or a reviewed cleanup without uploading drafts or images."
---

# NoAITell

Use the bundled script in this skill directory with Node.js 18 or newer. It reads local files and standard input. The installation command downloads the skill once. The script itself uses no network services and needs no installation of dependencies.

## Audit before editing

Run commands from the working repository and replace `<skill_dir>` with the installed skill directory. Quote paths that contain spaces.

```sh
node "<skill_dir>/noaitell.mjs" audit draft.md
node "<skill_dir>/noaitell.mjs" audit notes.txt
node "<skill_dir>/noaitell.mjs" audit manuscript.docx
node "<skill_dir>/noaitell.mjs" image-inspect export.png
```

Report observations with their context and the limits of the reviewed document parts. A text score reflects rule hits and formatting. Use it to identify passages to review. Never claim it establishes authorship or proves that a person wrote the draft. Offsets in a DOCX audit refer to extracted text from supported body, header and footer parts. Keep field instructions, quoted material, and the original package available for comparison.

## Voice Matching

1. Ask for the local draft, its intended reader and one or two approved local samples in the same genre, when available. Use samples the user authorizes as references.
2. Audit the samples and the draft separately. Compare sentence lengths, repeated openers, terminology, punctuation, and how the author introduces an exception or asks the reader to act. Record concrete observations with short excerpts.
3. Propose small edits in context. Preserve facts, links, quotes, claims, tone and argument order. Confirm changes against the user's style sample. If no approved sample is available, report the patterns you see and ask which voice traits to prioritize before proposing stylistic edits.
4. Show the diff or a short before-and-after selection, including any change affecting meaning. Re-audit the approved copy for remaining artifacts and explain which findings you deliberately left in place. Keep stylistic judgment with the user.

The local script never calls a model. Agent judgment is a separate step. Keep private inputs within the user's authorized execution environment.

## Review a local PR and README

Start with `git status --short`. Choose the actual base branch supplied by the user. For an example based on local `main`:

```sh
git diff --no-ext-diff --stat main...HEAD
git diff --no-ext-diff main...HEAD -- README.md | node "<skill_dir>/noaitell.mjs" audit -
node "<skill_dir>/noaitell.mjs" audit README.md
node "<skill_dir>/noaitell.mjs" audit pr-description.md
```

Treat audit findings on a diff as pointers. Read the added prose in its destination file and review the actual code change for claims about behavior. The three-dot comparison covers committed changes since the merge base. Use `git diff` and `git diff --cached` separately when the user wants working-tree or staged changes. Verify README examples, user-visible behavior, upgrade instructions and the tests actually run. Keep local review read-only and share results only in the requested destination.

## Write a reviewed derivative

Use only after the user requests cleanup and understands its scope. This command normalizes punctuation and eligible invisible characters, preserving Markdown syntax and leaving phrase rewrites for review. Word changes target text runs in supported parts. Review punctuation, line breaks and visual formatting in the result.

```sh
node "<skill_dir>/noaitell.mjs" clean notes.txt notes-cleaned.txt
node "<skill_dir>/noaitell.mjs" clean draft.md draft-cleaned.md
node "<skill_dir>/noaitell.mjs" clean manuscript.docx manuscript-cleaned.docx
node "<skill_dir>/noaitell.mjs" image-strip ai-c2pa export.png export-cleaned.png
```

Image modes are `ai-c2pa` for recognized generation fields and embedded C2PA, `gps` for recognized location metadata, and `all` for broad scrubbing with ICC profiles kept. Inspect both the original and output, confirm orientation and color in the target viewer, and retain signed originals where provenance matters. Preserved image data can still carry a pixel watermark. Use a new destination. The script refuses to overwrite any existing file.

## Maintenance

Run `cd skill && npm ci && npm run build && npm test` from the repository root after installing the web workspace's locked dependencies with `npm ci --prefix web`. The generated `noaitell.mjs` bundles the shared workbench libraries with a local XML adapter. Keep it beside this file so the skills installer can copy the entire directory.
