export const languages = ['en', 'zh', 'ja', 'es', 'fr', 'de'] as const;
export const languageOptions = ['auto', ...languages] as const;
export type AuditLanguage = typeof languages[number];
export type LanguageOption = typeof languageOptions[number];
export const isLanguageOption = (value: unknown): value is LanguageOption => languageOptions.some(option => option === value);

const stopwords = {
  en: 'the and is are of to in it for with this that from have you we they will was were should can would but not on at our their an by',
  es: 'el los las un una unos unas de del en es que se por para con como pero más también este esta estos estas hay son sus al hemos entre sobre hasta desde aquí hoy resumen',
  fr: 'le la les un une des du de en et est sont pour avec que qui dans sur par pas ne nous vous ce ces cette aux au il elle on mais aussi plus notre leur comme puis chez dont',
  de: 'der die das den dem des ein eine einer einem und ist sind mit für von zu auf im aus auch aber dass sich wir ihr sie ich nicht nur bei zum zur über durch nach als noch kann',
};
const dictionaries = Object.fromEntries(Object.entries(stopwords).map(([language, words]) =>
  [language, new Set(words.split(' '))])) as Record<keyof typeof stopwords, Set<string>>;
const distinctive = {
  en: /^(?:the|and|with|their|would|should|have|from|was|were|are|this)$/u,
  es: /^(?:también|más|pero|nuestro|nuestra|aunque|hoy|cada|porque|hemos|del|los|las|una|sino|cabe|destacar|día|conclusión|resumen|actual)$/u,
  fr: /^(?:les|une|nous|vous|chez|dont|sont|cette|dans|aussi|mais|avec|essentiel|évolution|résumé|joue|rôle)$/u,
  de: /^(?:der|die|das|und|für|nicht|sich|auch|darüber|hinaus|zweifellos|heutigen|wichtig|eine|beachten|zusammenfassend|lässt)$/u,
};

export function detectLanguage(text: string): AuditLanguage {
  const prose = text.replace(/```[^]*?```|~~~[^]*?~~~|`[^`\r\n]*`|(?:https?:\/\/|www\.)[^\s<>`。！？；，]+/gu, ' ').normalize('NFC');
  const kana = prose.match(/[\p{Script=Hiragana}\p{Script=Katakana}]/gu)?.length ?? 0;
  const han = prose.match(/\p{Script=Han}/gu)?.length ?? 0;
  const latin = prose.match(/\p{Script=Latin}/gu)?.length ?? 0;
  if (kana && (kana + han) * 2 >= latin && (kana >= 2 || kana + han >= 2 || !latin)) return 'ja';
  if (han && han * 2 >= latin) return 'zh';

  const scores = { en: 0, es: /[¿¡]/u.test(prose) ? 3 : 0, fr: 0, de: 0 };
  for (const word of new Set(prose.toLowerCase().match(/\p{Script=Latin}+/gu))) {
    for (const language of ['en', 'es', 'fr', 'de'] as const) {
      if (dictionaries[language].has(word)) scores[language]++;
      if (distinctive[language].test(word)) scores[language] += 2;
    }
    if (/[ñ]/u.test(word)) scores.es += 3;
    else if (/[áíóú]/u.test(word)) scores.es++;
    if (/[àâêèëîïôùûÿœç]/u.test(word)) scores.fr += 2;
    if (/[äöüß]/u.test(word)) scores.de += 2;
  }
  return (['es', 'fr', 'de'] as const).reduce<keyof typeof scores>((best, language) =>
    scores[language] >= 3 && scores[language] > scores[best] ? language : best, 'en');
}
