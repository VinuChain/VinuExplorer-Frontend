import type { Page } from '@playwright/test';
import React from 'react';

import type { ScreenSuccess } from '../types';

import buildUrl from 'lib/api/buildUrl';
import { expect, test } from 'playwright/lib';
import { Toaster } from 'toolkit/chakra/toaster';

import AuthModalScreenOtpCode from './AuthModalScreenOtpCode';

const email = 'person@example.com';

function captureSuccess() {
  const results: Array<ScreenSuccess> = [];
  return { results, onSuccess: (screen: ScreenSuccess) => results.push(screen) };
}

async function submitCode(page: Page) {
  for (const digit of '123456') {
    await page.getByLabel('pin code ' + digit + ' of 6').fill(digit);
  }
  await page.getByRole('button', { name: 'Submit' }).click();
}

const cases = [
  { scenario: 'link email without a wallet', isAuth: true, profile: { name: 'Person', email } },
  { scenario: 'sign in without a name', isAuth: false, profile: { email, address_hash: null } },
];

for (const { scenario, isAuth, profile } of cases) {
  test(`accepts a profile to ${ scenario }`, async({ render, page }) => {
    const url = buildUrl(isAuth ? 'general:auth_link_email' : 'general:auth_confirm_otp');
    await page.route(url, (route) => route.fulfill({ json: profile }));
    const { results, onSuccess } = captureSuccess();
    await render(<AuthModalScreenOtpCode email={ email } isAuth={ isAuth } onSuccess={ onSuccess }/>);
    await submitCode(page);

    await expect.poll(() => results).toEqual([ { type: 'success_email', email, isAuth, profile } ]);
  });
}

const invalidLinks = [
  { reason: 'missing email', response: { name: 'Person' } },
  { reason: 'invalid wallet', response: { email, address_hash: 42 } },
];

for (const { reason, response } of invalidLinks) {
  test(`rejects a link response with ${ reason }`, async({ render, page }) => {
    await page.route(buildUrl('general:auth_link_email'), (route) => route.fulfill({ json: response }));
    const { results, onSuccess } = captureSuccess();
    await render(
      <>
        <AuthModalScreenOtpCode email={ email } isAuth onSuccess={ onSuccess }/>
        <Toaster/>
      </>,
    );
    await submitCode(page);

    await expect(page.getByText('Something went wrong')).toBeVisible();
    expect(results).toEqual([]);
  });
}
