// Purpose: Entry point for the GramDrishti vernacular translation system.
// Why it exists: Unifies dictionaries, types, lookup engine, and React hooks.
// Architecture fit: Zero-dependency translation module for apps/web-portal.

import { en } from './en';
import { hi } from './hi';
import { te } from './te';
import { mr } from './mr';
import {
  CanonicalDomainKey,
  DEFAULT_LANGUAGE,
  DomainTranslation,
  SupportedLanguage,
  TranslationDictionary,
} from './types';

export * from './types';
export { en } from './en';
export { hi } from './hi';
export { te } from './te';
export { mr } from './mr';

export const dictionaries: Record<SupportedLanguage, TranslationDictionary> = {
  en,
  hi,
  te,
  mr,
};

/**
 * Traverses a dictionary object by dot-delimited path.
 */
function getValueByPath(obj: unknown, path: string): string | undefined {
  if (!obj || typeof obj !== 'object') {
    return undefined;
  }
  const parts = path.split('.');
  let current: unknown = obj;
  for (const part of parts) {
    if (current && typeof current === 'object' && part in (current as Record<string, unknown>)) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return undefined;
    }
  }
  return typeof current === 'string' ? current : undefined;
}

/**
 * Replaces {param} placeholders with corresponding values.
 */
function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) {
    return template;
  }
  return Object.entries(params).reduce((acc, [key, val]) => {
    return acc.replace(new RegExp(`\\{${key}\\}`, 'g'), String(val));
  }, template);
}

/**
 * Translates a key path into the target language.
 * Cleanly falls back to English if the key is missing in the target language.
 * Returns fallback or empty string without throwing errors or exposing raw key strings if missing everywhere.
 */
export function translate(
  lang: SupportedLanguage,
  path: string,
  params?: Record<string, string | number>,
  fallback?: string,
): string {
  const currentDict = dictionaries[lang] ?? dictionaries[DEFAULT_LANGUAGE];
  let rawValue = getValueByPath(currentDict, path);

  // If missing in requested language, cleanly fall back to English
  if (rawValue === undefined && lang !== DEFAULT_LANGUAGE) {
    rawValue = getValueByPath(dictionaries[DEFAULT_LANGUAGE], path);
  }

  // If not found in English either, gracefully return fallback or empty string
  if (rawValue === undefined) {
    return fallback !== undefined ? interpolate(fallback, params) : '';
  }

  return interpolate(rawValue, params);
}

/**
 * Retrieves the localized presentation for a canonical domain key.
 * Preserves the canonical key contract while providing localized script.
 */
export function getLocalizedDomain(
  domain: CanonicalDomainKey,
  lang: SupportedLanguage,
): DomainTranslation {
  const dict = dictionaries[lang] ?? dictionaries[DEFAULT_LANGUAGE];
  const translated = dict.problem.domains[domain];
  if (translated) {
    return translated;
  }
  return dictionaries[DEFAULT_LANGUAGE].problem.domains[domain];
}

export { LanguageProvider, useTranslation, useLanguage, LanguageContext } from './context';
export type { LanguageContextValue } from './context';
