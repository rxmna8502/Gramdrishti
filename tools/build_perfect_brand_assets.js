const fs = require('fs');
const path = require('path');

const BRAND_COLORS = {
  forestGreen: '#173D32',
  forestGreenDark: '#0D241D',
  gold: '#B7A16A',
  goldLight: '#D9C694',
  goldDark: '#8C7745',
  cream: '#E8E5D9',
  slate: '#252B29',
  white: '#FFFFFF',
};

function generateSymbolSvg({ isDarkBg = false, width = 430, height = 250 } = {}) {
  const eyelidColor = isDarkBg ? BRAND_COLORS.white : BRAND_COLORS.forestGreen;
  const irisBg = isDarkBg ? '#0D2720' : BRAND_COLORS.forestGreen;
  const terraceMid = isDarkBg ? '#0D2720' : BRAND_COLORS.forestGreen;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 430 250" width="${width}" height="${height}">
  <defs>
    <linearGradient id="gold-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${BRAND_COLORS.goldLight}" />
      <stop offset="50%" stop-color="${BRAND_COLORS.gold}" />
      <stop offset="100%" stop-color="${BRAND_COLORS.goldDark}" />
    </linearGradient>
    <clipPath id="iris-clip">
      <circle cx="216.4" cy="142.9" r="78.5" />
    </clipPath>
  </defs>

  <!-- 5 Crown Rays (Capsule Pills) -->
  <g fill="url(#gold-grad)">
    <rect x="-3" y="-11" width="6" height="22" rx="3" transform="translate(138, 44) rotate(-42)" />
    <rect x="-3.25" y="-13" width="6.5" height="26" rx="3.25" transform="translate(172, 26) rotate(-22)" />
    <rect x="-3.5" y="-15" width="7" height="30" rx="3.5" transform="translate(216.4, 16)" />
    <rect x="-3.25" y="-13" width="6.5" height="26" rx="3.25" transform="translate(260.8, 26) rotate(22)" />
    <rect x="-3" y="-11" width="6" height="22" rx="3" transform="translate(294.8, 44) rotate(42)" />
  </g>

  <!-- Upper Eyelid (Calligraphic Arch) -->
  <path d="M 11,146 C 50,90 120,53 216.4,53 C 312.8,53 382.8,90 419,146 C 375,98 310,88 216.4,88 C 122.8,88 57.8,98 11,146 Z" fill="${eyelidColor}" />

  <!-- Lower Eyelid (Calligraphic Arch) -->
  <path d="M 11,146 C 55,200 125,233 216.4,233 C 307.8,233 377.8,200 419,146 C 375,188 310,198 216.4,198 C 122.8,198 57.8,188 11,146 Z" fill="${eyelidColor}" />

  <!-- Iris Medallion Outer Gold Ring -->
  <circle cx="216.4" cy="142.9" r="82.5" fill="${irisBg}" stroke="url(#gold-grad)" stroke-width="7.5" />

  <!-- Clipped Iris Elements -->
  <g clip-path="url(#iris-clip)">
    <rect x="130" y="55" width="175" height="175" fill="${irisBg}" />

    <!-- AI Neural Network Concentric Arches -->
    <path d="M 154,142.9 A 62.4,62.4 0 0,1 278.8,142.9" fill="none" stroke="${BRAND_COLORS.gold}" stroke-width="2.5" opacity="0.9" />
    <path d="M 174,142.9 A 42.4,42.4 0 0,1 258.8,142.9" fill="none" stroke="${BRAND_COLORS.gold}" stroke-width="2.0" opacity="0.8" />

    <!-- Neural Spokes -->
    <line x1="216.4" y1="80.5" x2="216.4" y2="100.5" stroke="${BRAND_COLORS.gold}" stroke-width="2.2" />
    <line x1="172" y1="98" x2="186" y2="114" stroke="${BRAND_COLORS.gold}" stroke-width="2.0" />
    <line x1="261" y1="98" x2="247" y2="114" stroke="${BRAND_COLORS.gold}" stroke-width="2.0" />
    <line x1="156" y1="126" x2="174" y2="132" stroke="${BRAND_COLORS.gold}" stroke-width="2.0" />
    <line x1="277" y1="126" x2="259" y2="132" stroke="${BRAND_COLORS.gold}" stroke-width="2.0" />

    <!-- White Node Dots (Stars) -->
    <circle cx="216.4" cy="80.5" r="4.6" fill="${BRAND_COLORS.white}" />
    <circle cx="172" cy="98" r="4.2" fill="${BRAND_COLORS.white}" />
    <circle cx="261" cy="98" r="4.2" fill="${BRAND_COLORS.white}" />
    <circle cx="156" cy="126" r="3.8" fill="${BRAND_COLORS.white}" />
    <circle cx="277" cy="126" r="3.8" fill="${BRAND_COLORS.white}" />
    <circle cx="216.4" cy="100.5" r="3.8" fill="${BRAND_COLORS.white}" />
    <circle cx="186" cy="114" r="3.5" fill="${BRAND_COLORS.white}" />
    <circle cx="247" cy="114" r="3.5" fill="${BRAND_COLORS.white}" />

    <!-- Terraced Agricultural Contours (Bottom) -->
    <path d="M 130,174 C 160,152 220,158 300,190 L 300,230 L 130,230 Z" fill="${BRAND_COLORS.gold}" />
    <path d="M 130,188 C 168,166 230,172 300,205 L 300,230 L 130,230 Z" fill="${terraceMid}" />
    <path d="M 130,202 C 176,182 240,188 300,218 L 300,230 L 130,230 Z" fill="${BRAND_COLORS.cream}" />

    <!-- Seedling (Sprout) -->
    <path d="M 216.4,196 L 216.4,136" stroke="${BRAND_COLORS.white}" stroke-width="3.8" stroke-linecap="round" />
    <path d="M 216.4,158 C 202,150 184,138 188,124 C 198,122 212,138 216.4,150 Z" fill="${BRAND_COLORS.white}" />
    <path d="M 216.4,158 C 231,150 249,138 245,124 C 235,122 221,138 216.4,150 Z" fill="${BRAND_COLORS.white}" />
  </g>
</svg>`;
}

function generateHorizontalLogoSvg({ isDarkBg = false, width = 780, height = 180 } = {}) {
  const textColor = isDarkBg ? BRAND_COLORS.white : BRAND_COLORS.forestGreen;
  const taglineColor = isDarkBg ? BRAND_COLORS.cream : BRAND_COLORS.slate;
  const dividerColor = isDarkBg ? 'rgba(255,255,255,0.22)' : 'rgba(23,61,50,0.18)';
  const symbolSvg = generateSymbolSvg({ isDarkBg, width: 430, height: 250 });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 780 180" width="${width}" height="${height}">
  <!-- Scaled Emblem on Left (Centered at 120, 90) -->
  <g transform="translate(120, 90) scale(0.58) translate(-215, -125)">
    ${symbolSvg.replace(/<svg[^>]*>/, '').replace('</svg>', '')}
  </g>

  <!-- Vertical Divider Line -->
  <line x1="245" y1="35" x2="245" y2="145" stroke="${dividerColor}" stroke-width="1.5" />

  <!-- Right Side: Wordmark & Tagline -->
  <g transform="translate(275, 96)">
    <!-- GRAMDRISTI -->
    <text font-family="'Manrope', 'Poppins', -apple-system, system-ui, sans-serif" font-size="44" font-weight="800" letter-spacing="3.5" fill="${textColor}">
      <tspan fill="${textColor}">GR</tspan><tspan fill="${BRAND_COLORS.gold}">A</tspan><tspan fill="${textColor}">MDRISTI</tspan>
    </text>

    <!-- Tagline: Insight Beyond the Obvious. -->
    <g transform="translate(2, 32)">
      <text font-family="'Manrope', 'Poppins', -apple-system, system-ui, sans-serif" font-size="16" font-weight="500" letter-spacing="1.2" fill="${taglineColor}">
        Insight Beyond the Obvious.
      </text>
    </g>
  </g>
</svg>`;
}

function generateAppIconSvg({ size = 512 } = {}) {
  const symbolSvg = generateSymbolSvg({ isDarkBg: true, width: 430, height: 250 });

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs>
    <linearGradient id="icon-grad" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0%" stop-color="#1A4438" />
      <stop offset="50%" stop-color="#14392F" />
      <stop offset="100%" stop-color="#0B211B" />
    </linearGradient>
  </defs>

  <!-- Squircle Rounded App Icon Background -->
  <rect width="512" height="512" rx="112" fill="url(#icon-grad)" />

  <!-- Centered Emblem -->
  <g transform="translate(256, 262) scale(0.96) translate(-215, -125)">
    ${symbolSvg.replace(/<svg[^>]*>/, '').replace('</svg>', '')}
  </g>
</svg>`;
}

// Write files
const brandDir = path.join(__dirname, '../apps/web-portal/public/brand');
const publicDir = path.join(__dirname, '../apps/web-portal/public');

fs.writeFileSync(path.join(brandDir, 'gramdrishti-symbol.svg'), generateSymbolSvg({ isDarkBg: false }));
fs.writeFileSync(path.join(brandDir, 'gramdrishti-symbol-dark.svg'), generateSymbolSvg({ isDarkBg: true }));
fs.writeFileSync(path.join(brandDir, 'gramdrishti-logo.svg'), generateHorizontalLogoSvg({ isDarkBg: false }));
fs.writeFileSync(path.join(brandDir, 'gramdrishti-logo-dark.svg'), generateHorizontalLogoSvg({ isDarkBg: true }));
fs.writeFileSync(path.join(publicDir, 'favicon.svg'), generateAppIconSvg());
fs.writeFileSync(path.join(brandDir, 'favicon.svg'), generateAppIconSvg());

console.log('SVGs written successfully!');

