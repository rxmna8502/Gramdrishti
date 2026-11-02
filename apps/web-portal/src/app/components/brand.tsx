'use client';

// Purpose: Authoritative brand components for GramDrishti.
// Why it exists: Provides 100% faithful representation of the official GramDrishti brand identity
// (eye emblem, radiant crown rays, seedling sprout, neural network constellation, geometric typography).
// Architecture fit: Used across landing page, workspace sidebar, navigation, auth, and metadata.

import { useTranslation } from '../i18n/context';

export const PRODUCT_BRAND = {
  name: 'GramDrishti',
  tagline: 'From field evidence to better rural decisions.',
  description: 'A rural intelligence and decision-support platform for evidence-led public action.',
} as const;

export function BrandMark({
  size = 40,
  className = '',
  inverse = false,
}: Readonly<{ size?: number; className?: string; inverse?: boolean }>) {
  return (
    <span
      className={`brandLockupMark ${className}`.trim()}
      style={{
        width: size,
        height: size,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <img
        alt="GramDrishti emblem"
        className="brandLockupMarkImg"
        height={size}
        src={inverse ? '/brand/gramdrishti-symbol-dark.svg' : '/brand/gramdrishti-symbol.svg'}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
        }}
        width={size}
      />
    </span>
  );
}

export function BrandLogo({
  width = 240,
  inverse = false,
  className = '',
  alt = 'GramDrishti logo',
}: Readonly<{
  width?: number;
  inverse?: boolean;
  className?: string;
  alt?: string;
}>) {
  return (
    <img
      alt={alt}
      className={`brandLogoImg ${className}`.trim()}
      height={Math.round(width * (180 / 780))}
      src={inverse ? '/brand/gramdrishti-logo-dark.svg' : '/brand/gramdrishti-logo.svg'}
      style={{
        width,
        height: 'auto',
        maxWidth: '100%',
        display: 'block',
      }}
      width={width}
    />
  );
}

export function BrandLockup({
  compact = false,
  inverse = false,
}: Readonly<{ compact?: boolean; inverse?: boolean }>) {
  const { t } = useTranslation();
  return (
    <span className={`brandLockup${compact ? ' compact' : ''}${inverse ? ' inverse' : ''}`}>
      <BrandMark className="brandLockupMark" inverse={inverse} size={compact ? 36 : 42} />
      <span className="brandLockupText">
        <strong>{t('common.app_name', undefined, PRODUCT_BRAND.name)}</strong>
        {!compact ? <small>{t('landing.hero_statement', undefined, PRODUCT_BRAND.tagline)}</small> : null}
      </span>
    </span>
  );
}
