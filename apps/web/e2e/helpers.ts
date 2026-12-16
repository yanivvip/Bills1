import { expect, type Page } from '@playwright/test';
import he from '../src/i18n/he.json' with { type: 'json' };

export { he };

const run = Date.now().toString(36);
let counter = 0;
export const uniqueEmail = (who: string) => `e2e-${run}-${counter++}-${who}@test.dev`;
export const PASSWORD = 'test-password-123';

// The legal disclaimer comes up for a user who has not accepted it yet: read to the end, tick, continue.
export async function acceptTermsIfAsked(page: Page) {
  const accept = page.getByRole('button', { name: he.terms.accept });
  const nav = page.getByRole('navigation');
  await expect(accept.or(nav)).toBeVisible();
  if (await accept.isVisible()) {
    await expect(page.getByLabel(he.terms.agree)).toBeDisabled(); // not before reading to the end
    await page.getByTestId('terms-scroll').evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await page.getByLabel(he.terms.agree).check();
    await accept.click();
    await expect(nav).toBeVisible();
  }
}

export async function signUp(page: Page, email: string) {
  await page.goto('/login');
  await page.getByRole('button', { name: he.auth.introLandlord }).click();
  await page.getByLabel(he.auth.email).fill(email);
  await page.getByLabel(he.auth.password).fill(PASSWORD);
  await page.getByRole('button', { name: he.auth.signUp, exact: true }).click();
  await expect(page).toHaveURL('/');
  await acceptTermsIfAsked(page);
}

export async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByRole('button', { name: he.auth.introSignIn, exact: true }).click();
  await page.getByLabel(he.auth.email).fill(email);
  await page.getByLabel(he.auth.password).fill(PASSWORD);
  await page.getByRole('button', { name: he.auth.signIn, exact: true }).click();
  await expect(page).toHaveURL('/');
  await acceptTermsIfAsked(page);
}

export async function signOut(page: Page) {
  await page.getByRole('button', { name: he.auth.signOut }).click();
  await expect(page).toHaveURL(/\/login/);
}

// Creates a property with one unit (no meters, no contract) straight through the API as that user, for tests that
// are about what happens after the setup. The setup wizard itself has its own test.
export async function createPropertyViaApi(email: string, propertyName: string, unitName: string) {
  const url = process.env.E2E_SUPABASE_URL ?? 'http://127.0.0.1:54321';
  const key = process.env.E2E_SUPABASE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
  const call = async (path: string, init: RequestInit & { token?: string }) => {
    const res = await fetch(`${url}${path}`, { ...init, headers: { apikey: key, 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) } });
    if (!res.ok) throw new Error(`${path}: ${res.status} ${await res.text()}`);
    return res.json();
  };
  const { access_token: token } = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password: PASSWORD }) });
  const orgs = await call('/rest/v1/organizations?select=id&limit=1', { method: 'GET', token });
  await call('/rest/v1/rpc/setup_property', {
    method: 'POST',
    token,
    body: JSON.stringify({
      p_org: orgs[0].id,
      p_setup: { property: { name: propertyName, address: '' }, units: [{ name: unitName, is_residual: false, community_fee: 0, property_tax: 0, water_quota: 0, occupants: 1, contract: null }], meters: [], tariff: {} },
    }),
  });
}
