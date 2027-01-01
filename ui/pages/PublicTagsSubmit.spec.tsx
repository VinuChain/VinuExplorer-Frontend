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
const pending: { finish?: (result: FormSubmitResult) => void } = vi.hoisted(() => ({}));

const UPDATE: SubmitRequestBody = {
  address: '0x1', name: 'vir-official', submissionType: 'update', requesterName: 'Alice', requesterEmail: 'alice@example.com', meta: { bgColor: '#112233' },
};
const UPDATE_QUERY = { submissionType: 'update', address: '0x1', tagLabel: 'vir-official', tagName: 'Vinu Republic' };
const ACCEPTED: FormSubmitResult = [ {
  status: 'ok', payload: { ...UPDATE, submissionType: undefined, name: 'Late' }, submission: PUBLIC_TAG_APPLICATION_ROW,
} ];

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
vi.mock('toolkit/components/loaders/ContentLoader', () => {
  const ContentLoader = () => <div>Loading</div>;
  return { ContentLoader };
});
vi.mock('toolkit/components/RoutedTabs/RoutedTabs', () => ({
  'default': ({ tabs, onValueChange }: { tabs: Array<{ id: string; component: React.ReactNode }>; onValueChange: (tab: { value: string }) => void }) => {
    const handleClick = (value: string) => () => {
      fakeRouter.push({ query: { ...fakeRouter.query, tab: value } });
      onValueChange({ value });
    };
    return (
      <div>
        { tabs.map(({ id }) => <button key={ id } onClick={ handleClick(id) }>tab: { id }</button>) }
        { tabs.find(({ id }) => id === (fakeRouter.query.tab ?? 'submit-tag'))?.component }
      </div>
    );
  },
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
    onInterrupt: () => void;
    otherResult?: FormSubmitResult;
    retrySubmissions?: Array<SubmitRequestBody>;
  }
  function Form({ onSubmitResult, onInterrupt, otherResult, retrySubmissions }: Props) {
    const isSending = React.useRef(false);
    React.useEffect(() => () => {
      if (isSending.current) {
        onInterrupt();
      }
    }, [ onInterrupt ]);
    const startSending = React.useCallback(() => {
      isSending.current = true;
      pending.finish = onSubmitResult;
    }, [ onSubmitResult ]);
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
    const retried: FormSubmitResult = (retrySubmissions ?? []).map((item) => ({ ...sent, payload: item }));
    return (
      <div>
        <output>{ JSON.stringify(defaults) }</output>
        <i data-testid="other">{ otherResult?.map(({ status, payload }) => `${ status } ${ payload.name }`).join() }</i>
        <button onClick={ startSending }>start sending</button>
        <button onClick={ send(retried) }>send all ok</button>
        <button onClick={ send([ { status: 'unknown', error: 'Not confirmed', payload } ]) }>send unknown</button>
        <button onClick={ send([ { status: 'error', error: 'Rejected', payload: UPDATE } ]) }>send failing update</button>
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
    fireEvent.click(screen.getAllByText('Start over')[1]);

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

  it('keeps the other failures when the user starts over from one of them', async() => {
    render(<PublicTagsSubmit/>);
    await click('send failing');
    fireEvent.click(screen.getAllByText('Start over')[1]);
    expect(screen.getByTestId('other').textContent).toBe('ok Tag,error Tag');

    await click('send all ok');
    expect(screen.queryByText(/Success!/)).toBeNull();
    expect(screen.getByText('First error')).toBeTruthy();
    expect(screen.queryByText('Other error')).toBeNull();

    await click('Edit');
    expect(getFormDefaults()).toMatchObject({ addresses: [ { hash: '0x1' } ], tags: [ { name: 'Tag' } ] });
    expect(screen.getByTestId('other').textContent).toBe('ok Tag,ok Other');
    await click('send all ok');
    expect(screen.getByText('My requests')).toBeTruthy();
  });

  it('keeps a failed result while the user looks at My requests', async() => {
    render(<PublicTagsSubmit/>);
    await click('send failing');
    await click('tab: my-requests');
    expect(screen.queryByText('First error')).toBeNull();
    await click('tab: submit-tag');
    expect(screen.getByText('First error')).toBeTruthy();
    expect(screen.queryByText('send ok')).toBeNull();
  });

  it('only sends an unconfirmed request again when the user asks for it', async() => {
    render(<PublicTagsSubmit/>);
    await click('send unknown');
    expect(screen.getByText('Not confirmed')).toBeTruthy();
    expect(screen.queryByText(/Success!/)).toBeNull();
    expect(screen.queryByText('Edit')).toBeNull();
    await click('Send again');
    expect(getFormDefaults()).toMatchObject({ addresses: [ { hash: '0x1' } ], tags: [ { name: 'Tag' } ] });
  });

  it('does not offer the form again while an interrupted request is being answered', async() => {
    render(<PublicTagsSubmit/>);
    await click('start sending');
    await click('tab: my-requests');
    await click('tab: submit-tag');
    expect(screen.getByText('Loading')).toBeTruthy();
    expect(screen.queryByText('send ok')).toBeNull();

    await act(async() => pending.finish?.([ ...ACCEPTED, { status: 'error', error: 'You left', payload: UPDATE } ]));
    expect(screen.queryByText('Loading')).toBeNull();
    expect(screen.getByText('You left')).toBeTruthy();
  });

  it('does not show a late result in the form for another tag', async() => {
    render(<PublicTagsSubmit/>);
    await click('start sending');
    await act(async() => {
      await fakeRouter.push({ query: UPDATE_QUERY });
    });
    await act(async() => pending.finish?.(ACCEPTED));
    expect(fakeRouter.query).toEqual(UPDATE_QUERY);
    expect(screen.queryByText(/Success!/)).toBeNull();
    expect(getFormDefaults()).toMatchObject({ tags: [ { name: 'vir-official' } ] });
  });

  it('does not navigate back when a request is accepted after the user left the page', async() => {
    const push = vi.spyOn(fakeRouter, 'push');
    const { unmount } = render(<PublicTagsSubmit/>);
    await click('start sending');
    unmount();
    await act(async() => pending.finish?.(ACCEPTED));
    expect(push).not.toHaveBeenCalled();
  });

  it('fills in a failed update again for the same tag', async() => {
    fakeRouter.query = UPDATE_QUERY;
    render(<PublicTagsSubmit/>);
    await click('send failing update');
    expect(screen.getByText('Rejected')).toBeTruthy();
    await click('Edit');
    expect(getFormDefaults()).toMatchObject({
      addresses: [ { hash: '0x1' } ], tags: [ { name: 'vir-official', bgColor: '#112233' } ], requesterName: 'Alice',
    });
    expect(fakeRouter.query).toEqual(UPDATE_QUERY);
  });
});
