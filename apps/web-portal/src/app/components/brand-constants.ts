// Purpose: Authoritative server-compatible brand constants for GramDristi.
// Why it exists: Pure constants file without 'use client' so Next.js server metadata (layout.tsx)
// and build scripts evaluate brand properties without client component proxy boundary issues.
// Architecture fit: Single source of truth for GramDristi branding.

export const PRODUCT_BRAND = {
  name: 'GramDristi',
  tagline: 'Insight Beyond the Obvious.',
  description: 'A rural intelligence and decision-support platform for evidence-led public action.',
} as const;
