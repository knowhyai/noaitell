# Technical writing and PR review

Use `--register technical`. A valid procedure can use numbered steps,
ordered dependencies or setup instructions. Preserve identifiers, flags,
units, paths, API names, compatibility claims, exact quotes, and code.

## Focus the edit

1. State the change or task. Remove a template opening when it delays the point.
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

In Pass 2 re-read the README or PR as its intended reader. If a factual
gap remains, flag it for the author. Re-run the audit at the same register.
