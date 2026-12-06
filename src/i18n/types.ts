export const APP_LANGUAGES = ['ar'] as const;
export type AppLanguage = 'ar' | 'az' | 'de' | 'en' | 'es' | 'fr' | 'it' | 'pt' | 'pt-BR' | 'ru' | 'tr';

export const LANGUAGE_PREFERENCES = ['ar'] as const;
export type LanguagePreference = 'ar' | 'system';

export type TranslationValue = string | ((params: Record<string, string | number>) => string);
