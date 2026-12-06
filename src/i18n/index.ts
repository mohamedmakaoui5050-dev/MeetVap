import { ar } from './ar';
import { APP_LANGUAGES, LANGUAGE_PREFERENCES } from './types';
import type { AppLanguage, LanguagePreference, TranslationValue } from './types';

export { APP_LANGUAGES, LANGUAGE_PREFERENCES } from './types';
export type { AppLanguage, LanguagePreference, TranslationValue } from './types';

const translations: Record<AppLanguage, Record<string, TranslationValue>> = { ar };

let currentLanguage: AppLanguage = 'ar';

export function getDeviceLanguage(): AppLanguage {
  return 'ar';
}

export function isLanguagePreference(value: string | null | undefined): value is LanguagePreference {
  return value === 'ar';
}

export function resolveLanguage(_preference: LanguagePreference): AppLanguage {
  return 'ar';
}

export function setI18nLanguage(_language: AppLanguage) {
  currentLanguage = 'ar';
}

export function getI18nLanguage() {
  return currentLanguage;
}

export function getLanguagePreferenceLabel(_preference: LanguagePreference) {
  return 'العربية';
}

export function getLanguagePreferenceFlag(_preference: LanguagePreference) {
  return '🇩🇿';
}

export function translate(key: string, params: Record<string, string | number> = {}, _language = currentLanguage) {
  const value = translations.ar[key] ?? key;
  return typeof value === 'function' ? value(params) : value;
}

export const t = translate;
