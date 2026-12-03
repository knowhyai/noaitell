import type { Finding } from './engine';
import { trackingKeys } from './engine/links';

// Presentation only. The shared engine's reports remain byte-for-byte compatible
// with the extension, CLI skill and golden corpus, including Chinese inputs.
export const findingCopy: Record<string, readonly [string, string]> = {
  CHAR01: ['Invisible or unusual space character', 'Hidden characters can disrupt copying, search and layout. Cleaning preserves joiners needed by emoji and writing systems.'],
  CHAR02: ['Mixed-script lookalike', 'This word mixes visually similar letters from different scripts. Review it before choosing to normalize lookalikes.'],
  MD01: ['Markdown formatting', 'Visible Markdown markers can be removed in plain-text mode. Choose Keep Markdown to preserve the structure.'],
  LINK01: ['Tracking parameters', 'Only known tracking parameters are removed; functional parameters are preserved in Keep Markdown mode.'],
  CITE01: ['Citation marker', 'This may refer to a legitimate source. Review the reference; citations are never removed automatically.'],
  WS01: ['Extra whitespace', 'Cleaning collapses extra spaces and blank lines while preserving leading indentation.'],
  PUNC01: ['Typography character', 'Curly quotes, dashes and ellipses are legitimate punctuation. Enable Normalize English punctuation if your publishing style calls for simpler characters.'],
  EN01: ['Not just X, but Y', 'This paired contrast can make an ordinary statement sound inflated. Review whether the emphasis serves your meaning.'],
  EN02: ["It’s not about X, it’s about Y", 'This corrective contrast is a common rhetorical frame. Review whether it makes a useful distinction.'],
  EN03: ['From X to Y', 'Review whether this range describes something concrete or adds unnecessary emphasis.'],
  EN04: ['Three-part repetition', 'Short parallel sentences can sound formulaic. Review whether the repetition is intentional.'],
  EN05: ['Formulaic introduction', 'An invitation to explore a topic can delay the main point. Consider starting with the specific information instead.'],
  EN06: ['Formulaic conclusion', 'Review whether this closing phrase adds anything to the conclusion.'],
  EN07: ['Repeated paragraph opening', 'Review whether the repeated opening helps the reader follow your argument.'],
  EN08: ['Generic scene-setting', 'This broad opening may be clearer with specific context, evidence or a date.'],
  EN09: ['Abstract noun list', 'Review whether concrete details would make this list more informative.'],
  EN10: ['Introductory filler', 'Consider stating the fact directly, unless this emphasis is necessary in context.'],
  EN11: ['Generic importance claim', 'Consider describing the specific contribution instead of asserting importance.'],
  EN12: ['Testament phrase', 'Review whether concrete evidence would express this point more clearly.'],
  EN13: ['Audience-framing introduction', 'Review whether listing audiences is useful or delays the main point.'],
  ZH01: ['Paired emphasis in Chinese', 'This paired structure escalates a claim. Review whether the emphasis is intentional and supported.'],
  ZH02: ['Corrective contrast in Chinese', 'Review whether this contrast expresses a useful factual distinction.'],
  ZH03: ['Parallel escalation in Chinese', 'Review whether the parallel structure clarifies the message or adds unnecessary emphasis.'],
  ZH04: ['Generic scene-setting in Chinese', 'Consider replacing broad background language with specific context or evidence.'],
  ZH05: ['Broad emphasis in Chinese', 'Review whether the emphasized claim is supported by concrete evidence.'],
  ZH06: ['Formulaic conclusion in Chinese', 'Review whether this closing phrase is needed in the final paragraph.'],
  ZH07: ['Repeated paragraph frame in Chinese', 'Several adjacent paragraphs use the same opening frame. Review whether the structure is deliberate.'],
  ZH08: ['Stacked four-character phrases', 'Review whether the sequence of set phrases communicates specific information.'],
  ZH09: ['Jargon in Chinese', 'Review whether a plain, specific expression would be clearer for your audience.'],
};

export function englishFinding(f: Finding): { label: string; why: string } {
  const [name, reason] = findingCopy[f.ruleId] ?? ['Text finding', 'Review this match in context. This finding does not establish AI authorship.'];
  // MD01 has three distinct names. Never fall back to unlocalized engine copy.
  const label = f.ruleId === 'MD01' && ['Markdown heading', 'Markdown bold', 'Markdown list'].includes(f.label) ? f.label : name;
  const keys = f.ruleId === 'LINK01' ? /\]\((.*)\)$/.exec(f.text)?.[1] : undefined;
  // Parameter names are source data; do not interpolate arbitrary URL text into UI copy.
  const tracking = keys ? trackingKeys(keys).filter(k => /^[a-z0-9_]+$/i.test(k)).join(', ') : '';
  return { label, why: `${f.category === 'pattern' ? `At character ${f.start + 1}: ` : ''}${reason}${tracking ? ` Detected: ${tracking}.` : ''}${f.category === 'pattern' ? ' Review only; your words are never rewritten automatically.' : ''}` };
}
