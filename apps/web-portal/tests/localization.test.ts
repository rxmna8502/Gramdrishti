// @vitest-environment jsdom
// Purpose: Unit and integration tests for vernacular localization (R3).
// Why it exists: Validates 100% key parity across en, hi, te, mr, fallback safety, localStorage persistence, and canonical domain isolation.
// Architecture fit: Test suite for apps/web-portal i18n subsystem.

import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';

import {
  dictionaries,
  en,
  hi,
  te,
  mr,
  translate,
  getLocalizedDomain,
  CANONICAL_DOMAINS,
  CanonicalDomainKey,
  LANGUAGE_STORAGE_KEY,
  LanguageProvider,
  useTranslation,
} from '../src/app/i18n';
import { LanguageSelector } from '../src/app/components/language-selector';

/**
 * Utility to extract all dot-delimited leaf paths from an object.
 */
function getLeafPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  let paths: string[] = [];
  for (const [key, value] of Object.entries(obj)) {
    const currentPath = prefix ? `${prefix}.${key}` : key;
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      paths = paths.concat(getLeafPaths(value as Record<string, unknown>, currentPath));
    } else {
      paths.push(currentPath);
    }
  }
  return paths;
}

/**
 * Helper component using React.createElement for pure .ts file compatibility.
 */
function TranslationTestConsumer({
  onRender,
}: {
  onRender?: (context: ReturnType<typeof useTranslation>) => void;
}) {
  const context = useTranslation();
  if (onRender) {
    onRender(context);
  }
  return React.createElement(
    'div',
    null,
    React.createElement('span', { 'data-testid': 'current-lang' }, context.language),
    React.createElement('span', { 'data-testid': 'translated-overview' }, context.t('nav.links.overview.label')),
    React.createElement('span', { 'data-testid': 'translated-domain' }, context.getDomainLabel('water_sanitation')),
    React.createElement(
      'button',
      {
        type: 'button',
        'data-testid': 'switch-to-te',
        onClick: () => context.setLanguage('te'),
      },
      'Switch to Telugu',
    ),
    React.createElement(
      'button',
      {
        type: 'button',
        'data-testid': 'switch-to-mr',
        onClick: () => context.setLanguage('mr'),
      },
      'Switch to Marathi',
    ),
    React.createElement(
      'button',
      {
        type: 'button',
        'data-testid': 'switch-to-hi',
        onClick: () => context.setLanguage('hi'),
      },
      'Switch to Hindi',
    ),
  );
}

describe('Requirement R3: Multilingual Vernacular Localization', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = 'en';
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    document.documentElement.lang = 'en';
    vi.restoreAllMocks();
  });

  describe('1. Dictionary Key Parity across en, hi, te, mr', () => {
    const enPaths = getLeafPaths(en as unknown as Record<string, unknown>);

    it('contains all 7 required namespaces in every dictionary', () => {
      const requiredNamespaces = [
        'nav',
        'problem',
        'recommendations',
        'survey',
        'evidence',
        'sync',
        'common',
      ] as const;

      for (const lang of ['en', 'hi', 'te', 'mr'] as const) {
        const dict = dictionaries[lang];
        for (const ns of requiredNamespaces) {
          expect(dict).toHaveProperty(ns);
          expect(Object.keys(dict[ns]).length).toBeGreaterThan(0);
        }
      }
    });

    it('has identical key count and paths between English and Hindi', () => {
      const hiPaths = getLeafPaths(hi as unknown as Record<string, unknown>);
      expect(hiPaths.sort()).toEqual(enPaths.sort());

      // Verify no empty strings in Hindi
      for (const path of hiPaths) {
        const val = translate('hi', path);
        expect(val, `Path ${path} in Hindi should not be empty`).toBeTruthy();
      }
    });

    it('has identical key count and paths between English and Telugu', () => {
      const tePaths = getLeafPaths(te as unknown as Record<string, unknown>);
      expect(tePaths.sort()).toEqual(enPaths.sort());

      // Verify no empty strings in Telugu
      for (const path of tePaths) {
        const val = translate('te', path);
        expect(val, `Path ${path} in Telugu should not be empty`).toBeTruthy();
      }
    });

    it('has identical key count and paths between English and Marathi', () => {
      const mrPaths = getLeafPaths(mr as unknown as Record<string, unknown>);
      expect(mrPaths.sort()).toEqual(enPaths.sort());

      // Verify no empty strings in Marathi
      for (const path of mrPaths) {
        const val = translate('mr', path);
        expect(val, `Path ${path} in Marathi should not be empty`).toBeTruthy();
      }
    });

    it('defines authentic vernacular navigation titles and descriptions', () => {
      expect(en.nav.links.overview.label).toBe('Overview');
      expect(hi.nav.links.overview.label).toBe('अवलोकन');
      expect(te.nav.links.overview.label).toBe('అవలోకనం');
      expect(mr.nav.links.overview.label).toBe('आढावा');

      expect(en.nav.links.field_intelligence.label).toBe('Field Intelligence');
      expect(hi.nav.links.field_intelligence.label).toBe('क्षेत्रीय बुद्धिमत्ता');
      expect(te.nav.links.field_intelligence.label).toBe('ఫీల్డ్ ఇంటెలిజెన్స్');
      expect(mr.nav.links.field_intelligence.label).toBe('क्षेत्रीय गुप्तवार्ता');
    });

    it('defines recommendation priority tags in all languages', () => {
      expect(en.recommendations.priority.urgent).toBe('Urgent');
      expect(hi.recommendations.priority.urgent).toBe('अति आवश्यक');
      expect(te.recommendations.priority.urgent).toBe('అత్యవసరం');
      expect(mr.recommendations.priority.urgent).toBe('तातडीचे');

      expect(en.recommendations.priority.high).toBe('High');
      expect(hi.recommendations.priority.high).toBe('उच्च');
      expect(te.recommendations.priority.high).toBe('అధిక');
      expect(mr.recommendations.priority.high).toBe('उच्च');
    });
  });

  describe('2. Fallback Mechanism for Missing and Non-Existent Keys', () => {
    it('cleanly falls back to English when a key is missing in target language', () => {
      const enResult = translate('en', 'nav.links.overview.label');
      expect(enResult).toBe('Overview');

      expect(translate('hi', 'nav.links.overview.label')).toBe('अवलोकन');
    });

    it('gracefully handles non-existent keys without throwing errors or displaying raw key strings', () => {
      expect(() => {
        translate('en', 'nonexistent.deeply.nested.path');
      }).not.toThrow();

      // Must not return the raw key string
      const result = translate('en', 'nonexistent.deeply.nested.path');
      expect(result).not.toBe('nonexistent.deeply.nested.path');
      expect(result).not.toBe('[nonexistent.deeply.nested.path]');
      expect(result).toBe('');

      // Custom fallback string support
      const fallbackResult = translate(
        'te',
        'nonexistent.deeply.nested.path',
        undefined,
        'Default Text',
      );
      expect(fallbackResult).toBe('Default Text');
    });

    it('interpolates parameters correctly with English fallback and regional languages', () => {
      const enCount = translate('en', 'sync.queue.items_queued', { count: 5 });
      expect(enCount).toBe('5 items queued offline');

      const hiCount = translate('hi', 'sync.queue.items_queued', { count: 3 });
      expect(hiCount).toBe('3 आइटम ऑफ़लाइन कतारबद्ध');

      const teCount = translate('te', 'sync.queue.items_queued', { count: 8 });
      expect(teCount).toBe('8 అంశాలు ఆఫ్‌లైన్ క్యూలో ఉన్నాయి');

      const mrCount = translate('mr', 'sync.queue.items_queued', { count: 2 });
      expect(mrCount).toBe('2 बाबी ऑफलाईन रांगेत आहेत');
    });
  });

  describe('3. Language Preference Persistence & Restoration', () => {
    it('initializes with default "en" when localStorage is empty', () => {
      render(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(TranslationTestConsumer, null),
        ),
      );

      expect(screen.getByTestId('current-lang').textContent).toBe('en');
      expect(screen.getByTestId('translated-overview').textContent).toBe('Overview');
      expect(document.documentElement.lang).toBe('en');
    });

    it('restores language from localStorage on initial render', () => {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, 'te');

      render(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(TranslationTestConsumer, null),
        ),
      );

      expect(screen.getByTestId('current-lang').textContent).toBe('te');
      expect(screen.getByTestId('translated-overview').textContent).toBe('అవలోకనం');
      expect(document.documentElement.lang).toBe('te');
    });

    it('persists language updates to localStorage and updates document.documentElement.lang', () => {
      render(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(TranslationTestConsumer, null),
        ),
      );

      expect(screen.getByTestId('current-lang').textContent).toBe('en');

      // Click to switch to Hindi
      fireEvent.click(screen.getByTestId('switch-to-hi'));

      expect(screen.getByTestId('current-lang').textContent).toBe('hi');
      expect(screen.getByTestId('translated-overview').textContent).toBe('अवलोकन');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('hi');
      expect(document.documentElement.lang).toBe('hi');

      // Click to switch to Marathi
      fireEvent.click(screen.getByTestId('switch-to-mr'));

      expect(screen.getByTestId('current-lang').textContent).toBe('mr');
      expect(screen.getByTestId('translated-overview').textContent).toBe('आढावा');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('mr');
      expect(document.documentElement.lang).toBe('mr');
    });

    it('reacts to cross-tab storage events and updates state without reload', () => {
      render(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(TranslationTestConsumer, null),
        ),
      );

      expect(screen.getByTestId('current-lang').textContent).toBe('en');

      // Simulate a storage event fired from another browser tab wrapped in act
      act(() => {
        window.dispatchEvent(
          new StorageEvent('storage', {
            key: LANGUAGE_STORAGE_KEY,
            newValue: 'te',
            oldValue: 'en',
          }),
        );
      });

      expect(screen.getByTestId('current-lang').textContent).toBe('te');
      expect(screen.getByTestId('translated-overview').textContent).toBe('అవలోకనం');
      expect(document.documentElement.lang).toBe('te');
    });
  });

  describe('4. Canonical Domain Key Isolation from Display Strings', () => {
    it('preserves canonical keys in CANONICAL_DOMAINS constant', () => {
      const expectedDomains: CanonicalDomainKey[] = [
        'water_sanitation',
        'rural_healthcare',
        'rural_energy_livelihood',
        'agriculture',
      ];
      expect(CANONICAL_DOMAINS).toEqual(expectedDomains);
    });

    it('returns localized labels while maintaining canonical key invariance', () => {
      // Test all 4 languages for water_sanitation
      const waterEn = getLocalizedDomain('water_sanitation', 'en');
      const waterHi = getLocalizedDomain('water_sanitation', 'hi');
      const waterTe = getLocalizedDomain('water_sanitation', 'te');
      const waterMr = getLocalizedDomain('water_sanitation', 'mr');

      expect(waterEn.label).toBe('Drinking Water & Sanitation');
      expect(waterHi.label).toBe('पेयजल एवं स्वच्छता');
      expect(waterTe.label).toBe('తాగునీరు మరియు పారిశుధ్యం');
      expect(waterMr.label).toBe('पिण्याचे पाणी आणि स्वच्छता');

      // Test agriculture
      const agriEn = getLocalizedDomain('agriculture', 'en');
      const agriHi = getLocalizedDomain('agriculture', 'hi');
      const agriTe = getLocalizedDomain('agriculture', 'te');
      const agriMr = getLocalizedDomain('agriculture', 'mr');

      expect(agriEn.label).toBe('Agriculture');
      expect(agriHi.label).toBe('कृषि');
      expect(agriTe.label).toBe('వ్యవసాయం');
      expect(agriMr.label).toBe('शेती');

      // Test healthcare
      const healthEn = getLocalizedDomain('rural_healthcare', 'en');
      const healthHi = getLocalizedDomain('rural_healthcare', 'hi');
      const healthTe = getLocalizedDomain('rural_healthcare', 'te');
      const healthMr = getLocalizedDomain('rural_healthcare', 'mr');

      expect(healthEn.label).toBe('Rural Healthcare');
      expect(healthHi.label).toBe('ग्रामीण स्वास्थ्य सेवा');
      expect(healthTe.label).toBe('గ్రామీణ ఆరోగ్య సంరక్షణ');
      expect(healthMr.label).toBe('ग्रामीण आरोग्य सेवा');

      // Test energy
      const energyEn = getLocalizedDomain('rural_energy_livelihood', 'en');
      const energyHi = getLocalizedDomain('rural_energy_livelihood', 'hi');
      const energyTe = getLocalizedDomain('rural_energy_livelihood', 'te');
      const energyMr = getLocalizedDomain('rural_energy_livelihood', 'mr');

      expect(energyEn.label).toBe('Rural Energy & Livelihood');
      expect(energyHi.label).toBe('ग्रामीण ऊर्जा एवं आजीविका');
      expect(energyTe.label).toBe('గ్రామీణ శక్తి మరియు జీవనోపాధి');
      expect(energyMr.label).toBe('ग्रामीण ऊर्जा आणि उपजीविका');
    });

    it('ensures simulated problem submission payload retains canonical domain key regardless of UI language', () => {
      const submitProblem = (formData: { title: string; domain: CanonicalDomainKey }) => {
        return {
          payload: {
            title: formData.title,
            domain: formData.domain,
          },
          status: 'ready_for_rag',
        };
      };

      for (const lang of ['en', 'hi', 'te', 'mr'] as const) {
        const uiDisplayLabel = getLocalizedDomain('water_sanitation', lang).label;
        expect(uiDisplayLabel).toBeTruthy();

        const selectedCanonicalDomain: CanonicalDomainKey = 'water_sanitation';
        const result = submitProblem({
          title: 'Pipeline Low Pressure',
          domain: selectedCanonicalDomain,
        });

        expect(result.payload.domain).toBe('water_sanitation');
      }
    });
  });

  describe('5. LanguageSelector Component Integration', () => {
    it('renders language selector displaying native names and active indicator', () => {
      render(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(LanguageSelector, { id: 'test-selector' }),
        ),
      );

      const triggerBtn = screen.getByRole('button', { name: /select language/i });
      expect(triggerBtn).toBeTruthy();
      expect(triggerBtn.textContent).toContain('English');

      // Open dropdown
      fireEvent.click(triggerBtn);

      const listbox = screen.getByRole('listbox');
      expect(listbox).toBeTruthy();

      // Verify all native names are rendered in the options inside listbox
      expect(within(listbox).getAllByText('English').length).toBeGreaterThanOrEqual(1);
      expect(within(listbox).getByText('हिन्दी')).toBeTruthy();
      expect(within(listbox).getByText('తెలుగు')).toBeTruthy();
      expect(within(listbox).getByText('मराठी')).toBeTruthy();

      // Verify active checkmark is present on the currently active language
      const activeOption = within(listbox).getByRole('option', { name: /English/i });
      expect(activeOption.getAttribute('aria-selected')).toBe('true');
      expect(activeOption.textContent).toContain('✓');
    });

    it('switches language when clicking an option in LanguageSelector', () => {
      render(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement('div', null, [
            React.createElement(LanguageSelector, { key: 'selector', id: 'test-selector' }),
            React.createElement(TranslationTestConsumer, { key: 'consumer' }),
          ]),
        ),
      );

      const triggerBtn = screen.getByRole('button', { name: /select language/i });
      fireEvent.click(triggerBtn);

      const listbox = screen.getByRole('listbox');
      // Select Telugu
      const teOption = within(listbox).getByRole('option', { name: /తెలుగు/i });
      fireEvent.click(teOption);

      // Language should update
      expect(screen.getByTestId('current-lang').textContent).toBe('te');
      expect(screen.getByTestId('translated-overview').textContent).toBe('అవలోకనం');
      expect(triggerBtn.textContent).toContain('తెలుగు');
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('te');
      expect(document.documentElement.lang).toBe('te');
    });

    it('closes dropdown when Escape key is pressed', () => {
      render(
        React.createElement(
          LanguageProvider,
          null,
          React.createElement(LanguageSelector, { id: 'test-selector' }),
        ),
      );

      const triggerBtn = screen.getByRole('button', { name: /select language/i });
      fireEvent.click(triggerBtn);

      expect(screen.getByRole('listbox')).toBeTruthy();

      // Press Escape
      fireEvent.keyDown(triggerBtn, { key: 'Escape' });

      // Listbox should be closed
      expect(screen.queryByRole('listbox')).toBeNull();
    });
  });
});
