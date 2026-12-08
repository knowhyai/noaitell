# Technical writing and PR review

Use `technical` for a general technical draft, `pr-review` for a review,
`release-notes` for a changelog, and `postmortem` for an incident report.
A valid procedure can use numbered steps,
ordered dependencies or setup instructions. Preserve identifiers, flags,
units, paths, API names, compatibility claims, exact quotes, and code.

## Focus the edit

1. Lead with user impact in a release note, the finding and file:line in a PR review, or the observed impact and time window in a postmortem.
2. Explain observed behavior and the reason for the change when the source
   supplies them. Keep confirmed outcomes distinct from expected outcomes.
3. Make prerequisites and ordered steps explicit. Leave valid sequences in place.
4. List verification evidence with its actual environment, result and limit.
5. Keep bullets for actionable items. Use headings to make sections navigable.

## Pass / Fail review

| Check | Pass | Fail |
| --- | --- | --- |
| Purpose | The first paragraph identifies the change and its scope. | It promises a benefit without describing the change. |
| Evidence | Claims have traceable support in the source. | Unsupported performance or compatibility claims appear. |
| Procedures | Commands, order, prerequisites and effects agree with the source. | Reordering changes behavior or conceals an important dependency. |
| Fidelity | Code, links, references, terminology and quotes retain exact meaning and wording where required. | An edit alters a flag, reference, quoted claim or dependent step. |
| Verification | The text states what was run and its outcome. | It claims that work passed without evidence. |

Use Deep when the draft needs structural changes or a claim needs new
evidence. Ask the author for missing details. Verify exact wording of code,
URLs, quotes and tables, and re-audit with the same mode and register.

## Code & PR Review Cleanup

```sh
git diff --no-ext-diff | node "<skill_dir>/noaitell.mjs" audit - --register pr-review
node "<skill_dir>/noaitell.mjs" audit pr-description.md --register pr-review --mode deep --prompt
```

- Review `redundant-narrator-comment` when a newly added `//` or `#` comment restates the adjacent operation. For example, `// Increment counter` directly above `counter++` is a cue. Preserve comments that describe intent, constraints, or an edge case.
- Review `pr-claims` for unsupported promises in PR descriptions and README prose. Replace broad claims with the actual change, reason, and verification supported by the draft.
- Review `decorative-emoji-headings` when three or more Markdown headings in a document start with decorative emoji. The matching headings contribute one score for the group. Review the full document if the diff omits other headings.
- Read the audit's line numbers against the original input. In a unified diff, context can corroborate a cue and matches point to new lines. The audit gives review suggestions and leaves the patch intact.
