// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { PUBLIC_TAG_APPLICATION_ROW } from 'stubs/publicTagSubmissions';
import { afterEach, describe, expect, it, vi } from 'vitest';

import PublicTagApplicationEditModal from './PublicTagApplicationEditModal';
import PublicTagApplicationsList from './PublicTagApplicationsList';
import PublicTagApplicationsListItem from './PublicTagApplicationsListItem';

const { router, apiFetch } = vi.hoisted(() => ({
  router: { isReady: true, query: {} as Record<string, string> },
  apiFetch: vi.fn(),
}));

vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: vi.fn() }) }));
vi.mock('configs/app', () => ({ 'default': { chain: { id: '1' } } }));
vi.mock('lib/api/useApiFetch', () => ({ 'default': () => apiFetch }));
vi.mock('@chakra-ui/react', () => {
  const Block = ({ children, role }: { children?: React.ReactNode; role?: string }) => <div role={ role }>{ children }</div>;
  return {
    [String('Box')]: Block, [String('Text')]: Block, [String('VStack')]: Block, [String('HStack')]: Block,
    chakra: Object.assign((component: unknown) => component, { span: Block }),
  };
});
vi.mock('toolkit/chakra/button', () => ({
  [String('Button')]: ({ children }: { children?: React.ReactNode }) => <button type="submit">{ children }</button>,
}));
vi.mock('toolkit/chakra/dialog', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return Object.fromEntries([ 'Body', 'CloseTrigger', 'Content', 'Footer', 'Header', 'Root' ].map((name) => [ `Dialog${ name }`, Block ]));
});
vi.mock('toolkit/chakra/skeleton', () => ({
  [String('Skeleton')]: ({ children, loading }: { children?: React.ReactNode; loading?: boolean }) => <div>{ loading ? null : children }</div>,
}));
vi.mock('toolkit/components/forms/fields/FormFieldText', () => ({ [String('FormFieldText')]: () => null }));
vi.mock('ui/shared/ActionBar', () => ({ [String('ACTION_BAR_HEIGHT_DESKTOP')]: 0 }));
vi.mock('ui/shared/DataFetchAlert', () => ({ 'default': () => null }));
vi.mock('ui/shared/EmptySearchResult', () => ({ 'default': ({ text }: { text: string }) => <div>{ text }</div> }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({
  'default': () => ({
    data: { items: [] }, isError: false, isPlaceholderData: false, pagination: { isVisible: false }, onFilterChange: vi.fn(), refetch: vi.fn(),
  }),
}));
vi.mock('ui/shared/StickyPaginationWithText', () => ({ 'default': () => null }));
vi.mock('ui/shared/entities/address/AddressEntity', () => ({ 'default': () => null }));
vi.mock('ui/shared/time/TimeWithTooltip', () => ({ 'default': () => null }));
vi.mock('ui/shared/ListItemMobile/ListItemMobileGrid', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { 'default': { [String('Container')]: Block, [String('Label')]: Block, [String('Value')]: Block } };
});
vi.mock('./PublicTagApplicationPreview', () => ({ 'default': ({ item }: { item: { tag_name: string } }) => <div>{ item.tag_name }</div> }));
vi.mock('./PublicTagApplicationStatusBadge', () => ({ 'default': ({ status }: { status: string }) => <div>{ status }</div> }));
vi.mock('./PublicTagApplicationsStatusFilter', () => ({ 'default': () => null }));
vi.mock('./PublicTagApplicationsTable', () => ({ 'default': () => null }));

describe('public tag requests', () => {
  afterEach(cleanup);

  it('says there are no requests yet when no status is selected', () => {
    router.query = {};
    render(<PublicTagApplicationsList/>);
    expect(screen.getByText(/No requests yet/)).toBeTruthy();
  });

  it('does not claim there are no requests at all when a status is selected', () => {
    router.query = { status: 'rejected' };
    render(<PublicTagApplicationsList/>);
    expect(screen.queryByText(/No requests yet/)).toBeNull();
    expect(screen.getByText('There are no requests with this status.')).toBeTruthy();
  });

  it('hides placeholder values on mobile while the list is loading', () => {
    const { container, rerender } = render(<PublicTagApplicationsListItem item={ PUBLIC_TAG_APPLICATION_ROW } onEdit={ vi.fn() }/>);
    expect(container.textContent).toContain('Example Tag');
    expect(container.textContent).toContain('pending');

    rerender(<PublicTagApplicationsListItem item={ PUBLIC_TAG_APPLICATION_ROW } onEdit={ vi.fn() } isLoading/>);
    expect(container.textContent).not.toContain('Example Tag');
    expect(container.textContent).not.toContain('pending');
  });

  it('shows the reason the server gives when an edit is rejected', async() => {
    apiFetch.mockRejectedValue({ status: 422, statusText: 'Unprocessable Entity', payload: { message: 'tag_name: too long' } });
    render(<PublicTagApplicationEditModal item={ PUBLIC_TAG_APPLICATION_ROW } open onOpenChange={ vi.fn() }/>);
    await act(async() => {
      fireEvent.click(screen.getByText('Save'));
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.getByRole('alert').textContent).toBe('tag_name: too long');
  });
});
