'use client';

// Purpose: Vernacular language selector dropdown component for GramDrishti.
// Why it exists: Enables field workers and administrators to switch between English, Hindi, Telugu, and Marathi.
// Architecture fit: Connects to LanguageContext to drive UI language updates across the portal.

import React, { useEffect, useRef, useState, useId } from 'react';
import { useTranslation } from '../i18n/context';
import { SupportedLanguage } from '../i18n/types';

export interface LanguageSelectorProps {
  className?: string;
  variant?: 'compact' | 'expanded';
  align?: 'left' | 'right';
  id?: string;
}

export function LanguageSelector({
  className = '',
  variant = 'compact',
  align = 'right',
  id: customId,
}: Readonly<LanguageSelectorProps>) {
  const { language, setLanguage, supportedLanguages, t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const generatedId = useId();
  const dropdownId = customId ?? `lang-select-${generatedId}`;

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    }

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Handle keyboard navigation
  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') {
      setIsOpen(false);
    } else if (event.key === 'ArrowDown' && !isOpen) {
      event.preventDefault();
      setIsOpen(true);
    }
  };

  const currentLangInfo = supportedLanguages.find((l) => l.code === language) ?? supportedLanguages[0];

  return (
    <div
      ref={containerRef}
      className={`languageSelectorContainer ${variant} ${className}`}
      onKeyDown={handleKeyDown}
      style={{
        position: 'relative',
        display: 'inline-block',
      }}
    >
      <button
        type="button"
        id={`${dropdownId}-button`}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={`${dropdownId}-list`}
        aria-label={t('common.select_language', undefined, 'Select Language')}
        className="languageTriggerButton"
        onClick={() => setIsOpen((prev) => !prev)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 12px',
          fontSize: '0.875rem',
          fontWeight: 500,
          color: 'var(--ink, #18231f)',
          backgroundColor: 'var(--surface, #ffffff)',
          border: '1px solid var(--line, #d7d9d2)',
          borderRadius: '6px',
          cursor: 'pointer',
          boxShadow: '0 1px 3px rgba(0, 0, 0, 0.05)',
          transition: 'border-color 0.15s ease, box-shadow 0.15s ease',
        }}
      >
        <span
          aria-hidden="true"
          style={{
            fontSize: '0.75rem',
            lineHeight: 1,
            fontWeight: 600,
            color: 'var(--muted, #55625d)',
          }}
        >
          Lang
        </span>
        <span className="currentLanguageLabel">
          <strong style={{ fontWeight: 600 }}>{currentLangInfo.nativeName}</strong>
          {variant === 'expanded' ? (
            <span
              style={{
                fontSize: '0.75rem',
                color: 'var(--muted, #55625d)',
                marginLeft: '4px',
              }}
            >
              ({currentLangInfo.label})
            </span>
          ) : null}
        </span>
        <span
          aria-hidden="true"
          style={{
            display: 'inline-block',
            fontSize: '0.65rem',
            marginLeft: '4px',
            transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.15s ease',
          }}
        >
          ▼
        </span>
      </button>

      {isOpen ? (
        <ul
          id={`${dropdownId}-list`}
          role="listbox"
          aria-labelledby={`${dropdownId}-button`}
          aria-activedescendant={`${dropdownId}-option-${language}`}
          className="languageDropdownList"
          style={{
            position: 'absolute',
            top: 'calc(100% + 4px)',
            ...(align === 'left' ? { left: 0 } : { right: 0 }),
            zIndex: 1000,
            minWidth: '180px',
            margin: 0,
            padding: '4px',
            listStyle: 'none',
            backgroundColor: 'var(--surface, #ffffff)',
            border: '1px solid var(--line, #d7d9d2)',
            borderRadius: '8px',
            boxShadow: 'var(--shadow, 0 10px 28px rgba(24, 35, 31, 0.12))',
          }}
        >
          {supportedLanguages.map((langItem) => {
            const isSelected = langItem.code === language;
            return (
              <li
                key={langItem.code}
                id={`${dropdownId}-option-${langItem.code}`}
                role="option"
                aria-selected={isSelected}
                tabIndex={0}
                className={`languageOption ${isSelected ? 'active' : ''}`}
                onClick={() => {
                  setLanguage(langItem.code as SupportedLanguage);
                  setIsOpen(false);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setLanguage(langItem.code as SupportedLanguage);
                    setIsOpen(false);
                  }
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '8px 12px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.875rem',
                  color: isSelected ? 'var(--teal-dark, #174635)' : 'var(--ink, #18231f)',
                  backgroundColor: isSelected
                    ? 'var(--teal-soft, #e3eee8)'
                    : 'transparent',
                  fontWeight: isSelected ? 600 : 400,
                  outline: 'none',
                  transition: 'background-color 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  <span style={{ fontSize: '0.95rem' }}>{langItem.nativeName}</span>
                  <span
                    style={{
                      fontSize: '0.72rem',
                      color: 'var(--muted, #55625d)',
                    }}
                  >
                    {langItem.label}
                  </span>
                </div>
                {isSelected ? (
                  <span
                    className="activeCheckmark"
                    aria-label="Active"
                    style={{
                      color: 'var(--teal, #205f49)',
                      fontWeight: 700,
                      fontSize: '1rem',
                      marginLeft: '8px',
                    }}
                  >
                    ✓
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export default LanguageSelector;
