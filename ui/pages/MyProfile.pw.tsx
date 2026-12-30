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

test.describe('editing a profile', () => {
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

  test('links an email to a profile with no name +@mobile', async({ render, mockApiResponse, page }) => {
    const user = { email: null, address_hash: profileMock.withoutEmail.address_hash };
    const profile = await mockApiResponse('general:user_info', user);
    await page.route(buildUrl('general:auth_send_otp'), (route) => route.fulfill({ json: {} }));
    const email = 'Person@Example.com';
    const confirmedEmail = 'person@example.com';
    const link = buildUrl('general:auth_link_email');
    const component = await render(<MyProfile/>);
    const field = component.getByRole('textbox', { name: /^Email/ });
    const wallet = component.locator(`a[href="/address/${ user.address_hash }" i]`);
    await expect(wallet).toBeVisible();
    await field.fill(email);
    const writes: Array<unknown> = [];
    await page.route(profile, (route) => {
      writes.push('unexpected profile update');
      return route.fulfill({ json: user });
    });
    await page.route(link, (route) => {
      writes.push([ route.request().method(), route.request().postDataJSON() ]);
      return route.fulfill({ json: { email: confirmedEmail } });
    });
    await component.getByRole('button', { name: 'Save changes' }).click();
    for (const digit of '123456') {
      await page.getByLabel('pin code ' + digit + ' of 6').fill(digit);
    }
    await page.getByRole('button', { name: 'Submit' }).click();
    await expect.poll(() => writes).toEqual([ [ 'POST', { otp: '123456', email } ] ]);
    await expect(page.getByText(/Your account was linked to/)).toBeVisible();
    await page.getByRole('button', { name: 'Got it!' }).click();
    await expect(field).toHaveValue(confirmedEmail);
    await expect(wallet).toBeVisible();
    await expect(field).toHaveJSProperty('readOnly', true);
    expect(writes).toHaveLength(1);
  });

  test('saves the name without validating an existing read-only email +@mobile', async({ render, page, mockApiResponse }) => {
    const user = { ...profileMock.base, email: 'o\'brien@example.com' };
    const url = await mockApiResponse('general:user_info', user);
    const component = await render(<MyProfile/>);
    const email = component.getByRole('textbox', { name: /^Email/ });
    await expect(email).toHaveValue(user.email);
    await expect(email).toHaveJSProperty('readOnly', true);
    await component.getByRole('textbox', { name: /^Name/ }).fill('New name');
    const save = component.getByRole('button', { name: 'Save changes' });
    const writes: Array<unknown> = [];
    await page.route(url, (route) => {
      writes.push([ route.request().method(), route.request().postDataJSON() ]);
      return route.fulfill({ json: { ...user, name: 'New name' } });
    });

    await save.click();
    await expect(save).toHaveCount(0);
    expect(writes).toEqual([ [ 'PUT', { name: 'New name' } ] ]);
    await expect(email).toHaveValue(user.email);
    await expect(email).not.toHaveAttribute('aria-invalid', 'true');
  });

  test('keeps the email read-only for external sign-in +@mobile', async({ render, mockApiResponse, mockEnvs, page }) => {
    await mockEnvs([ [ 'NEXT_PUBLIC_ACCOUNT_AUTH_URL', '/auth/provider' ] ]);
    const url = await mockApiResponse('general:user_info', profileMock.withoutEmail);
    const component = await render(<MyProfile/>);
    const email = component.getByRole('textbox', { name: /^Email/ });
    await expect(email).toHaveJSProperty('readOnly', true);
    await email.focus();
    await email.blur();
    await expect(email).not.toHaveAttribute('aria-invalid', 'true');
    await expect(email).toHaveJSProperty('required', false);
    await expect(component.getByText(/your sign-in provider manages your email/i)).toBeVisible();
    const save = component.getByRole('button', { name: 'Save changes' });
    await expect(save).toHaveCount(0);
    await component.getByRole('textbox', { name: /^Name/ }).fill('New name');
    await page.route(url, (route) => route.fulfill({ json: { ...profileMock.withoutEmail, name: 'New name' } }));
    const [ request ] = await Promise.all([
      page.waitForRequest((request) => request.url() === url && request.method() === 'PUT'),
      save.click(),
    ]);
    expect(request.postDataJSON()).toEqual({ name: 'New name' });
    await expect(save).toHaveCount(0);
  });
});
