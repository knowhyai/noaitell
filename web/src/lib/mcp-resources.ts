import { InvalidArguments } from './mcp-tools';
import { stylePacks } from './style-guide';
import { lexiconEntries } from './tell-lexicon';

export const scoringRubric = [
  '# AI Tell Score',
  'The score summarizes observed editorial cues and copy artifacts.',
  '- Invisible characters: 5 points per removable match, capped at 25.',
  '- Clichés: 2–4 points per scored match depending on register, capped at 40. A lexical match already covered by a structural cue adds zero points.',
  '- Punctuation: 1 point per uncovered match, capped at 15. The rewrite and batch tools also include rounded em-dash density in their existing score.',
  '- Structure: Register weights by cue, capped at 20. The audit scores repeated sentence frames and nearby contrasts in context. A sentence-length variance statistic describes rhythm separately.',
  'Safe mode reviews local structure and formatting. Deep mode adds stock openings, endings and author questions for unsupported claims. Read preservedNotes and the flagged spans in context before editing.',
  'Five naturalness indicators describe directness, rhythm, specificity, structure, and cleanliness on a 0–100 scale. Higher values indicate fewer observed cues.',
].join('\n\n');

const resources = [
  { uri: 'noaitell://lexicon/en', name: 'English lexicon', mimeType: 'application/json',
    description: 'English clichés, preferred wording and alternatives.', read: () => JSON.stringify(lexiconEntries('en')) },
  { uri: 'noaitell://lexicon/zh', name: 'Chinese lexicon', mimeType: 'application/json',
    description: 'Chinese clichés, preferred wording and alternatives.', read: () => JSON.stringify(lexiconEntries('zh')) },
  { uri: 'noaitell://presets/style-guides', name: 'Style guide presets', mimeType: 'application/json',
    description: 'Starter style rules for SaaS marketing and Chinese workplace writing.', read: () => JSON.stringify(stylePacks) },
  { uri: 'noaitell://rules/scoring', name: 'Scoring rubric', mimeType: 'text/markdown',
    description: 'How NoAITell calculates the AI Tell Score.', read: () => scoringRubric },
];

export const mcpResources = resources.map(({ uri, name, mimeType, description }) => ({ uri, name, mimeType, description }));

export function readMcpResource(uri: unknown) {
  const resource = resources.find(item => item.uri === uri);
  if (!resource) throw new InvalidArguments('Resource not found.');
  return { contents: [{ uri: resource.uri, mimeType: resource.mimeType, text: resource.read() }] };
}
