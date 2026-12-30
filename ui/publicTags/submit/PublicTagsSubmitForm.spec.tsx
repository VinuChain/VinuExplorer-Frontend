// @vitest-environment jsdom

import React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from 'vitest/lib';

import PublicTagsSubmitForm from './PublicTagsSubmitForm';

const { apiFetch, executeAsync, requests } = vi.hoisted(() => ({ apiFetch: vi.fn(), executeAsync: vi.fn(), requests: vi.fn() }));

const empty = vi.hoisted(() => () => null);

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, replace: vi.fn() }) }));
vi.mock('configs/app', () => ({ 'default': { chain: { id: '1' }, services: { reCaptchaV2: { siteKey: 'key' } } } }));
vi.mock('lib/api/useApiFetch', () => ({ 'default': () => apiFetch }));
vi.mock('lib/hooks/useIsMobile', () => ({ 'default': () => false }));
vi.mock('ui/shared/reCaptcha/ReCaptcha', () => ({ 'default': empty }));
vi.mock('ui/shared/reCaptcha/useReCaptcha', () => ({ 'default': () => ({ executeAsync }) }));
vi.mock('./utils', () => ({
  convertFormDataToRequestsBody: requests, getFormDefaultValues: () => ({}), getUpdateTarget: () => undefined, isUpdateMode: () => false,
}));
vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return {
    Box: Block, Grid: Block, GridItem: Block, Text: Block,
    chakra: { form: ({ children, onSubmit }: React.ComponentProps<'form'>) => <form onSubmit={ onSubmit }>{ children }</form>, div: Block, span: Block },
  };
});
vi.mock('toolkit/chakra/alert', () => {
  const Alert = ({ children }: { children?: React.ReactNode }) => <div role="alert">{ children }</div>;
  return { Alert };
});
vi.mock('toolkit/chakra/button', () => {
  const Button = ({ children }: { children?: React.ReactNode }) => <button type="submit">{ children }</button>;
  return { Button };
});
vi.mock('toolkit/chakra/heading', () => ({ Heading: empty }));
vi.mock('toolkit/components/forms/fields/FormFieldEmail', () => ({ FormFieldEmail: empty }));
vi.mock('toolkit/components/forms/fields/FormFieldRadio', () => ({ FormFieldRadio: empty }));
vi.mock('toolkit/components/forms/fields/FormFieldText', () => ({ FormFieldText: empty }));
vi.mock('toolkit/components/forms/fields/FormFieldUrl', () => ({ FormFieldUrl: empty }));
vi.mock('toolkit/components/Hint/Hint', () => ({ Hint: empty }));
vi.mock('./fields/PublicTagsSubmitFieldAddresses', () => ({ 'default': empty }));
vi.mock('./fields/PublicTagsSubmitFieldTags', () => ({ 'default': empty }));
vi.mock('./fields/PublicTagsUpdateFields', () => ({ 'default': empty }));

const submit = async(onSubmitResult: (result: unknown) => void) => {
  render(<PublicTagsSubmitForm onSubmitResult={ onSubmitResult }/>);
  await act(async() => {
    fireEvent.click(screen.getByText('Send request'));
  });
};

describe('PublicTagsSubmitForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requests.mockReturnValue([ { name: 'first' }, { name: 'second' }, { name: 'third' } ]);
    apiFetch.mockResolvedValue({ id: 1 });
  });

  afterEach(cleanup);

  it('reports what was and was not sent when the user closes a later captcha', async() => {
    executeAsync.mockResolvedValueOnce('token').mockRejectedValue(new Error('ReCaptcha is not solved'));
    const onSubmitResult = vi.fn();
    await submit(onSubmitResult);

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(executeAsync).toHaveBeenCalledTimes(2);
    expect(onSubmitResult.mock.lastCall?.[0]).toMatchObject([
      { status: 'ok', payload: { name: 'first' } },
      { status: 'error', payload: { name: 'second' } },
      { status: 'error', payload: { name: 'third' } },
    ]);
  });

  it('keeps the form and explains why when the first captcha is not solved', async() => {
    executeAsync.mockResolvedValue(null);
    const onSubmitResult = vi.fn();
    await submit(onSubmitResult);

    expect(apiFetch).not.toHaveBeenCalled();
    expect(onSubmitResult).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/captcha/i);
  });

  it('requires a matching request for every row before starting the captcha', async() => {
    requests.mockReturnValueOnce([]);
    const onSubmitResult = vi.fn();
    await submit(onSubmitResult);

    expect(executeAsync).not.toHaveBeenCalled();
    expect(onSubmitResult).not.toHaveBeenCalled();
    expect(screen.getByRole('alert').textContent).toMatch(/unmatched/i);
  });
});
