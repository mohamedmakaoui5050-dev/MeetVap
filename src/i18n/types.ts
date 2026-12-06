export const APP_LANGUAGES = ['ar'] as const;
export type AppLanguage = typeof APP_LANGUAGES[number];

export const LANGUAGE_PREFERENCES = ['ar'] as const;
export type LanguagePreference = typeof LANGUAGE_PREFERENCES[number];

export type TranslationValue = string | ((params: Record<string, string | number>) => string);
