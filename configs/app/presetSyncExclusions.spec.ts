/// <reference types="vite/client" />

import { expect, it } from 'vitest';

import template from '../../.env.example?raw';
import mainPreset from '../envs/.env.main?raw';

const getKeys = (content: string) => content
  .split(/\r?\n/)
  .map((line) => line.split('=')[0])
  .filter((key) => key.startsWith('NEXT_PUBLIC_'));

const excluded = getKeys(template);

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
  expect(getKeys(mainPreset).filter((key) => excluded.includes(key))).toEqual([]);
});

it.each([
  'NEXT_PUBLIC_IS_ACCOUNT_SUPPORTED',
  'NEXT_PUBLIC_ACCOUNT_AUTH_URL',
  'NEXT_PUBLIC_ADMIN_SERVICE_API_HOST',
  'NEXT_PUBLIC_METADATA_SERVICE_API_HOST',
])('keeps %s eligible for preset sync', (key) => {
  expect(excluded).not.toContain(key);
});
