import fs from 'fs';
import path from 'path';

import { expect, it } from 'vitest';

const getKeys = (file: string) => fs.readFileSync(path.resolve(__dirname, '../..', file), 'utf8')
  .split('\n')
  .map((line) => line.split('=')[0])
  .filter((key) => key.startsWith('NEXT_PUBLIC_'));

// The sync treats every key in .env.example as a secret and removes it from the presets
it('.env.example lists none of the settings that a preset needs', () => {
  const secrets = getKeys('.env.example');

  expect(secrets).not.toHaveLength(0);
  expect(getKeys('configs/envs/.env.main').filter((key) => secrets.includes(key))).toEqual([]);
});
