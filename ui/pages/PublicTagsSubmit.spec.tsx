// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import type { FormSubmitResult } from 'ui/publicTags/submit/types';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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
    },
  };
  return { fakeRouter };
});

vi.mock('next/router', async() => {
  const { useSyncExternalStore } = await import('react');
  return {
    useRouter: () => {
      const query = useSyncExternalStore(fakeRouter.subscribe, () => fakeRouter.query);
      return { query, isReady: true, push: fakeRouter.push };
    },
  };
});
vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ invalidateQueries: async() => undefined }) }));
vi.mock('lib/api/useApiQuery', () => ({ 'default': () => ({ data: { tagTypes: [] }, isPending: false }) }));
vi.mock('lib/hooks/useIsMobile', () => ({ 'default': () => false }));
vi.mock('ui/snippets/auth/useProfileQuery', () => ({ 'default': () => ({ data: { name: 'User' }, isLoading: false }) }));
vi.mock('ui/snippets/auth/useRedirectForInvalidAuthToken', () => ({ 'default': () => undefined }));
vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return { [String('Box')]: Block, [String('Flex')]: Block, [String('Grid')]: Block, [String('GridItem')]: Block };
});
vi.mock('toolkit/chakra/alert', () => ({ [String('Alert')]: ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('toolkit/chakra/heading', () => ({ [String('Heading')]: () => null }));
vi.mock('toolkit/chakra/button', () => ({
  [String('Button')]: ({ children, onClick }: { children?: React.ReactNode; onClick?: () => void }) => <button onClick={ onClick }>{ children }</button>,
}));
vi.mock('toolkit/chakra/link', () => ({
  [String('Link')]: ({ children, href }: { children?: React.ReactNode; href: string }) => {
    const handleClick = React.useCallback(() => {
      const query: Query = {};
      new URL(href, 'http://localhost').searchParams.forEach((value, key) => {
        query[key] = value;
      });
      fakeRouter.push({ query });
    }, [ href ]);
    return <span onClick={ handleClick }>{ children }</span>;
  },
}));
vi.mock('toolkit/components/loaders/ContentLoader', () => ({ [String('ContentLoader')]: () => null }));
vi.mock('toolkit/components/RoutedTabs/RoutedTabs', () => ({
  'default': ({ tabs }: { tabs: Array<{ id: string; component: React.ReactNode }> }) =>
    <div>{ tabs.find(({ id }) => id === (fakeRouter.query.tab ?? 'submit-tag'))?.component }</div>,
}));
vi.mock('ui/publicTags/list/PublicTagApplicationsList', () => ({ 'default': () => <div>My requests</div> }));
vi.mock('ui/publicTags/list/PublicTagApplicationPreview', () => ({ 'default': () => null }));
vi.mock('ui/shared/entities/address/AddressEntity', () => ({ 'default': () => null }));
vi.mock('ui/shared/EntityTags/EntityTag', () => ({ 'default': () => null }));
vi.mock('ui/shared/AccountPageDescription', () => ({ 'default': () => null }));
vi.mock('ui/shared/Page/PageTitle', () => ({ 'default': () => null }));

// Like the real form, this one reads its defaults from the URL once, when it mounts.
vi.mock('ui/publicTags/submit/PublicTagsSubmitForm', () => ({
  'default': function Form({ onSubmitResult }: { onSubmitResult: (result: FormSubmitResult) => void }) {
    const [ defaults ] = React.useState(fakeRouter.query);
    const submit = (status: 'ok' | 'error') => () => onSubmitResult([ {
      status, error: 'Failed', payload: { address: '0x1', name: 'Tag', requesterName: 'Alice', requesterEmail: 'a@b.c', meta: {} },
    } as never ]);
    return (
      <div>
        <output>{ JSON.stringify(defaults) }</output>
        <button onClick={ submit('ok') }>send ok</button>
        <button onClick={ submit('error') }>send failing</button>
      </div>
    );
  },
}));

const click = async(text: string | RegExp) => act(async() => {
  fireEvent.click(screen.getByText(text));
  await new Promise((resolve) => setTimeout(resolve, 0));
});
const getFormDefaults = () => JSON.parse(screen.getByRole('status').textContent ?? '');

describe('PublicTagsSubmit', () => {
  beforeEach(() => {
    fakeRouter.query = {};
  });

  afterEach(cleanup);

  it('fills the form again when the user edits a failed request', async() => {
    render(<PublicTagsSubmit/>);
    await click('send failing');
    await click('Edit');

    expect(getFormDefaults()).toMatchObject({ addresses: [ '0x1' ], requesterName: 'Alice', requesterEmail: 'a@b.c' });
  });

  it('also fills in the address when the user starts over from one failed item', async() => {
    render(<PublicTagsSubmit/>);
    await click('send failing');
    await click(/Start\s+over/);

    expect(getFormDefaults()).toMatchObject({ requesterName: 'Alice', addresses: expect.anything() });
  });

  it('shows an empty form when the user goes back after a successful request', async() => {
    render(<PublicTagsSubmit/>);
    await click('send ok');
    expect(screen.getByText('My requests')).toBeTruthy();

    await act(() => fakeRouter.push({}));
    expect(getFormDefaults()).toEqual({});
  });
});
