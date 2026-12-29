import { chromium } from 'playwright';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:3300';
let passed = 0;
let failed = 0;

function ok(name) {
  passed += 1;
  console.log(`  ✔ [E2E] ${name}`);
}

function fail(name, err) {
  failed += 1;
  console.error(`  ✖ [E2E] ${name}:`, err?.message || err);
}

function locationCheck(urlStr) {
  const path = new URL(urlStr).pathname;
  return path === '/' || path.includes('/login');
}

async function run() {
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  // 1. Homepage + interactive preview
  try {
    await page.goto(`${BASE}/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('h1');
    const title = await page.textContent('h1');
    if (!title) throw new Error('Empty homepage h1');
    ok('Homepage renders at 1280x800');
  } catch (e) {
    fail('Homepage renders at 1280x800', e);
  }

  // 2b. Validation & Role-aware field disabling on Create Account
  try {
    await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Create Account' }).click();
    await page.fill('input[placeholder="e.g. Kavya Reddy"]', 'Test123@User');
    await page.fill('input[placeholder="e.g. kavya.reddy"]', 'bad!@#user');
    await page.waitForSelector('text=Full name can only contain letters', { timeout: 4000 });
    await page.waitForSelector('text=Username may only use letters', { timeout: 4000 });
    await page.selectOption('.auth-card select', 'Principal');
    const deptDisabled = await page.locator('.auth-card input[placeholder="Administration"]').isDisabled();
    const stuIdDisabled = await page.locator('.auth-card input[placeholder="Not applicable"]').isDisabled();
    if (!deptDisabled || !stuIdDisabled) throw new Error('Principal role did not disable irrelevant fields');
    await page.selectOption('.auth-card select', 'Teacher');
    const teacherSubjEnabled = await page.locator('.auth-card input[placeholder="e.g. Mathematics · Class 9"]').isEnabled();
    const teacherStuDisabled = await page.locator('.auth-card input[placeholder="Not applicable"]').isDisabled();
    if (!teacherSubjEnabled || !teacherStuDisabled) throw new Error('Teacher role field toggle mismatch');
    ok('Create Account strict validation & role-based field disabling');
  } catch (e) {
    fail('Create Account strict validation & role-based field disabling', e);
  }

  // 2. Mobile OTP login flow
  try {
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: 'Mobile OTP' }).click();
    await page.getByRole('button', { name: /Send 6-Digit OTP/i }).click();
    await page.waitForSelector('text=Sandbox OTP Preview', { timeout: 8000 });
    await page.getByRole('button', { name: /Verify OTP & Sign In/i }).click();
    await page.waitForURL('**/parent-portal', { timeout: 8000 });
    ok('Parent Mobile OTP Login -> /parent-portal');
  } catch (e) {
    fail('Parent Mobile OTP Login -> /parent-portal', e);
  }

  // 3. Principal login, Role Task Hub (/overview), and Intent Search deep link
  try {
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForURL('**/login', { timeout: 5000 });
    await page.fill('input[autocomplete="username"]', 'enterprise.principal');
    await page.fill('input[autocomplete="current-password"]', 'password123');
    await page.getByRole('button', { name: /Sign In →/i }).click();
    await page.waitForURL('**/principal-ops', { timeout: 8000 });

    await page.goto(`${BASE}/overview`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector("text=Start Here · Today’s Tasks", { timeout: 10000 });
    const roleSelectCount = await page.locator('select.role-select').count();
    if (roleSelectCount !== 0) throw new Error('Removed View-as dropdown still present');
    ok('Role Task Hub renders cleanly for Principal (without View-as dropdown)');

    // Pressing Back from dashboard while signed in stays authenticated cleanly; Sign Out + Back never shows dashboard
    await page.goBack().catch(() => {});
    await page.waitForTimeout(400);
    if (page.url().includes('/login')) throw new Error('Browser Back bounced signed-in user back to /login');
    await page.getByRole('button', { name: 'Sign Out' }).click();
    await page.waitForFunction(() => location.pathname.includes('/login'), { timeout: 5000 });
    await page.goBack().catch(() => {});
    await page.waitForTimeout(600);
    if (!locationCheck(page.url())) throw new Error('Browser Back after Sign Out landed on protected route: ' + page.url());
    if (!page.url().includes('/login')) await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
    // Re-sign in for remaining tests
    await page.fill('input[autocomplete="username"]', 'enterprise.principal');
    await page.fill('input[autocomplete="current-password"]', 'password123');
    await page.getByRole('button', { name: /Sign In →/i }).click();
    await page.waitForURL('**/principal-ops', { timeout: 8000 });

    const searchInput = page.locator('.search-box input');
    await searchInput.fill('bonafide');
    await page.waitForSelector('text=Issue Bonafide / TC Certificate PDF', { timeout: 6000 });
    await page.locator('.spotlight-item', { hasText: 'Issue Bonafide / TC Certificate PDF' }).first().dispatchEvent('mousedown');
    await page.waitForURL('**/schoolinfo?tab=certs', { timeout: 8000 });
    await page.waitForSelector('button.tab-btn.active:has-text("Certificates")', { timeout: 6000 });
    ok('Intent Search deep-links straight to /schoolinfo?tab=certs');
  } catch (e) {
    fail('Principal login / Role Task Hub / Intent Search', e);
  }

  // 4. Document Vault tab + seeded documents
  try {
    await page.goto(`${BASE}/schoolinfo?tab=docs`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button.tab-btn.active:has-text("Document Vault")', { timeout: 8000 });
    await page.waitForSelector('text=Academic Calendar', { timeout: 6000 });
    ok('Document Vault tab & seeded campus documents load at /schoolinfo?tab=docs');
  } catch (e) {
    fail('Document Vault tab & seeded campus documents load at /schoolinfo?tab=docs', e);
  }

  // 5. School Setup Wizard & Multi-Tenant Branches
  try {
    await page.goto(`${BASE}/settings?tab=setup`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=School Branding & UDISE+ Identity', { timeout: 8000 });
    await page.getByRole('button', { name: /Multi-School Branches/i }).click();
    await page.waitForSelector('text=Active SaaS School Tenants', { timeout: 6000 });
    ok('School Onboarding Wizard & Multi-School Branches render');
  } catch (e) {
    fail('School Onboarding Wizard & Multi-School Branches render', e);
  }

  // 6. Finance Tally CSV, Statement PDF & Credit Notes tab
  try {
    await page.goto(`${BASE}/finance`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('button:has-text("Tally CSV")', { timeout: 8000 });
    await page.getByRole('button', { name: /Credit Notes/i }).click();
    await page.waitForSelector('button.tab-btn.active:has-text("Credit Notes")', { timeout: 6000 });
    ok('Finance Tally CSV & Credit Notes tab render');
  } catch (e) {
    fail('Finance Tally CSV & Credit Notes tab render', e);
  }

  // 7. Mobile viewport test (375x812) + thumb-reachable More drawer
  try {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${BASE}/overview`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.mobile-bottom-nav', { timeout: 8000 });
    await page.locator('.mobile-bottom-nav button:has-text("More")').click();
    await page.waitForSelector('.bar-submenu.open', { timeout: 5000 });
    ok('Mobile 375px bottom nav + More drawer renders cleanly');
  } catch (e) {
    fail('Mobile 375px bottom nav + More drawer renders cleanly', e);
  }

  await browser.close();
  console.log(`E2E Summary: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
