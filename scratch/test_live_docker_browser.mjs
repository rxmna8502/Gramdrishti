import { chromium } from 'playwright';
import path from 'path';

async function run() {
  console.log('Connecting to Chrome...');
  const browser = await chromium.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: true,
  });

  const page = await browser.newPage();
  page.on('console', (msg) => console.log('[CONSOLE]', msg.text()));
  page.on('pageerror', (err) => console.log('[PAGE ERROR]', err.message));

  console.log('Navigating to http://localhost:3000/signin?next=AI%20Inspection%20Lab ...');
  await page.goto('http://localhost:3000/signin?next=AI%20Inspection%20Lab');

  console.log('Filling login credentials...');
  await page.getByLabel('Email').fill('admin@platform.local');
  await page.getByRole('textbox', { name: 'Password' }).fill('VeryStrongPassword123!');
  await page.getByRole('button', { name: 'Sign in securely' }).click();

  console.log('Waiting for workspace navigation...');
  await page.waitForURL('**/app');

  const pageTitle = await page.title();
  console.log('Page Title:', pageTitle);

  const imagePath = path.resolve('scratch/cornfield_real.jpg');
  console.log('Uploading real cornfield test image from:', imagePath);
  const fileInput = page.locator('input[type="file"]');
  await fileInput.setInputFiles(imagePath);

  console.log('Clicking Analyze Image...');
  const analyzeBtn = page.getByRole('button', { name: 'Analyze Image' });
  await analyzeBtn.click();

  console.log('Waiting for live pipeline trace results (timeout: 90s)...');
  await page.waitForSelector('text=returned observations', { timeout: 90000 });
  console.log('SUCCESS: Vision stage trace completed with observations!');

  // Check that "Unavailable or invalid" is NOT shown for Vision
  const invalidText = await page.locator('text="Unavailable or invalid"').count();
  console.log('Invalid status count on page:', invalidText);
  if (invalidText > 0) {
    throw new Error('Vision is still marked Unavailable or invalid!');
  }

  // Wait for Root cause stage
  await page.waitForSelector('text=validated root cause', { timeout: 90000 });
  console.log('SUCCESS: Root cause stage completed!');

  // Wait for Recommendations
  await page.waitForSelector('text=options generated', { timeout: 90000 });
  console.log('SUCCESS: Recommendations stage completed!');

  // Print all visible recommendation cards
  const recCards = page.locator('.recommendationCard');
  const count = await recCards.count();
  console.log(`Found ${count} recommendation card(s) rendered in UI:`);
  for (let i = 0; i < count; i++) {
    const title = await recCards.nth(i).locator('h3').innerText();
    console.log(`  - Recommendation ${i + 1}: ${title}`);
  }

  console.log('\n>>> LIVE END-TO-END BROWSER SESSION ON DOCKER COMPLETED SUCCESSFULLY! <<<');
  await browser.close();
}

run().catch((err) => {
  console.error('FAILED:', err);
  process.exit(1);
});
