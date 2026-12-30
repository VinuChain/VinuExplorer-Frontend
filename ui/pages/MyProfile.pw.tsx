import type { BrowserContext } from '@playwright/test';
import React from 'react';

import buildUrl from 'lib/api/buildUrl';
import * as profileMock from 'mocks/user/profile';
import { contextWithAuth } from 'playwright/fixtures/auth';
import { test as base, expect } from 'playwright/lib';

import MyProfile from './MyProfile';

const test = base.extend<{ context: BrowserContext }>({
  context: contextWithAuth,
});

test('without address', async({ render, mockApiResponse }) => {
  await mockApiResponse('general:user_info', profileMock.base);
  const component = await render(<MyProfile/>);

  await expect(component).toHaveScreenshot();
});

test('without email', async({ render, mockApiResponse }) => {
  await mockApiResponse('general:user_info', profileMock.withoutEmail);
  const component = await render(<MyProfile/>);

  await expect(component).toHaveScreenshot();
});

test.describe('editing a profile without an email', () => {
  test('clears a stale email error for a name change and restores the requirement on undo +@mobile', async({ render, mockApiResponse }) => {
    await mockApiResponse('general:user_info', profileMock.withoutEmail);
    const component = await render(<MyProfile/>);
    const name = component.getByRole('textbox', { name: /^Name/ });
    const email = component.getByRole('textbox', { name: /^Email/ });
    const save = component.getByRole('button', { name: 'Save changes' });

    await expect(email).toHaveJSProperty('required', true);
    const original = await name.inputValue();
    await email.focus();
    await name.focus();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await name.fill('New name');
    await expect(email).toHaveJSProperty('required', false);
    await expect(email).not.toHaveAttribute('aria-invalid', 'true');
    await expect(save).toBeEnabled();
    await name.fill(original);
    await expect(email).toHaveJSProperty('required', true);
    await expect(save).toBeDisabled();
  });

  test('saves only the new name after an invalid email is cleared +@mobile', async({ render, mockApiResponse, page }) => {
    const profile = await mockApiResponse('general:user_info', profileMock.withoutEmail);
    const otp = buildUrl('general:auth_send_otp');
    const writes: Array<unknown> = [];
    const component = await render(<MyProfile/>);
    const name = component.getByRole('textbox', { name: /^Name/ });
    const email = component.getByRole('textbox', { name: /^Email/ });
    const save = component.getByRole('button', { name: 'Save changes' });
    await expect(name).toBeVisible();
    await page.route(profile, (route) => {
      writes.push([ route.request().method(), route.request().postDataJSON() ]);
      return route.fulfill({ json: { ...profileMock.withoutEmail, name: 'New name' } });
    });
    await page.route(otp, (route) => {
      writes.push('otp');
      return route.fulfill({ json: {} });
    });

    await name.fill('New name');
    await email.fill('not-an-email');
    await save.click();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(component.getByText(/Invalid format/)).toBeVisible();
    expect(writes).toEqual([]);

    await email.fill('');
    await expect(email).not.toHaveAttribute('aria-invalid', 'true');
    await save.click();
    await expect(save).toBeDisabled();
    await expect(email).toHaveJSProperty('required', true);
    await expect(name).toHaveValue('New name');
    expect(writes).toEqual([ [ 'PUT', { name: 'New name' } ] ]);
  });

  test('keeps the email read-only for external sign-in +@mobile', async({ render, mockApiResponse, mockEnvs }) => {
    await mockEnvs([ [ 'NEXT_PUBLIC_ACCOUNT_AUTH_URL', '/auth/provider' ] ]);
    await mockApiResponse('general:user_info', profileMock.withoutEmail);
    const component = await render(<MyProfile/>);
    await expect(component.getByRole('textbox', { name: /^Email/ })).toHaveJSProperty('readOnly', true);
    const save = component.getByRole('button', { name: 'Save changes' });
    await expect(save).toHaveCount(0);
    await component.getByRole('textbox', { name: /^Name/ }).fill('New name');
    await expect(save).toBeEnabled();
  });
});
