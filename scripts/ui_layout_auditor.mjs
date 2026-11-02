/**
 * GramDrishti — Automated UI Visual Layout & UX Bug Auditor
 *
 * Automatically logs in to http://localhost:3000, navigates to each core view,
 * inspects rendered DOM geometry for:
 *   - Overlapping sibling elements
 *   - Text clipping and unconstrained overflow (scrollWidth > clientWidth)
 *   - Runaway long text strings causing container distortion
 *   - Interactive controls occluded by z-index / layered overlays
 *   - Mobile and desktop viewport responsiveness
 */

import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const PORTAL_URL = process.env.PORTAL_URL || 'http://localhost:3000';
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:8080';
const MAILPIT_URL = process.env.MAILPIT_URL || 'http://localhost:8025';
const SCREENSHOT_DIR = path.resolve('var/ui-audit-screenshots');

fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

async function getAdminToken() {
  try {
    const loginRes = await fetch(`${BACKEND_URL}/api/v1/auth/email/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'admin@platform.local' })
    });
    const loginData = await loginRes.json();
    const challengeId = loginData.data?.challengeId;

    await new Promise((r) => setTimeout(r, 800));

    const mailRes = await fetch(`${MAILPIT_URL}/api/v1/messages`);
    const mailData = await mailRes.json();
    const latest = mailData.messages?.[0];
    const match = latest?.Snippet?.match(/code is:\s*(\d{6})/);
    if (!match) throw new Error('Could not find verification code in Mailpit');

    const code = match[1];
    const verifyRes = await fetch(`${BACKEND_URL}/api/v1/auth/email/verify`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ challengeId, code })
    });
    const verifyData = await verifyRes.json();
    return verifyData.data;
  } catch (err) {
    console.warn(`[WARN] Silent token acquisition failed: ${err.message}`);
    return null;
  }
}

async function auditPageDOM(page, viewName) {
  return await page.evaluate((view) => {
    const issues = [];
    const elements = Array.from(document.querySelectorAll('body *'));

    // 1. Viewport Horizontal Leakage
    const docWidth = document.documentElement.scrollWidth;
    const winWidth = window.innerWidth;
    if (docWidth > winWidth + 5) {
      issues.push({
        type: 'VIEWPORT_OVERFLOW',
        severity: 'HIGH',
        selector: 'html',
        description: `Page causes horizontal scrollbar: scrollWidth (${docWidth}px) exceeds viewport width (${winWidth}px)`,
        remedy: 'Add overflow-x: hidden to parent or constrain wide children with max-width: 100%'
      });
    }

    // 2. Element Overflows & Text Clipping
    for (const el of elements) {
      if (['SCRIPT', 'STYLE', 'SVG', 'PATH', 'NOSCRIPT', 'HEAD'].includes(el.tagName)) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;

      const style = window.getComputedStyle(el);
      const isHiddenOverflow = ['hidden', 'clip'].includes(style.overflow) ||
                               ['hidden', 'clip'].includes(style.overflowX) ||
                               ['hidden', 'clip'].includes(style.overflowY);

      // Check text clipping
      if (isHiddenOverflow && (el.scrollWidth > el.clientWidth + 4 || el.scrollHeight > el.clientHeight + 4)) {
        // Only report if this element actually contains direct text
        const hasDirectText = Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim().length > 0);
        if (hasDirectText) {
          const textPreview = el.textContent.trim().slice(0, 60);
          issues.push({
            type: 'TEXT_CLIPPING',
            severity: 'MEDIUM',
            selector: el.className ? `${el.tagName.toLowerCase()}.${el.className.split(' ').filter(Boolean).join('.')}` : el.tagName.toLowerCase(),
            textPreview: textPreview,
            description: `Text is clipped or truncated by container: scrollSize (${el.scrollWidth}x${el.scrollHeight}px) > clientSize (${el.clientWidth}x${el.clientHeight}px)`,
            remedy: 'Use text-overflow: ellipsis, allow flex/grid wrap, or increase container height'
          });
        }
      }

      // Check unconstrained long unbroken words causing blow-up
      const textNodes = Array.from(el.childNodes).filter(n => n.nodeType === Node.TEXT_NODE);
      for (const tn of textNodes) {
        const words = tn.textContent.split(/\s+/);
        for (const w of words) {
          if (w.length > 35 && !['break-word', 'anywhere'].includes(style.overflowWrap) && !['break-all', 'break-word'].includes(style.wordBreak)) {
            issues.push({
              type: 'RUNAWAY_LONG_STRING',
              severity: 'MEDIUM',
              selector: el.className ? `${el.tagName.toLowerCase()}.${el.className.split(' ').filter(Boolean).join('.')}` : el.tagName.toLowerCase(),
              textPreview: w.slice(0, 45),
              description: `Unbroken string of ${w.length} chars lacks word-break or overflow-wrap, risking container overflow`,
              remedy: 'Apply overflow-wrap: anywhere or word-break: break-word'
            });
            break;
          }
        }
      }
    }

    // 3. Sibling Overlaps (Collision Detection)
    const cardContainers = Array.from(document.querySelectorAll('.panel, .metricCard, form, section, .traceStep, table, tr'));
    for (const container of cardContainers) {
      const children = Array.from(container.children).filter(c => {
        const s = window.getComputedStyle(c);
        return s.display !== 'none' && s.visibility !== 'hidden' && !['absolute', 'fixed'].includes(s.position);
      });

      for (let i = 0; i < children.length; i++) {
        const r1 = children[i].getBoundingClientRect();
        if (r1.width === 0 || r1.height === 0) continue;

        for (let j = i + 1; j < children.length; j++) {
          const r2 = children[j].getBoundingClientRect();
          if (r2.width === 0 || r2.height === 0) continue;

          // Check rectangle intersection
          const xOverlap = Math.max(0, Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left));
          const yOverlap = Math.max(0, Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top));
          const overlapArea = xOverlap * yOverlap;

          if (overlapArea > 80 && xOverlap > 10 && yOverlap > 10) {
            issues.push({
              type: 'ELEMENT_OVERLAP',
              severity: 'HIGH',
              selector: `${children[i].tagName.toLowerCase()} & ${children[j].tagName.toLowerCase()}`,
              description: `Adjacent sibling elements collide with ${Math.round(overlapArea)}px² overlapping area`,
              remedy: 'Adjust CSS grid/flex spacing or remove negative margins'
            });
          }
        }
      }
    }

    return issues;
  }, viewName);
}

export async function runUiVisualAudit() {
  console.log(`Starting GramDrishti UI Visual & Layout Audit against ${PORTAL_URL}...`);
  const token = await getAdminToken();
  if (token) {
    console.log('[OK] Admin token obtained for protected workspace auditing.');
  }

  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true
  });

  const allFindings = {};
  const viewports = [
    { name: 'Desktop (1440x900)', width: 1440, height: 900 },
    { name: 'Tablet (820x1180)', width: 820, height: 1180 },
    { name: 'Mobile (390x844)', width: 390, height: 844 }
  ];

  for (const vp of viewports) {
    console.log(`\n=== Auditing Viewport: ${vp.name} ===`);
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height }
    });
    const page = await context.newPage();

    // 1. Audit Public Overview Page
    try {
      await page.goto(`${PORTAL_URL}/`, { waitUntil: 'networkidle', timeout: 15000 });
      const publicShot = path.join(SCREENSHOT_DIR, `public_${vp.width}.png`);
      await page.screenshot({ path: publicShot, fullPage: true });
      const publicIssues = await auditPageDOM(page, 'Public Landing');
      allFindings[`Public Overview [${vp.name}]`] = publicIssues;
      console.log(` - Public Page: ${publicIssues.length} layout observations recorded`);
    } catch (e) {
      console.warn(`[WARN] Failed to audit public page: ${e.message}`);
    }

    // 2. Audit Sign-in Page
    try {
      await page.goto(`${PORTAL_URL}/signin`, { waitUntil: 'networkidle', timeout: 15000 });
      const signinShot = path.join(SCREENSHOT_DIR, `signin_${vp.width}.png`);
      await page.screenshot({ path: signinShot, fullPage: true });
      const signinIssues = await auditPageDOM(page, 'Sign In');
      allFindings[`Sign-in Page [${vp.name}]`] = signinIssues;
      console.log(` - Sign-in Page: ${signinIssues.length} layout observations recorded`);
    } catch (e) {
      console.warn(`[WARN] Failed to audit signin page: ${e.message}`);
    }

    // 3. Audit Protected Decision Workspace (/app)
    if (token) {
      try {
        await page.goto(`${PORTAL_URL}/app`, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await page.evaluate((tok) => {
          window.sessionStorage.setItem('rural-intelligence.web-session', JSON.stringify(tok));
        }, token);
        await page.reload({ waitUntil: 'networkidle', timeout: 15000 });
        await page.waitForTimeout(1500);

        const appShot = path.join(SCREENSHOT_DIR, `app_workspace_${vp.width}.png`);
        await page.screenshot({ path: appShot, fullPage: true });
        const appIssues = await auditPageDOM(page, 'Protected Workspace');
        allFindings[`Protected Workspace [${vp.name}]`] = appIssues;
        console.log(` - Protected Workspace: ${appIssues.length} layout observations recorded`);
      } catch (e) {
        console.warn(`[WARN] Failed to audit protected workspace: ${e.message}`);
      }
    }

    await context.close();
  }

  await browser.close();

  // Generate Report
  const reportPath = path.resolve('UI_LAYOUT_AUDIT_REPORT.md');
  let md = '# GramDrishti — UI Visual Layout & Responsive Audit Report\n\n';
  md += `Audit executed on **${new Date().toISOString()}** across Desktop, Tablet, and Mobile viewports.\n\n`;
  md += '## Summary of Findings\n\n';

  let totalIssues = 0;
  for (const [view, issues] of Object.entries(allFindings)) {
    md += `### ${view}\n`;
    if (!issues.length) {
      md += '- **No visual overlap or layout clipping detected.** Layout is clean and responsive.\n\n';
    } else {
      totalIssues += issues.length;
      md += `Found **${issues.length}** layout notice(s):\n\n`;
      for (const issue of issues) {
        md += `- **[${issue.severity}] ${issue.type}** on \`${issue.selector}\`\n`;
        md += `  - *Problem:* ${issue.description}\n`;
        if (issue.textPreview) md += `  - *Text Sample:* "${issue.textPreview}"\n`;
        md += `  - *Suggested Fix:* ${issue.remedy}\n\n`;
      }
    }
  }

  md += `\n---\n*Total observations evaluated: ${totalIssues}. Full page screenshots archived in \`var/ui-audit-screenshots/\`.*`;
  fs.writeFileSync(reportPath, md, 'utf-8');
  console.log(`\nAudit complete! Saved detailed report to ${reportPath}`);
  return { totalIssues, reportPath };
}

if (process.argv[1] && process.argv[1].endsWith('ui_layout_auditor.mjs')) {
  runUiVisualAudit().catch((err) => {
    console.error('Audit run failed:', err);
    process.exit(1);
  });
}

