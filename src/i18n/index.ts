import { ar } from './ar';
import { az } from './az';
import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { pt } from './pt';
import { ptBR } from './ptBR';
import { ru } from './ru';
import { tr } from './tr';
import { APP_LANGUAGES, LANGUAGE_PREFERENCES } from './types';
import type { AppLanguage, LanguagePreference, TranslationValue } from './types';

export { APP_LANGUAGES, LANGUAGE_PREFERENCES } from './types';
export type { AppLanguage, LanguagePreference, TranslationValue } from './types';

const translations: Record<AppLanguage, Record<string, TranslationValue>> = {
  ar, az, de, en, es, fr, it, pt, 'pt-BR': ptBR, ru, tr,
};

let currentLanguage: AppLanguage = 'ar';

export function getDeviceLanguage(): AppLanguage { return 'ar'; }
export function isLanguagePreference(value: string | null | undefined): value is LanguagePreference { return value === 'ar' || value === 'system'; }
export function resolveLanguage(_preference: LanguagePreference): AppLanguage { return 'ar'; }
export function setI18nLanguage(_language: AppLanguage) { currentLanguage = 'ar'; }
export function getI18nLanguage() { return currentLanguage; }
export function getLanguagePreferenceLabel(_preference: LanguagePreference) { return 'العربية'; }
export function getLanguagePreferenceFlag(_preference: LanguagePreference) { return '🇩🇿'; }
export function translate(key: string, params: Record<string, string | number> = {}, _language = currentLanguage) {
  const value = translations.ar[key] ?? key;
  return typeof value === 'function' ? value(params) : value;
}
export const t = translate;
