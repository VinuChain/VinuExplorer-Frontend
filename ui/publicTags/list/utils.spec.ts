import type { PublicTagApplicationRow } from 'types/api/publicTagSubmissions';

import { describe, expect, it } from 'vitest';

import { getPublicTagApplicationTypeLabel } from './utils';

const getLabel = (item: Partial<PublicTagApplicationRow>) =>
  getPublicTagApplicationTypeLabel({ submission_type: 'create', tag_type: null, ...item } as PublicTagApplicationRow);

describe('getPublicTagApplicationTypeLabel', () => {
  it('shows the category name, not its id', () => {
    expect(getLabel({ tag_type: 'liquidity_pool' })).toBe('Liquidity Pool');
  });

  it('falls back to the id when the type is not a category', () => {
    expect(getLabel({ tag_type: 'name' })).toBe('name');
  });

  it('handles a missing type and an update request', () => {
    expect(getLabel({ tag_type: null })).toBe('Unknown');
    expect(getLabel({ submission_type: 'update', tag_type: 'project' })).toBe('Name tag update');
  });
});
