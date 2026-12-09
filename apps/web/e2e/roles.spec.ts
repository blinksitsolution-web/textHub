import { expect, test } from '@playwright/test';

async function signIn(
  page: import('@playwright/test').Page,
  path: string,
  email: string,
  password: string,
) {
  await page.goto(path);
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

test('customer adds a contact and sees it', async ({ page }) => {
  await signIn(page, '/login', 'ama@accra-provisions.test', 'Market-Pass-1');
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByRole('link', { name: 'Contacts' }).click();
  await page.getByLabel('Ghana number').fill('0249001122');
  await page.getByRole('button', { name: 'Save contact' }).click();
  await expect(page.getByText('+233249001122')).toBeVisible();
});

test('reseller sees the child account', async ({ page }) => {
  await signIn(page, '/reseller/login', 'kojo@northstar-agency.test', 'Agency-Pass-1');
  await expect(page).toHaveURL(/\/dashboard/);
  await page.getByRole('link', { name: 'Child accounts' }).click();
  await expect(page.getByText('Kejetia Shop')).toBeVisible();
});

test('owner opens operations and the approval queue', async ({ page }) => {
  await signIn(page, '/admin/login', 'admin@blinksit.local', 'ChangeMe-Admin-1');
  await expect(page).toHaveURL(/\/admin/);
  await expect(page.getByRole('link', { name: 'Approval queue' })).toBeVisible();
  await page.getByRole('link', { name: 'Approval queue' }).click();
  await expect(page.getByRole('heading', { name: 'Campaign approval' })).toBeVisible();
});

test('child customer signs in on the customer portal', async ({ page }) => {
  await signIn(page, '/login?reseller=northstar-agency', 'efua@kejetia-shop.test', 'Shop-Pass-1');
  await expect(page).toHaveURL(/\/dashboard/);
  await expect(page.getByRole('heading', { name: 'Kejetia Shop' })).toBeVisible();
});
