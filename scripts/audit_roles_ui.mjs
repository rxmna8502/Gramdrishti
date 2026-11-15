import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const SCREENSHOT_DIR = path.resolve('var/role-audit-screenshots');
fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

const tokensData = JSON.parse(fs.readFileSync('var/role_tokens.json', 'utf8'));

const roles = [
  { key: 'admin@platform.local', role: 'ADMINISTRATOR', label: 'Platform Administration' },
  { key: 'surveyor@platform.local', role: 'FIELD_SURVEYOR', label: 'Local Field Workspace' },
  { key: 'analyst@platform.local', role: 'ANALYST', label: 'Analysis & Reporting Workspace' },
  { key: 'aioperator@platform.local', role: 'AI_OPERATOR', label: 'AI Operations Workspace' },
  { key: 'auditor@platform.local', role: 'AUDITOR', label: 'Audit & Governance Workspace' }
];

async function runRoleAudit() {
  const browser = await chromium.launch({ headless: true });
  const results = [];

  for (const item of roles) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 }
    });
    const page = await context.newPage();
    const tokenObj = tokensData[item.key].token;

    console.log(`\n=== Auditing Logged In Workspace for Role: ${item.role} (${item.label}) ===`);

    // First go to domain to set sessionStorage
    await page.goto('http://localhost:3000/signin', { waitUntil: 'domcontentloaded' });
    await page.evaluate((token) => {
      window.sessionStorage.setItem('rural-intelligence.web-session', JSON.stringify(token));
    }, tokenObj);

    // Navigate to authenticated workspace
    await page.goto('http://localhost:3000/app', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);

    const title = await page.title();
    const url = page.url();

    // Desktop screenshot
    const desktopScreenshot = path.join(SCREENSHOT_DIR, `${item.role.toLowerCase()}_desktop.png`);
    await page.screenshot({ path: desktopScreenshot, fullPage: true });

    // Extract workspace header & profile information
    const roleBadge = await page.locator('.workspaceRole, .civicRolePill, .roleBadge, [class*="role"], .topbarTitle').allInnerTexts().catch(() => []);
    const navItems = await page.locator('nav button, nav a, .sidebar button, .sidebar a, [role="navigation"] button, [role="navigation"] a').allInnerTexts().catch(() => []);
    const mainHeadings = await page.locator('main h1, main h2, main h3').allInnerTexts().catch(() => []);

    // Check for overflow or layout defects
    const layoutIssues = await page.evaluate(() => {
      const issues = [];
      const docWidth = document.documentElement.scrollWidth;
      const winWidth = window.innerWidth;
      if (docWidth > winWidth + 5) {
        issues.push({
          type: 'HORIZONTAL_OVERFLOW',
          message: `Horizontal scrollbar detected: ${docWidth}px vs ${winWidth}px`
        });
      }

      // Check text clipping
      const allElems = Array.from(document.querySelectorAll('main *, header *, nav *'));
      for (const el of allElems) {
        if (el.scrollWidth > el.clientWidth + 10 && getComputedStyle(el).overflow === 'hidden') {
          issues.push({
            type: 'TEXT_CLIPPING',
            tagName: el.tagName,
            className: el.className,
            text: el.innerText?.slice(0, 40)
          });
        }
      }
      return issues;
    });

    // Mobile view inspection
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(500);
    const mobileScreenshot = path.join(SCREENSHOT_DIR, `${item.role.toLowerCase()}_mobile.png`);
    await page.screenshot({ path: mobileScreenshot, fullPage: true });

    const mobileIssues = await page.evaluate(() => {
      const docWidth = document.documentElement.scrollWidth;
      const winWidth = window.innerWidth;
      return docWidth > winWidth + 5 ? [`Mobile horizontal overflow: ${docWidth}px > ${winWidth}px`] : [];
    });

    const roleResult = {
      role: item.role,
      user: item.key,
      url,
      title,
      desktopScreenshot,
      mobileScreenshot,
      roleBadge,
      navItems: [...new Set(navItems.map(s => s.trim()).filter(Boolean))],
      mainHeadings: mainHeadings.slice(0, 10),
      layoutIssues,
      mobileIssues
    };

    console.log(`Role: ${item.role}`);
    console.log(`Title: ${title}`);
    console.log(`Navigation items: ${roleResult.navItems.join(' | ')}`);
    console.log(`Headings: ${roleResult.mainHeadings.join(' | ')}`);
    console.log(`Desktop layout issues: ${layoutIssues.length}, Mobile issues: ${mobileIssues.length}`);

    results.push(roleResult);
    await context.close();
  }

  await browser.close();

  fs.writeFileSync('var/role_audit_results.json', JSON.stringify(results, null, 2));
  console.log('\nAudit complete! Results saved to var/role_audit_results.json');
}

runRoleAudit().catch((err) => {
  console.error('Audit failed:', err);
  process.exit(1);
});
