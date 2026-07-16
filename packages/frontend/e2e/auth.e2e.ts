import { test, expect } from '@playwright/test';

test.describe('CampCare User Flows', () => {
  const testEmail = `user_${Date.now()}@miva.university`;

  test('should allow registration, login, and dashboard access', async ({ page }) => {
    // 1. Go to register page
    await page.goto('/register');
    await expect(page.locator('h2')).toContainText('Create your account');

    // Fill registration form (self-registration always creates a
    // Student/Staff account; there is no role selector)
    await page.fill('input[name="name"]', 'John E2E Doe');
    await page.fill('input[name="email"]', testEmail);
    await page.fill('input[name="password"]', 'secretPassword123');

    // Submit registration
    await page.click('button[type="submit"]');

    // Expect to be redirected to login page with success notification
    await expect(page).toHaveURL(/\/login/);
    await expect(page.locator('.bg-emerald-950\\/40')).toContainText('Registration successful');

    // 2. Sign In
    await page.fill('input[name="email"]', testEmail);
    await page.fill('input[name="password"]', 'secretPassword123');
    await page.click('button[type="submit"]');

    // Expect to land on the dashboard
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.locator('h1')).toContainText('John E2E Doe');

    // 3. Log out
    await page.click('a[href="/logout"]');
    await expect(page).toHaveURL(/\/login/);
  });
});
