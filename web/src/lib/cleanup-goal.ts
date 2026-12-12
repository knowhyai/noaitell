import { voiceGuard } from './voice-proof';
import { languageOptions, type LanguageOption } from '../engine/language';
import type { Register } from './editorial-rules';

export const contentTypes = ['email', 'essay', 'blog', 'wechat', 'code-pr', 'image-metadata'] as const;
export const cleanupIntensities = ['hard', 'balanced', 'deep'] as const;
export type ContentType = typeof contentTypes[number];
export type CleanupIntensity = typeof cleanupIntensities[number];
export type CleanupGoal = { contentType?: ContentType; language?: LanguageOption; intensity?: CleanupIntensity };

export const languageLabels: Record<LanguageOption, string> = {
  auto: 'Auto', en: 'EN', zh: '中文', ja: '日本語', es: 'ES', fr: 'FR', de: 'DE',
};
export const contentLabels: Record<ContentType, string> = {
  email: 'Email', essay: 'Essay', blog: 'Blog', wechat: 'Chinese WeChat post', 'code-pr': 'Code PR', 'image-metadata': 'Image metadata',
};
export const intensityLabels: Record<CleanupIntensity, string> = {
  hard: 'Hard tells only', balanced: 'Balanced', deep: 'Deep naturalize',
};
const registersByContent: Record<ContentType, Register> = {
  email: 'general', essay: 'editorial', blog: 'editorial', wechat: 'social', 'code-pr': 'technical', 'image-metadata': 'general',
};

export function clarifyCleanupGoal(input: CleanupGoal = {}) {
  const contentType = input.contentType ?? 'blog';
  const defaultLanguage = contentType === 'wechat' ? 'zh' : 'auto';
  const defaultIntensity = contentType === 'code-pr' || contentType === 'image-metadata' ? 'hard' : 'balanced';
  const language = input.language ?? defaultLanguage;
  const intensity = input.intensity ?? defaultIntensity;
  const register = registersByContent[contentType];
  const questions = [
    { field: 'contentType', question: 'What are you cleaning up?', default: 'blog', choices: contentTypes.map(value => ({ value, label: contentLabels[value] })) },
    { field: 'language', question: 'What language is it written in?', default: defaultLanguage, choices: languageOptions.map(value => ({ value, label: languageLabels[value] })) },
    { field: 'intensity', question: 'How much editing do you want?', default: defaultIntensity, choices: cleanupIntensities.map(value => ({ value, label: intensityLabels[value] })) },
  ];
  const route = contentType === 'image-metadata' ? {
    tool: 'image-inspect', arguments: {}, input: 'local image', href: '/remove-ai-metadata/',
    command: 'node noaitell.mjs image-inspect <image>',
  } : {
    tool: intensity === 'deep' ? 'build_editorial_prompt' : contentType === 'code-pr' && intensity === 'hard' ? 'audit_multilingual_text' : 'rewrite_ai_tells',
    arguments: { language, register, ...(intensity === 'deep' ? { mode: 'deep' } : { intensity }) },
    input: 'text', href: '/',
  };
  return { questions,
    ...(contentType !== 'image-metadata' && ['en', 'zh', 'auto'].includes(language)
      ? { voiceGuidance: voiceGuard(language === 'zh') } : {}),
    settings: { contentType, language, intensity, register }, route,
    missing: questions.filter(({ field }) => input[field as keyof CleanupGoal] === undefined).map(({ field }) => field) };
}
