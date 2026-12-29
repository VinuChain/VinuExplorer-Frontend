import fs from 'fs';
import path from 'path';

import { expect, it } from 'vitest';

const getKeys = (file: string) => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8')
  .split('\n')
  .map((line) => line.split('=')[0])
  .filter((key) => key.startsWith('NEXT_PUBLIC_'));

const excluded = getKeys('.env.example');

it('excludes integration settings from sync without excluding the main preset', () => {
  expect(excluded).toContain('NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID');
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
