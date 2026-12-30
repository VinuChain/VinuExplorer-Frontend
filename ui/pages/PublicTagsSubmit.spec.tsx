// @vitest-environment jsdom

import React from 'react';

import type { FormSubmitResult, SubmitRequestBody } from 'ui/publicTags/submit/types';

import { PUBLIC_TAG_APPLICATION_ROW } from 'stubs/publicTagSubmissions';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from 'vitest/lib';

import PublicTagsSubmit from './PublicTagsSubmit';

type Query = Record<string, string | Array<string>>;

// A router whose query changes a moment after push(), as in the app.
const { fakeRouter } = vi.hoisted(() => {
  const listeners = new Set<() => void>();
  const fakeRouter = {
    query: {} as Query,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    push: async({ query }: { query?: Query }) => {
      await Promise.resolve();
      fakeRouter.query = query ?? {};
      listeners.forEach((listener) => listener());
      return true;
    },
  };
  return { fakeRouter };
});

const empty = vi.hoisted(() => () => null);

vi.mock('next/router', async() => {
  const { useSyncExternalStore } = await import('react');
  return {
    useRouter: () => {
      const query = useSyncExternalStore(fakeRouter.subscribe, () => fakeRouter.query);
      return { query, isReady: true, push: fakeRouter.push };
    },
  };
});
vi.mock('lib/api/useApiQuery', () => ({ 'default': () => ({ data: { tagTypes: [] }, isPending: false }) }));
vi.mock('lib/hooks/useIsMobile', () => ({ 'default': () => false }));
vi.mock('ui/snippets/auth/useProfileQuery', () => ({ 'default': () => ({ data: { name: 'User' }, isLoading: false }) }));
vi.mock('ui/snippets/auth/useRedirectForInvalidAuthToken', () => ({ 'default': () => undefined }));
vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { Box: Block, Flex: Block, Grid: Block, GridItem: Block };
});
vi.mock('toolkit/chakra/alert', () => {
  const Alert = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { Alert };
});
vi.mock('toolkit/chakra/heading', () => ({ Heading: empty }));
vi.mock('toolkit/chakra/button', () => {
  const Button = ({ children, onClick }: { children?: React.ReactNode; onClick?: () => void }) => <button onClick={ onClick }>{ children }</button>;
  return { Button };
});
vi.mock('toolkit/chakra/link', () => {
  const Link = ({ children }: React.PropsWithChildren) => <span>{ children }</span>;
  return { Link };
});
vi.mock('toolkit/components/loaders/ContentLoader', () => ({ ContentLoader: empty }));
vi.mock('toolkit/components/RoutedTabs/RoutedTabs', () => ({
  'default': ({ tabs }: { tabs: Array<{ id: string; component: React.ReactNode }> }) =>
    <div>{ tabs.find(({ id }) => id === (fakeRouter.query.tab ?? 'submit-tag'))?.component }</div>,
}));
vi.mock('ui/publicTags/list/PublicTagApplicationsList', () => ({ 'default': () => <div>My requests</div> }));
vi.mock('ui/publicTags/list/PublicTagApplicationPreview', () => ({ 'default': empty }));
vi.mock('ui/shared/entities/address/AddressEntity', () => ({ 'default': empty }));
vi.mock('ui/shared/EntityTags/EntityTag', () => ({ 'default': empty }));
vi.mock('ui/shared/AccountPageDescription', () => ({ 'default': empty }));
vi.mock('ui/shared/Page/PageTitle', () => ({ 'default': empty }));

vi.mock('ui/publicTags/submit/PublicTagsSubmitForm', async() => {
  const { getFormDefaultValues } = await import('ui/publicTags/submit/utils');
  interface Props {
    onSubmitResult: (result: FormSubmitResult) => void;
    retrySubmissions?: Array<SubmitRequestBody>;
  }
  function Form({ onSubmitResult, retrySubmissions }: Props) {
    const [ defaults ] = React.useState(() => getFormDefaultValues(fakeRouter.query, undefined, retrySubmissions));
    const payload: SubmitRequestBody = {
      address: '0x1', name: 'Tag', requesterName: 'Alice', requesterEmail: 'alice@example.com', tagType: 'generic', meta: { ownerStatement: 'owner' },
    };
    const sent = { status: 'ok' as const, payload: { ...payload, address: '0x3' }, submission: PUBLIC_TAG_APPLICATION_ROW };
    const send = (items: FormSubmitResult) => () => onSubmitResult(items);
    const mixed: FormSubmitResult = [
      sent,
      { status: 'error', error: 'First error', payload },
      { status: 'error', error: 'Other error', payload: { ...payload, name: 'Other', address: '0x2' } },
    ];
    return (
      <div>
        <output>{ JSON.stringify(defaults) }</output>
        <button onClick={ send([ sent ]) }>send ok</button>
        <button onClick={ send(mixed) }>send failing</button>
      </div>
    );
  }
  return { 'default': Form };
});

const click = async(text: string | RegExp) => act(async() => {
  fireEvent.click(screen.getByText(text));
});
const getFormDefaults = () => JSON.parse(screen.getByRole('status').textContent ?? '');

describe('PublicTagsSubmit', () => {
  beforeEach(() => {
    fakeRouter.query = {};
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('fills the form again when the user edits a failed request', async() => {
    render(<PublicTagsSubmit/>);
    await click('send failing');
    await click('Edit');

    expect(getFormDefaults()).toMatchObject({
      addresses: [ { hash: '0x1' }, { hash: '0x2' } ],
      tags: [ { name: 'Tag' }, { name: 'Other' } ],
      requesterName: 'Alice',
      requesterEmail: 'alice@example.com',
    });
    expect(fakeRouter.query).toEqual({});
  });

  it('also fills in the address when the user starts over from one failed item', async() => {
    render(<PublicTagsSubmit/>);
    await click('send failing');
    fireEvent.click(screen.getAllByText(/Start\s+over/)[1]);

    expect(getFormDefaults()).toMatchObject({ addresses: [ { hash: '0x2' } ], tags: [ { name: 'Other' } ], requesterName: 'Alice' });
    expect(fakeRouter.query).toEqual({});
  });

  it('shows an empty form when the user goes back after a successful request', async() => {
    render(<PublicTagsSubmit/>);
    await click('send failing');
    await click('Edit');
    await click('send ok');
    expect(screen.getByText('My requests')).toBeTruthy();

    await act(async() => {
      await fakeRouter.push({});
    });
    expect(getFormDefaults()).toMatchObject({ addresses: [ { hash: '' } ], tags: [ { name: '' } ] });
  });

  it.each([ 'cancelled', 'failed' ])('keeps the receipt after a %s navigation instead of offering to resend', async(outcome) => {
    const push = vi.spyOn(fakeRouter, 'push');
    if (outcome === 'cancelled') {
      push.mockResolvedValueOnce(false);
    } else {
      push.mockRejectedValueOnce(new Error('Navigation failed'));
    }
    render(<PublicTagsSubmit/>);
    await click('send failing');
    await click('Edit');
    await click('send ok');

    expect(push).toHaveBeenCalledOnce();
    expect(screen.getByText(/Success!/)).toBeTruthy();
    expect(screen.queryByText('send ok')).toBeNull();
    await click('Add new tag');
    expect(getFormDefaults()).toMatchObject({ addresses: [ { hash: '' } ], tags: [ { name: '' } ] });
  });
});
