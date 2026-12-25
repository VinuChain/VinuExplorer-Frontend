import { describe, it, expect, vi } from 'vitest';

import generateSiteSchema from './generateSiteSchema';

vi.mock('configs/app', () => ({
  'default': {
    app: { baseUrl: 'https://explorer.example' },
  },
}));

describe('generateSiteSchema', () => {
  it('describes the organization and the site on the landing page', () => {
    expect(generateSiteSchema('/')).toEqual([
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        name: 'VinuExplorer',
        url: 'https://explorer.example',
        sameAs: [
          'https://www.vinuchain.org',
          'https://vinuchain.vinuswap.org',
          'https://vinu.org',
        ],
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'VinuExplorer',
        url: 'https://explorer.example',
      },
    ]);
  });

  it('returns undefined for other pages', () => {
    expect(generateSiteSchema('/txs')).toBeUndefined();
    expect(generateSiteSchema('/tx/[hash]')).toBeUndefined();
  });
});
