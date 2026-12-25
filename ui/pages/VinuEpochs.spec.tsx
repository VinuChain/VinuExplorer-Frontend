// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { VINU_EPOCH_ITEM } from 'stubs/vinuEpoch';
import { afterEach, describe, expect, it, vi } from 'vitest';

import VinuEpochs from './VinuEpochs';

const { mockUseQueryWithPages } = vi.hoisted(() => ({ mockUseQueryWithPages: vi.fn() }));

vi.mock('@chakra-ui/react', () => ({ [String('Box')]: ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('ui/shared/ActionBar', () => ({
  'default': ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>,
  [String('ACTION_BAR_HEIGHT_DESKTOP')]: 68,
}));
vi.mock('ui/shared/DataListDisplay', () => ({ 'default': ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('ui/shared/Page/PageTitle', () => ({ 'default': () => null }));
vi.mock('ui/shared/pagination/Pagination', () => ({ 'default': () => null }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({ 'default': mockUseQueryWithPages }));
vi.mock('ui/vinuEpochs/VinuEpochsListItem', () => ({ 'default': () => null }));
vi.mock('ui/vinuEpochs/VinuEpochsTable', () => ({ 'default': ({ top }: { top: number }) => <div data-testid="table" data-top={ top }/> }));

describe('VinuEpochs table header', () => {
  afterEach(cleanup);

  it.each([
    [ 'below the pagination bar', true, '68' ],
    [ 'at the top when all epochs fit on one page', false, '0' ],
  ])('sticks %s', (_, isVisible, top) => {
    mockUseQueryWithPages.mockReturnValue({
      data: { items: [ VINU_EPOCH_ITEM ], next_page_params: null },
      isError: false,
      isPlaceholderData: false,
      pagination: { isVisible },
    });
    render(<VinuEpochs/>);
    expect(screen.getByTestId('table').getAttribute('data-top')).toBe(top);
  });
});
