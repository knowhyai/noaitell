import { InvalidArguments } from './mcp-tools';
import { stylePacks } from './style-guide';
import { lexiconEntries } from './tell-lexicon';

export const scoringRubric = [
  '# AI Tell Score',
  'The score describes surface cues; it does not estimate AI authorship.',
  '- Invisible characters: 5 points per removable match, capped at 25.',
  '- Clichés: 3–4 points per scored match depending on register, capped at 40. A lexical match already covered by a structural cue adds zero points.',
  '- Punctuation: 1 point per uncovered match plus the rounded density of uncovered em dashes per 100 words, capped at 15.',
  '- Structure: Register weights by cue, capped at 20. Technical allows procedural steps. Low variance means at least three sentences with word-count variance at most 2.',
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
