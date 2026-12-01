'use client';

// Purpose: React LanguageContext and useTranslation hook for GramDrishti.
// Why it exists: Provides reactive language state, cross-tab sync, and persistent preferences.
// Architecture fit: Connects typed translation dictionaries to React components.

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';
import {
  CANONICAL_DOMAINS,
  CanonicalDomainKey,
  DEFAULT_LANGUAGE,
  isSupportedLanguage,
  LANGUAGE_STORAGE_KEY,
  LanguageInfo,
  SUPPORTED_LANGUAGES,
  SupportedLanguage,
  TranslationDictionary,
} from './types';
import { dictionaries, getLocalizedDomain, translate } from './index';
import { VERNACULAR_GLOSSARY } from './glossary';

export interface LanguageContextValue {
  language: SupportedLanguage;
  setLanguage: (lang: SupportedLanguage) => void;
  t: (path: string, params?: Record<string, string | number>, fallback?: string) => string;
  dictionary: TranslationDictionary;
  supportedLanguages: readonly LanguageInfo[];
  canonicalDomains: readonly CanonicalDomainKey[];
  getDomainLabel: (domain: CanonicalDomainKey) => string;
  getDomainDescription: (domain: CanonicalDomainKey) => string;
}

export const LanguageContext = createContext<LanguageContextValue | null>(null);

function getInitialLanguage(): SupportedLanguage {
  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
      if (stored && isSupportedLanguage(stored)) {
        return stored;
      }
    } catch {
      // In private browsing or sandboxed environments, localStorage may throw
    }
  }
  return DEFAULT_LANGUAGE;
}

export function LanguageProvider({
  children,
  initialLanguage,
}: Readonly<{
  children: ReactNode;
  initialLanguage?: SupportedLanguage;
}>) {
  const [language, setLanguageState] = useState<SupportedLanguage>(
    initialLanguage && isSupportedLanguage(initialLanguage)
      ? initialLanguage
      : getInitialLanguage,
  );

  const setLanguage = useCallback((newLang: SupportedLanguage) => {
    if (!isSupportedLanguage(newLang)) {
      return;
    }
    setLanguageState(newLang);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(LANGUAGE_STORAGE_KEY, newLang);
      } catch {
        // Fallback gracefully on storage quota or access denial
      }
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = newLang;
      try {
        const langVal = newLang === 'en' ? '/en/en' : `/en/${newLang}`;
        document.cookie = `googtrans=${langVal}; path=/;`;
        if (typeof window !== 'undefined' && window.location.hostname) {
          document.cookie = `googtrans=${langVal}; domain=${window.location.hostname}; path=/;`;
        }
        const googleCombo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
        if (googleCombo) {
          googleCombo.value = newLang;
          googleCombo.dispatchEvent(new Event('change'));
        }
      } catch {
        // Fallback safely
      }
    }
  }, []);

  // Sync documentElement.lang and Google Translate cookie whenever language state changes
  useEffect(() => {
    if (typeof document === 'undefined') {
      return;
    }

    document.documentElement.lang = language;
    const langVal = language === 'en' ? '/en/en' : `/en/${language}`;

    try {
      document.cookie = `googtrans=${langVal}; path=/;`;
      if (typeof window !== 'undefined' && window.location.hostname) {
        document.cookie = `googtrans=${langVal}; domain=${window.location.hostname}; path=/;`;
        if (window.location.hostname.includes('.')) {
          document.cookie = `googtrans=${langVal}; domain=.${window.location.hostname}; path=/;`;
        }
      }
    } catch {
      // Ignore cookie errors
    }

    function triggerGoogleTranslate() {
      const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
      if (combo && combo.value !== language) {
        combo.value = language;
        combo.dispatchEvent(new Event('change'));
      }
    }

    triggerGoogleTranslate();
    const timeouts = [
      setTimeout(triggerGoogleTranslate, 200),
      setTimeout(triggerGoogleTranslate, 600),
      setTimeout(triggerGoogleTranslate, 1200),
      setTimeout(triggerGoogleTranslate, 2500),
    ];

    return () => {
      timeouts.forEach(clearTimeout);
    };
  }, [language]);

  // Sovereign Offline Vernacular Translation Engine
  useEffect(() => {
    if (typeof document === 'undefined') return;

    const originalTextMap = new WeakMap<Node, string>();
    const originalAttrMap = new WeakMap<Element, Record<string, string>>();
    const glossary = VERNACULAR_GLOSSARY[language] || {};
    const isVernacular = language !== 'en';

    function shouldSkip(node: Node): boolean {
      if (!node.parentElement) return false;
      const tag = node.parentElement.tagName.toLowerCase();
      if (tag === 'script' || tag === 'style' || tag === 'noscript') return true;
      if (node.parentElement.closest('.skiptranslate, .goog-te-banner-frame, #goog-gt-tt, .languageSelectorContainer')) return true;
      return false;
    }

    function translateTextNode(node: Node) {
      if (shouldSkip(node)) return;
      const current = node.nodeValue ?? '';
      const trimmed = current.trim();
      if (!trimmed) return;

      if (!originalTextMap.has(node)) {
        originalTextMap.set(node, current);
      }

      if (isVernacular) {
        // 1. Direct exact match
        if (glossary[trimmed]) {
          const match = current.match(/^(\s*)(.*?)(\s*)$/);
          const leading = match ? match[1] : '';
          const trailing = match ? match[3] : '';
          node.nodeValue = leading + glossary[trimmed] + trailing;
          return;
        }

        // 2. Colon-separated compound phrases (e.g., "Scope: PLATFORM" or "Uncertainty: low")
        if (trimmed.includes(':')) {
          const colonIdx = trimmed.indexOf(':');
          const prefix = trimmed.slice(0, colonIdx).trim();
          const suffix = trimmed.slice(colonIdx + 1).trim();
          const translatedPrefix = glossary[prefix] || prefix;
          const translatedSuffix = glossary[suffix] || suffix;
          if (translatedPrefix !== prefix || translatedSuffix !== suffix) {
            const match = current.match(/^(\s*)(.*?)(\s*)$/);
            const leading = match ? match[1] : '';
            const trailing = match ? match[3] : '';
            node.nodeValue = `${leading}${translatedPrefix}: ${translatedSuffix}${trailing}`;
            return;
          }
        }

        // 3. Arrow / separator phrases (e.g., "Recommendation → Root Cause → Evidence → Source IDs")
        if (trimmed.includes('→')) {
          const parts = trimmed.split('→').map((p) => p.trim());
          const translatedParts = parts.map((p) => glossary[p] || p);
          if (translatedParts.some((p, i) => p !== parts[i])) {
            node.nodeValue = translatedParts.join(' → ');
            return;
          }
        }
      } else {
        const orig = originalTextMap.get(node);
        if (orig !== undefined && node.nodeValue !== orig) {
          node.nodeValue = orig;
        }
      }
    }

    function translateAttributes(el: Element) {
      if (el.closest('.skiptranslate, .goog-te-banner-frame, .languageSelectorContainer')) return;
      const attrs = ['placeholder', 'aria-label', 'title'];
      for (const attr of attrs) {
        const val = el.getAttribute(attr);
        if (!val) continue;
        const trimmed = val.trim();
        let elMap = originalAttrMap.get(el);
        if (!elMap) {
          elMap = {};
          originalAttrMap.set(el, elMap);
        }
        if (!(attr in elMap)) {
          elMap[attr] = val;
        }

        if (isVernacular) {
          if (glossary[trimmed]) {
            el.setAttribute(attr, glossary[trimmed]);
          }
        } else if (elMap[attr]) {
          el.setAttribute(attr, elMap[attr]);
        }
      }
    }

    function walk(root: Node) {
      if (root.nodeType === Node.TEXT_NODE) {
        translateTextNode(root);
      } else if (root.nodeType === Node.ELEMENT_NODE) {
        translateAttributes(root as Element);
        for (let i = 0; i < root.childNodes.length; i++) {
          walk(root.childNodes[i]);
        }
      }
    }

    if (!isVernacular) {
      return;
    }

    walk(document.body);

    let frameId: number | null = null;
    const observer = new MutationObserver((mutations) => {
      if (frameId) cancelAnimationFrame(frameId);
      frameId = requestAnimationFrame(() => {
        for (const mutation of mutations) {
          if (mutation.type === 'childList') {
            mutation.addedNodes.forEach(walk);
          } else if (mutation.type === 'characterData' && mutation.target) {
            translateTextNode(mutation.target);
          }
        }
      });
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => {
      observer.disconnect();
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [language]);

  // Listen for cross-tab storage events to maintain multi-tab synchronization
  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key === LANGUAGE_STORAGE_KEY && event.newValue) {
        if (isSupportedLanguage(event.newValue)) {
          setLanguageState(event.newValue);
          if (typeof document !== 'undefined') {
            document.documentElement.lang = event.newValue;
          }
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => {
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const t = useCallback(
    (path: string, params?: Record<string, string | number>, fallback?: string) => {
      return translate(language, path, params, fallback);
    },
    [language],
  );

  const getDomainLabel = useCallback(
    (domain: CanonicalDomainKey) => {
      return getLocalizedDomain(domain, language).label;
    },
    [language],
  );

  const getDomainDescription = useCallback(
    (domain: CanonicalDomainKey) => {
      return getLocalizedDomain(domain, language).description;
    },
    [language],
  );

  const contextValue = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage,
      t,
      dictionary: dictionaries[language] ?? dictionaries[DEFAULT_LANGUAGE],
      supportedLanguages: SUPPORTED_LANGUAGES,
      canonicalDomains: CANONICAL_DOMAINS,
      getDomainLabel,
      getDomainDescription,
    }),
    [language, setLanguage, t, getDomainLabel, getDomainDescription],
  );

  return (
    <LanguageContext.Provider value={contextValue}>
      {children}
    </LanguageContext.Provider>
  );
}

/**
 * Hook to access vernacular translations and language state.
 * Gracefully provides default English fallback if used outside LanguageProvider.
 */
export function useTranslation(): LanguageContextValue {
  const context = useContext(LanguageContext);
  if (context) {
    return context;
  }

  // Graceful standalone fallback (e.g., isolated testing or unmounted provider)
  return {
    language: DEFAULT_LANGUAGE,
    setLanguage: () => {},
    t: (path: string, params?: Record<string, string | number>, fallback?: string) =>
      translate(DEFAULT_LANGUAGE, path, params, fallback),
    dictionary: dictionaries[DEFAULT_LANGUAGE],
    supportedLanguages: SUPPORTED_LANGUAGES,
    canonicalDomains: CANONICAL_DOMAINS,
    getDomainLabel: (domain: CanonicalDomainKey) =>
      getLocalizedDomain(domain, DEFAULT_LANGUAGE).label,
    getDomainDescription: (domain: CanonicalDomainKey) =>
      getLocalizedDomain(domain, DEFAULT_LANGUAGE).description,
  };
}

export const useLanguage = useTranslation;
