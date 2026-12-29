import { readFileSync } from 'fs';
import { resolve } from 'path';

import { expect, it } from 'vitest';

const getKeys = (file: string) => readFileSync(resolve(__dirname, '../..', file), 'utf8')
  .split(/\r?\n/)
  .filter((line) => line.trim() && !line.trimStart().startsWith('#'))
  .map((line) => line.split('=')[0]);

const excluded = getKeys('.env.example');

it('excludes only the integration settings from preset sync', () => {
  expect(excluded.toSorted()).toEqual([
    'NEXT_PUBLIC_GOOGLE_ANALYTICS_PROPERTY_ID',
    'NEXT_PUBLIC_GROWTH_BOOK_CLIENT_KEY',
    'NEXT_PUBLIC_MIXPANEL_PROJECT_TOKEN',
    'NEXT_PUBLIC_RE_CAPTCHA_APP_SITE_KEY',
    'NEXT_PUBLIC_ROLLBAR_CLIENT_TOKEN',
    'NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID',
  ]);
});

it('keeps every setting in the main preset eligible for sync', () => {
  expect(getKeys('configs/envs/.env.main').filter((key) => excluded.includes(key))).toEqual([]);
});

it.each([
  'NEXT_PUBLIC_IS_ACCOUNT_SUPPORTED',
  'NEXT_PUBLIC_ACCOUNT_AUTH_URL',
  'NEXT_PUBLIC_ADMIN_SERVICE_API_HOST',
  'NEXT_PUBLIC_METADATA_SERVICE_API_HOST',
])('keeps %s eligible for preset sync', (key) => {
  expect(excluded).not.toContain(key);
});
