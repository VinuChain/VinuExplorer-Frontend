import { describe, it, expect } from 'vitest';

import formatUserTags from './formatUserTags';

describe('formatUserTags', () => {
  it('does not surface public_tags — the /api/v1/metadata endpoint owns explorer-given tags', () => {
    const result = formatUserTags({
      private_tags: [],
      watchlist_names: [],
      public_tags: [ {
        label: 'VIR Ecosystem Wallet',
        display_name: 'VIR Ecosystem Wallet',
        address_hash: '0x0',
      } ],
    });

    expect(result).toEqual([]);
  });
});
