// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import TokenHoldersConcentration from './TokenHoldersConcentration';
import TokenHoldersDistribution from './TokenHoldersDistribution';

const { mockUseApiQuery } = vi.hoisted(() => ({ mockUseApiQuery: vi.fn() }));

vi.mock('lib/api/useApiQuery', () => ({ 'default': mockUseApiQuery }));
vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('Box')]: Block, [String('Flex')]: Block, [String('Grid')]: Block, [String('Text')]: Block };
});
vi.mock('toolkit/chakra/skeleton', () => ({ [String('Skeleton')]: () => <div data-testid="skeleton"/> }));
vi.mock('ui/shared/stats/StatsWidget', () => ({ 'default': () => null }));
vi.mock('ui/shared/DataFetchAlert', () => ({ 'default': () => <div role="alert"/> }));

const idle = { data: undefined, isError: false, isLoading: false };

describe('TokenHoldersDistribution', () => {
  afterEach(cleanup);

  it('reports a failed request instead of leaving the tab empty', () => {
    mockUseApiQuery.mockReturnValue({ ...idle, isError: true });
    render(<TokenHoldersDistribution hash="0x1"/>);
    expect(screen.getByRole('alert')).toBeTruthy();
  });

  it('shows a skeleton while loading', () => {
    mockUseApiQuery.mockReturnValue({ ...idle, isLoading: true });
    render(<TokenHoldersDistribution hash="0x1"/>);
    expect(screen.getByTestId('skeleton')).toBeTruthy();
    expect(screen.queryByText('Loading...')).toBeNull();
  });

  // Both read the same request, and either one alone could replace the page.
  it.each([
    [ 'the distribution', TokenHoldersDistribution ],
    [ 'the figures above it', TokenHoldersConcentration ],
  ])('keeps the page when the API answers "too many requests" to %s', (_, Component) => {
    mockUseApiQuery.mockReturnValue({ ...idle, isError: true });
    render(<Component hash="0x1"/>);
    expect(mockUseApiQuery.mock.lastCall?.[1].queryOptions?.throwOnError).toBe(false);
  });
});
