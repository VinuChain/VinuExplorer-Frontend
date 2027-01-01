// @vitest-environment jsdom

import React from 'react';

import type { PublicTagApplicationRow } from 'types/api/publicTagSubmissions';

import { PUBLIC_TAG_APPLICATION_ROW } from 'stubs/publicTagSubmissions';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from 'vitest/lib';

import PublicTagApplicationEditModal from './PublicTagApplicationEditModal';
import PublicTagApplicationsList from './PublicTagApplicationsList';
import PublicTagApplicationsListItem from './PublicTagApplicationsListItem';

const { router, apiFetch, list } = vi.hoisted(() => ({
  list: { items: [] as Array<PublicTagApplicationRow> },
  router: { isReady: true, query: {} as Record<string, string> },
  apiFetch: vi.fn(),
}));

const empty = vi.hoisted(() => () => null);

vi.mock('next/router', () => ({ useRouter: () => router }));
vi.mock('configs/app', () => ({ 'default': { chain: { id: '1' } } }));
vi.mock('lib/api/useApiFetch', () => ({ 'default': () => apiFetch }));
vi.mock('@chakra-ui/react', () => {
  const Block = ({ children, role }: { children?: React.ReactNode; role?: string }) => <div role={ role }>{ children }</div>;
  return {
    Box: Block, Text: Block, VStack: Block, HStack: Block,
    chakra: Object.assign((component: unknown) => component, { span: Block }),
  };
});
vi.mock('toolkit/chakra/button', () => {
  const Button = ({ children, type, disabled, onClick }: React.ComponentProps<'button'>) =>
    <button type={ type } disabled={ disabled } onClick={ onClick }>{ children }</button>;
  return { Button };
});
vi.mock('toolkit/chakra/alert', () => {
  const Alert = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { Alert };
});
vi.mock('toolkit/chakra/dialog', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return Object.fromEntries([ 'Body', 'CloseTrigger', 'Content', 'Footer', 'Header', 'Root' ].map((name) => [ `Dialog${ name }`, Block ]));
});
vi.mock('toolkit/chakra/skeleton', () => {
  const Skeleton = ({ children, loading }: { children?: React.ReactNode; loading?: boolean }) => <div>{ loading ? null : children }</div>;
  return { Skeleton };
});
vi.mock('toolkit/components/forms/fields/FormFieldText', () => ({ FormFieldText: empty }));
vi.mock('ui/shared/ActionBar', () => ({ ACTION_BAR_HEIGHT_DESKTOP: 0 }));
vi.mock('ui/shared/DataFetchAlert', () => ({ 'default': empty }));
vi.mock('ui/shared/EmptySearchResult', () => ({ 'default': ({ text }: { text: string }) => <div>{ text }</div> }));
vi.mock('ui/shared/pagination/useQueryWithPages', () => ({
  'default': () => ({
    data: list, isError: false, isPlaceholderData: false, pagination: { isVisible: false }, onFilterChange: vi.fn(), refetch: vi.fn(),
  }),
}));
vi.mock('ui/shared/StickyPaginationWithText', () => ({ 'default': empty }));
vi.mock('ui/shared/entities/address/AddressEntity', () => ({ 'default': empty }));
vi.mock('ui/shared/time/TimeWithTooltip', () => ({ 'default': empty }));
vi.mock('ui/shared/ListItemMobile/ListItemMobileGrid', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { 'default': { Container: Block, Label: Block, Value: Block } };
});
vi.mock('./PublicTagApplicationPreview', () => ({ 'default': ({ item }: { item: { tag_name: string } }) => <div>{ item.tag_name }</div> }));
vi.mock('./PublicTagApplicationStatusBadge', () => ({ 'default': ({ status }: { status: string }) => <div>{ status }</div> }));
vi.mock('./PublicTagApplicationsStatusFilter', () => ({ 'default': empty }));
vi.mock('./PublicTagApplicationsTable', () => ({ 'default': empty }));

describe('public tag requests', () => {
  afterEach(() => {
    cleanup();
    list.items = [];
  });

  it('says there are no requests yet when no status is selected', () => {
    router.query = {};
    render(<PublicTagApplicationsList/>);
    expect(screen.getByText(/No requests yet/)).toBeTruthy();
    expect(screen.getByText('Submit new tag')).toBeTruthy();
  });

  it('names the tab that is shown when the page opens from an update link', () => {
    router.query = { submissionType: 'update', address: '0x1', tagLabel: 'tag' };
    render(<PublicTagApplicationsList/>);
    expect(screen.getByText('Update name tag')).toBeTruthy();
    expect(screen.queryByText('Submit new tag')).toBeNull();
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
    render(<PublicTagApplicationEditModal item={ PUBLIC_TAG_APPLICATION_ROW } isLocked={ false } open onOpenChange={ vi.fn() }/>);
    await act(async() => {
      fireEvent.click(screen.getByText('Save'));
    });
    expect(screen.getByRole('alert').textContent).toBe('tag_name: too long');
  });

  it('shows a general message when the server gives a reason that is not text', async() => {
    apiFetch.mockRejectedValue({ status: 422, payload: { message: { tag_name: [ 'too long' ] } } });
    render(<PublicTagApplicationEditModal item={ PUBLIC_TAG_APPLICATION_ROW } isLocked={ false } open onOpenChange={ vi.fn() }/>);
    await act(async() => {
      fireEvent.click(screen.getByText('Save'));
    });
    expect(screen.getByRole('alert').textContent).toBe('Failed to update tag request.');
  });

  it.each([
    [ 'is being applied', [ { ...PUBLIC_TAG_APPLICATION_ROW, status: 'processing' as const } ] ],
    [ 'has left the filtered list', [] ],
  ])('blocks saving when the edited request %s', async(_, nextItems) => {
    router.query = {};
    apiFetch.mockClear();
    list.items = [ { ...PUBLIC_TAG_APPLICATION_ROW, status: 'pending', submission_type: 'create' } ];
    const { rerender } = render(<PublicTagApplicationsList key="list"/>);
    fireEvent.click(screen.getByText('Edit'));
    const save = screen.getByText<HTMLButtonElement>('Save');
    expect(save.disabled).toBe(false);

    list.items = nextItems;
    router.query = { page: '1' };
    rerender(<PublicTagApplicationsList key="list"/>);
    expect(save.disabled).toBe(true);
    expect(screen.getByText(/no longer waiting for review/)).toBeTruthy();
    fireEvent.submit(save.closest('form') as HTMLFormElement);
    await act(async() => {});
    expect(apiFetch).not.toHaveBeenCalled();
  });
});
