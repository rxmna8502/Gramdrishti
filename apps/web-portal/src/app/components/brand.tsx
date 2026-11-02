'use client';

// Purpose: Authoritative brand components for GramDrishti.
// Why it exists: Provides 100% faithful, pin-sharp 4K Retina representation of the official GramDrishti brand identity
// (eye emblem, radiant crown rays, seedling sprout, neural network constellation, geometric typography).
// Architecture fit: Used across landing page, workspace sidebar, navigation, auth, and metadata.

import { useTranslation } from '../i18n/context';

export const PRODUCT_BRAND = {
  name: 'GramDristi',
  tagline: 'Insight Beyond the Obvious.',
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
        alt="GramDristi emblem"
        className="brandLockupMarkImg"
        height={size}
        src={inverse ? '/brand/authentic_emblem_dark_4x.png' : '/brand/authentic_emblem_light_4x.png'}
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'contain',
          display: 'block',
          imageRendering: '-webkit-optimize-contrast',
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
  alt = 'GramDristi logo',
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
      height={Math.round(width * (329 / 2041))}
      src={inverse ? '/brand/authentic_horizontal_dark_4x.png' : '/brand/authentic_horizontal_light_4x.png'}
      style={{
        width,
        height: 'auto',
        maxWidth: '100%',
        display: 'block',
        objectFit: 'contain',
        imageRendering: '-webkit-optimize-contrast',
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
    <span className={`brandLockup${compact ? ' compact' : ''}${inverse ? ' inverse' : ''}`} style={{ display: 'inline-flex', alignItems: 'center' }}>
      <BrandLogo
        width={compact ? 165 : 220}
        inverse={inverse}
        alt={t('common.app_name', undefined, PRODUCT_BRAND.name)}
      />
    </span>
  );
}
