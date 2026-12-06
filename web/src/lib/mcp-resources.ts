import { InvalidArguments } from './mcp-tools';
import { stylePacks } from './style-guide';
import { lexiconEntries } from './tell-lexicon';

export const scoringRubric = [
  '# AI Tell Score',
  'The score describes surface cues; it does not estimate AI authorship.',
  '- Invisible characters: 5 points per removable match, capped at 25.',
  '- Clichés: 4 points per match, capped at 40. Custom matches count when rules are supplied to a rewrite.',
  '- Punctuation: 1 point per match plus rounded em dashes per 100 words, capped at 15.',
  '- Structure: 5 points per cue, capped at 20. Low variance means three or more sentences with word-count variance at most 2.',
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
