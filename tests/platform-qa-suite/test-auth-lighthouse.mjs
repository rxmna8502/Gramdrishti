import { chromium } from '../../tools/UXAgent/node_modules/playwright/index.mjs';
import { spawn } from 'node:child_process';
import path from 'node:path';

async function runCommand(cmd, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { shell: true, stdio: 'inherit' });
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`Command failed with code ${code}`));
    });
    proc.on('error', reject);
  });
}

async function main() {
  console.log('Launching Chromium with remote debugging port 9222...');
  const browser = await chromium.launch({
    headless: true,
    args: ['--remote-debugging-port=9222', '--no-sandbox']
  });

  const page = await browser.newPage();
  console.log('Navigating to signin...');
  await page.goto('http://127.0.0.1:3000/signin');

  console.log('Logging in...');
  await page.fill('input[type="email"]', 'field.officer@example.test');
  await page.fill('input[type="password"]', 'test-password');
  await page.click('button:has-text("Sign in securely")');
  await page.waitForURL('**/app');
  console.log('Reached authenticated workspace at:', page.url());

  const outPath = path.resolve('reports/qa-suite/lighthouse/authenticated_app_desktop_test');
  console.log('Running Lighthouse against port 9222 asynchronously...');
  try {
    await runCommand('npx', [
      'lighthouse',
      '"http://127.0.0.1:3000/app"',
      '--port=9222',
      '--preset=desktop',
      '--output=json',
      '--output=html',
      `--output-path="${outPath}"`,
      '--quiet',
      '--chrome-flags="--headless"'
    ]);
    console.log('Lighthouse audit of authenticated /app completed successfully!');
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error('Error during authenticated audit test:', err);
  process.exit(1);
});
