const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const { execSync } = require('child_process');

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

// 1. The Core Symbol SVG (Emblem only)
function generateSymbolSvg({ isDarkBg = false, size = 600 } = {}) {
  const eyelidColor = isDarkBg ? BRAND_COLORS.white : BRAND_COLORS.forestGreen;
  const irisBg = isDarkBg ? '#0E2922' : BRAND_COLORS.forestGreen;

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 320" width="${size}" height="${Math.round(size * 0.533)}">
  <defs>
    <clipPath id="iris-clip">
      <circle cx="300" cy="165" r="62" />
    </clipPath>
    <linearGradient id="gold-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${BRAND_COLORS.goldLight}" />
      <stop offset="50%" stop-color="${BRAND_COLORS.gold}" />
      <stop offset="100%" stop-color="${BRAND_COLORS.goldDark}" />
    </linearGradient>
    <filter id="subtle-glow" x="-20%" y="-20%" width="140%" height="140%">
      <feGaussianBlur stdDeviation="2" result="blur" />
      <feComposite in="SourceGraphic" in2="blur" operator="over" />
    </filter>
  </defs>

  <!-- 5 Radiant Crown Eyelash Rays -->
  <g stroke="url(#gold-grad)" stroke-width="6.5" stroke-linecap="round">
    <line x1="300" y1="52" x2="300" y2="28" />
    <line x1="264" y1="58" x2="250" y2="36" />
    <line x1="232" y1="76" x2="212" y2="58" />
    <line x1="336" y1="58" x2="350" y2="36" />
    <line x1="368" y1="76" x2="388" y2="58" />
  </g>

  <!-- Upper Eyelid -->
  <path d="M 80,165 Q 300,42 520,165 Q 300,82 80,165 Z" fill="${eyelidColor}" />

  <!-- Lower Eyelid -->
  <path d="M 100,172 Q 300,268 500,172 Q 300,230 100,172 Z" fill="${eyelidColor}" />

  <!-- Iris Medallion Outer Ring -->
  <circle cx="300" cy="165" r="66" fill="${irisBg}" stroke="url(#gold-grad)" stroke-width="6" />

  <!-- Iris Contents Clipped -->
  <g clip-path="url(#iris-clip)">
    <!-- Base Iris Fill -->
    <rect x="230" y="95" width="140" height="140" fill="${irisBg}" />

    <!-- Neural Network Concentric Arches -->
    <path d="M 248,165 A 52,52 0 0,1 352,165" fill="none" stroke="${BRAND_COLORS.gold}" stroke-width="2.2" opacity="0.85" />
    <path d="M 264,165 A 36,36 0 0,1 336,165" fill="none" stroke="${BRAND_COLORS.gold}" stroke-width="1.8" opacity="0.7" />

    <!-- Neural Network Connector Line Segments -->
    <line x1="300" y1="113" x2="300" y2="129" stroke="${BRAND_COLORS.gold}" stroke-width="2" />
    <line x1="272" y1="125" x2="282" y2="139" stroke="${BRAND_COLORS.gold}" stroke-width="2" />
    <line x1="328" y1="125" x2="318" y2="139" stroke="${BRAND_COLORS.gold}" stroke-width="2" />
    <line x1="254" y1="147" x2="267" y2="153" stroke="${BRAND_COLORS.gold}" stroke-width="2" />
    <line x1="346" y1="147" x2="333" y2="153" stroke="${BRAND_COLORS.gold}" stroke-width="2" />

    <!-- Neural Nodes (White Dots) -->
    <circle cx="300" cy="113" r="4.2" fill="${BRAND_COLORS.white}" />
    <circle cx="272" cy="125" r="4" fill="${BRAND_COLORS.white}" />
    <circle cx="328" cy="125" r="4" fill="${BRAND_COLORS.white}" />
    <circle cx="254" cy="147" r="3.8" fill="${BRAND_COLORS.white}" />
    <circle cx="346" cy="147" r="3.8" fill="${BRAND_COLORS.white}" />
    <circle cx="300" cy="129" r="3.5" fill="${BRAND_COLORS.white}" />
    <circle cx="282" cy="139" r="3.5" fill="${BRAND_COLORS.white}" />
    <circle cx="318" cy="139" r="3.5" fill="${BRAND_COLORS.white}" />

    <!-- Terraced Agricultural Contours (Bottom) -->
    <path d="M 230,188 Q 285,166 370,202 L 370,235 L 230,235 Z" fill="${BRAND_COLORS.gold}" />
    <path d="M 230,201 Q 295,178 370,218 L 370,235 L 230,235 Z" fill="${irisBg}" />
    <path d="M 230,214 Q 305,194 370,230 L 370,235 L 230,235 Z" fill="${BRAND_COLORS.goldLight}" />

    <!-- Center Sprouting Seedling -->
    <path d="M 300,205 L 300,152" stroke="${BRAND_COLORS.white}" stroke-width="3.5" stroke-linecap="round" />
    <!-- Left Leaf -->
    <path d="M 300,172 C 289,166 274,157 277,146 C 285,144 296,157 300,166 Z" fill="${BRAND_COLORS.white}" />
    <!-- Right Leaf -->
    <path d="M 300,172 C 311,166 326,157 323,146 C 315,144 304,157 300,166 Z" fill="${BRAND_COLORS.white}" />
  </g>
</svg>`;
}

// 2. Full Horizontal Brand Logo Lockup
function generateHorizontalLogoSvg({ isDarkBg = false, width = 800, height = 220 } = {}) {
  const textColor = isDarkBg ? BRAND_COLORS.white : BRAND_COLORS.forestGreen;
  const taglineColor = isDarkBg ? BRAND_COLORS.cream : BRAND_COLORS.forestGreen;
  const dividerColor = isDarkBg ? 'rgba(255,255,255,0.2)' : 'rgba(23,61,50,0.18)';

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 220" width="${width}" height="${height}">
  <defs>
    <clipPath id="h-iris-clip">
      <circle cx="140" cy="110" r="48" />
    </clipPath>
    <linearGradient id="h-gold-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${BRAND_COLORS.goldLight}" />
      <stop offset="50%" stop-color="${BRAND_COLORS.gold}" />
      <stop offset="100%" stop-color="${BRAND_COLORS.goldDark}" />
    </linearGradient>
  </defs>

  <!-- Left Side: Scaled Eye Emblem (Centered at 140, 110) -->
  <g transform="translate(140, 110) scale(0.72) translate(-300, -165)">
    <!-- 5 Radiant Rays -->
    <g stroke="url(#h-gold-grad)" stroke-width="7" stroke-linecap="round">
      <line x1="300" y1="52" x2="300" y2="28" />
      <line x1="264" y1="58" x2="250" y2="36" />
      <line x1="232" y1="76" x2="212" y2="58" />
      <line x1="336" y1="58" x2="350" y2="36" />
      <line x1="368" y1="76" x2="388" y2="58" />
    </g>

    <!-- Upper Eyelid -->
    <path d="M 80,165 Q 300,42 520,165 Q 300,82 80,165 Z" fill="${textColor}" />

    <!-- Lower Eyelid -->
    <path d="M 100,172 Q 300,268 500,172 Q 300,230 100,172 Z" fill="${textColor}" />

    <!-- Iris Ring -->
    <circle cx="300" cy="165" r="66" fill="${isDarkBg ? '#0E2922' : BRAND_COLORS.forestGreen}" stroke="url(#h-gold-grad)" stroke-width="6" />

    <!-- Clipped Iris Elements -->
    <g clip-path="url(#h-iris-clip)" transform="translate(300, 165) scale(1.3888) translate(-140, -110)">
      <rect x="80" y="50" width="120" height="120" fill="${isDarkBg ? '#0E2922' : BRAND_COLORS.forestGreen}" />

      <!-- Neural Network -->
      <path d="M 100,110 A 40,40 0 0,1 180,110" fill="none" stroke="${BRAND_COLORS.gold}" stroke-width="1.8" opacity="0.85" />
      <path d="M 112,110 A 28,28 0 0,1 168,110" fill="none" stroke="${BRAND_COLORS.gold}" stroke-width="1.5" opacity="0.7" />
      <line x1="140" y1="70" x2="140" y2="82" stroke="${BRAND_COLORS.gold}" stroke-width="1.5" />
      <line x1="118" y1="79" x2="126" y2="90" stroke="${BRAND_COLORS.gold}" stroke-width="1.5" />
      <line x1="162" y1="79" x2="154" y2="90" stroke="${BRAND_COLORS.gold}" stroke-width="1.5" />

      <circle cx="140" cy="70" r="3.2" fill="${BRAND_COLORS.white}" />
      <circle cx="118" cy="79" r="3" fill="${BRAND_COLORS.white}" />
      <circle cx="162" cy="79" r="3" fill="${BRAND_COLORS.white}" />
      <circle cx="104" cy="96" r="2.8" fill="${BRAND_COLORS.white}" />
      <circle cx="176" cy="96" r="2.8" fill="${BRAND_COLORS.white}" />
      <circle cx="140" cy="82" r="2.6" fill="${BRAND_COLORS.white}" />

      <!-- Agricultural Hills -->
      <path d="M 80,128 Q 128,111 200,139 L 200,170 L 80,170 Z" fill="${BRAND_COLORS.gold}" />
      <path d="M 80,138 Q 136,120 200,152 L 200,170 L 80,170 Z" fill="${isDarkBg ? '#0E2922' : BRAND_COLORS.forestGreen}" />
      <path d="M 80,148 Q 144,133 200,161 L 200,170 L 80,170 Z" fill="${BRAND_COLORS.goldLight}" />

      <!-- Seedling -->
      <path d="M 140,141 L 140,100" stroke="${BRAND_COLORS.white}" stroke-width="2.8" stroke-linecap="round" />
      <path d="M 140,116 C 131,111 119,104 122,95 C 128,93 137,104 140,111 Z" fill="${BRAND_COLORS.white}" />
      <path d="M 140,116 C 149,111 161,104 158,95 C 152,93 143,104 140,111 Z" fill="${BRAND_COLORS.white}" />
    </g>
  </g>

  <!-- Divider Line -->
  <line x1="285" y1="45" x2="285" y2="175" stroke="${dividerColor}" stroke-width="1.5" />

  <!-- Right Side Wordmark -->
  <g transform="translate(325, 116)">
    <!-- GRAMDRISTI -->
    <text font-family="'Manrope', 'Poppins', -apple-system, system-ui, sans-serif" font-size="52" font-weight="800" letter-spacing="4" fill="${textColor}">
      <tspan fill="${textColor}">GR</tspan><tspan fill="${BRAND_COLORS.gold}">A</tspan><tspan fill="${textColor}">MDRISTI</tspan>
    </text>

    <!-- Tagline: Insight Beyond the Obvious. -->
    <g transform="translate(2, 38)">
      <text font-family="'Manrope', 'Poppins', -apple-system, system-ui, sans-serif" font-size="19" font-weight="500" letter-spacing="1.2" fill="${taglineColor}">
        Insight Beyond the Obvious.
      </text>
    </g>
  </g>
</svg>`;
}

// 3. App Icon / Favicon (Rounded Square with Gradient Background)
function generateAppIconSvg({ size = 512 } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="${size}" height="${size}">
  <defs>
    <linearGradient id="icon-bg" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0%" stop-color="#1A4438" />
      <stop offset="50%" stop-color="#14392F" />
      <stop offset="100%" stop-color="#0B211B" />
    </linearGradient>
    <clipPath id="fav-iris-clip">
      <circle cx="256" cy="275" r="76" />
    </clipPath>
    <linearGradient id="fav-gold-grad" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${BRAND_COLORS.goldLight}" />
      <stop offset="50%" stop-color="${BRAND_COLORS.gold}" />
      <stop offset="100%" stop-color="${BRAND_COLORS.goldDark}" />
    </linearGradient>
  </defs>

  <!-- Rounded App Icon Background -->
  <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#icon-bg)" />

  <!-- Center Emblem (Centered at 256, 275) -->
  <g transform="translate(256, 275) scale(0.92) translate(-300, -165)">
    <!-- 5 Radiant Rays -->
    <g stroke="url(#fav-gold-grad)" stroke-width="7.5" stroke-linecap="round">
      <line x1="300" y1="52" x2="300" y2="28" />
      <line x1="264" y1="58" x2="250" y2="36" />
      <line x1="232" y1="76" x2="212" y2="58" />
      <line x1="336" y1="58" x2="350" y2="36" />
      <line x1="368" y1="76" x2="388" y2="58" />
    </g>

    <!-- Upper Eyelid -->
    <path d="M 75,165 Q 300,38 525,165 Q 300,80 75,165 Z" fill="${BRAND_COLORS.white}" />

    <!-- Lower Eyelid -->
    <path d="M 95,172 Q 300,272 505,172 Q 300,234 95,172 Z" fill="${BRAND_COLORS.white}" />

    <!-- Iris Ring -->
    <circle cx="300" cy="165" r="70" fill="#0D2720" stroke="url(#fav-gold-grad)" stroke-width="6.5" />

    <!-- Clipped Iris Elements -->
    <g clip-path="url(#fav-iris-clip)" transform="translate(300, 165) scale(1.2258) translate(-256, -275)">
      <rect x="170" y="190" width="170" height="170" fill="#0D2720" />

      <!-- Neural Network -->
      <path d="M 194,275 A 62,62 0 0,1 318,275" fill="none" stroke="${BRAND_COLORS.gold}" stroke-width="2.5" opacity="0.9" />
      <path d="M 213,275 A 43,43 0 0,1 299,275" fill="none" stroke="${BRAND_COLORS.gold}" stroke-width="2" opacity="0.75" />
      <line x1="256" y1="213" x2="256" y2="232" stroke="${BRAND_COLORS.gold}" stroke-width="2.2" />
      <line x1="222" y1="227" x2="234" y2="244" stroke="${BRAND_COLORS.gold}" stroke-width="2.2" />
      <line x1="290" y1="227" x2="278" y2="244" stroke="${BRAND_COLORS.gold}" stroke-width="2.2" />

      <circle cx="256" cy="213" r="5" fill="${BRAND_COLORS.white}" />
      <circle cx="222" cy="227" r="4.8" fill="${BRAND_COLORS.white}" />
      <circle cx="290" cy="227" r="4.8" fill="${BRAND_COLORS.white}" />
      <circle cx="201" cy="253" r="4.5" fill="${BRAND_COLORS.white}" />
      <circle cx="311" cy="253" r="4.5" fill="${BRAND_COLORS.white}" />
      <circle cx="256" cy="232" r="4.2" fill="${BRAND_COLORS.white}" />

      <!-- Agricultural Hills -->
      <path d="M 170,302 Q 238,276 342,319 L 342,360 L 170,360 Z" fill="${BRAND_COLORS.gold}" />
      <path d="M 170,318 Q 250,290 342,339 L 342,360 L 170,360 Z" fill="#0D2720" />
      <path d="M 170,334 Q 262,310 342,353 L 342,360 L 170,360 Z" fill="${BRAND_COLORS.goldLight}" />

      <!-- Seedling -->
      <path d="M 256,322 L 256,258" stroke="${BRAND_COLORS.white}" stroke-width="4.2" stroke-linecap="round" />
      <path d="M 256,283 C 243,276 225,265 229,252 C 239,249 251,265 256,276 Z" fill="${BRAND_COLORS.white}" />
      <path d="M 256,283 C 269,276 287,265 283,252 C 273,249 261,265 256,276 Z" fill="${BRAND_COLORS.white}" />
    </g>
  </g>
</svg>`;
}

async function run() {
  console.log('Generating vector SVGs...');

  const symbolLightSvg = generateSymbolSvg({ isDarkBg: false });
  const symbolDarkSvg = generateSymbolSvg({ isDarkBg: true });
  const logoLightSvg = generateHorizontalLogoSvg({ isDarkBg: false });
  const logoDarkSvg = generateHorizontalLogoSvg({ isDarkBg: true });
  const appIconSvg = generateAppIconSvg({ size: 512 });

  const brandDir = path.join(__dirname, '../apps/web-portal/public/brand');
  const publicDir = path.join(__dirname, '../apps/web-portal/public');
  const appDir = path.join(__dirname, '../apps/web-portal/src/app');

  if (!fs.existsSync(brandDir)) fs.mkdirSync(brandDir, { recursive: true });

  // Save SVGs
  fs.writeFileSync(path.join(brandDir, 'gramdrishti-symbol.svg'), symbolLightSvg);
  fs.writeFileSync(path.join(brandDir, 'gramdrishti-symbol-dark.svg'), symbolDarkSvg);
  fs.writeFileSync(path.join(brandDir, 'gramdrishti-logo.svg'), logoLightSvg);
  fs.writeFileSync(path.join(brandDir, 'gramdrishti-logo-dark.svg'), logoDarkSvg);
  fs.writeFileSync(path.join(publicDir, 'favicon.svg'), appIconSvg);
  fs.writeFileSync(path.join(brandDir, 'favicon.svg'), appIconSvg);

  console.log('Rendering high-resolution raster assets via Sharp...');

  // 1. Logo Mark PNG (512x512)
  await sharp(Buffer.from(symbolLightSvg))
    .resize(512, 273)
    .extend({ top: 119, bottom: 120, left: 0, right: 0, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(path.join(brandDir, 'logo-mark.png'));

  // 2. Logo Mark Light (for dark backgrounds)
  await sharp(Buffer.from(symbolDarkSvg))
    .resize(512, 273)
    .extend({ top: 119, bottom: 120, left: 0, right: 0, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(path.join(brandDir, 'logo-mark-light.png'));

  // 3. Full Logo PNG (800x220)
  await sharp(Buffer.from(logoLightSvg))
    .resize(800, 220)
    .png()
    .toFile(path.join(brandDir, 'logo-full.png'));

  // 4. Full Logo Light PNG (800x220)
  await sharp(Buffer.from(logoDarkSvg))
    .resize(800, 220)
    .png()
    .toFile(path.join(brandDir, 'logo-full-light.png'));

  // 5. Favicon 32x32 PNG
  await sharp(Buffer.from(appIconSvg))
    .resize(32, 32)
    .png()
    .toFile(path.join(brandDir, 'favicon-32x32.png'));

  // 6. Apple Touch Icon 180x180 PNG
  await sharp(Buffer.from(appIconSvg))
    .resize(180, 180)
    .png()
    .toFile(path.join(brandDir, 'apple-touch-icon.png'));

  // 6b. PWA Manifest Icon 192x192 PNG
  await sharp(Buffer.from(appIconSvg))
    .resize(192, 192)
    .png()
    .toFile(path.join(brandDir, 'logo-mark-192.png'));

  // 7. Large Master App Icon (512x512)
  await sharp(Buffer.from(appIconSvg))
    .resize(512, 512)
    .png()
    .toFile(path.join(brandDir, 'gramdrishti-master.png'));

  // 8. Generate ICO file using Python PIL
  console.log('Generating multi-resolution favicon.ico...');
  const pyScript = `
from PIL import Image
img = Image.open(r"${path.join(brandDir, 'apple-touch-icon.png')}")
img.save(r"${path.join(appDir, 'favicon.ico')}", format='ICO', sizes=[(16,16), (32,32), (48,48)])
img.save(r"${path.join(publicDir, 'favicon.ico')}", format='ICO', sizes=[(16,16), (32,32), (48,48)])
print("Favicon ICO created successfully!")
`;
  fs.writeFileSync('tools/make_ico.py', pyScript);
  execSync('python tools/make_ico.py');

  console.log('All brand identity assets generated successfully!');
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
