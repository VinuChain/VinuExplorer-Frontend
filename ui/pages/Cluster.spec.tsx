// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react';
import React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import Cluster from './Cluster';

const { mockUseApiQuery, mockUseRouter } = vi.hoisted(() => ({
  mockUseApiQuery: vi.fn(),
  mockUseRouter: vi.fn(),
}));

vi.mock('next/router', () => ({
  useRouter: mockUseRouter,
}));

vi.mock('lib/api/useApiQuery', () => ({
  'default': mockUseApiQuery,
}));

vi.mock('ui/cluster/ClusterDetails', () => ({
  'default': () => null,
}));

vi.mock('ui/shared/ad/TextAd', () => ({
  'default': () => null,
}));

vi.mock('ui/shared/Page/PageTitle', () => ({
  'default': () => null,
}));

describe('Cluster page route param handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseApiQuery.mockReturnValue({ data: undefined, isLoading: false });
  });

  afterEach(() => {
    cleanup();
  });

  // Next has already decoded the name by the time it reaches the page.
  it('queries the name from the route as is', () => {
    mockUseRouter.mockReturnValue({
      query: { name: 'parent/100%25' },
      isReady: true,
    });

    render(<Cluster/>);

    expect(mockUseApiQuery).toHaveBeenCalledWith('clusters:get_cluster_by_name', {
      queryParams: {
        input: JSON.stringify({ name: 'parent/100%25' }),
      },
      queryOptions: {
        enabled: true,
      },
    });
  });

  it('accepts a name with a percent sign', () => {
    mockUseRouter.mockReturnValue({
      query: { name: '100%' },
      isReady: true,
    });

    expect(() => render(<Cluster/>)).not.toThrow();
    expect(mockUseApiQuery).toHaveBeenCalledWith('clusters:get_cluster_by_name', {
      queryParams: {
        input: JSON.stringify({ name: '100%' }),
      },
      queryOptions: {
        enabled: true,
      },
    });
  });

  it('does not enable the query for syntactically invalid cluster names', () => {
    mockUseRouter.mockReturnValue({
      query: { name: 'parent?child' },
      isReady: true,
    });

    render(<Cluster/>);

    expect(mockUseApiQuery).toHaveBeenCalledWith('clusters:get_cluster_by_name', {
      queryParams: {
        input: JSON.stringify({ name: '' }),
      },
      queryOptions: {
        enabled: false,
      },
    });
  });
});
