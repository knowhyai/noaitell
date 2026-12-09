import type { LanguageOption } from '../engine/language';
import { auditWriting, replacementChoices } from './rewrite-engine';
import type { Register } from './editorial-rules';
import type { CleanupIntensity } from './cleanup-goal';

export function auditMultilingualText(text: string, language: LanguageOption = 'auto', register: Register = 'general',
  intensity: CleanupIntensity = 'balanced') {
  const audit = auditWriting(text, 'auto', [], register, { language, intensity, ...(intensity === 'deep' ? { mode: 'deep' } : {}) });
  const { sentenceCount, sentenceLengths, variance } = audit.rhythm;
  const mean = sentenceLengths.reduce((sum, words) => sum + words, 0) / Math.max(1, sentenceCount);
  return {
    ...audit, languageOption: language, intensity,
    cadence: { ...audit.rhythm, unit: 'word', burstinessCv: variance === null ? null : Math.sqrt(variance) / mean, ...audit.nativeCadence },
    matches: audit.matches.map(match => ({ ...match, rewriteOptions: replacementChoices(match) })),
  };
}
