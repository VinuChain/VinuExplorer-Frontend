// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PublicTagsSubmitForm from './PublicTagsSubmitForm';

const { apiFetch, executeAsync, requests } = vi.hoisted(() => ({ apiFetch: vi.fn(), executeAsync: vi.fn(), requests: vi.fn() }));

vi.mock('next/router', () => ({ useRouter: () => ({ query: {}, replace: vi.fn() }) }));
vi.mock('configs/app', () => ({ 'default': { chain: { id: '1' }, services: { reCaptchaV2: { siteKey: 'key' } } } }));
vi.mock('lib/api/useApiFetch', () => ({ 'default': () => apiFetch }));
vi.mock('lib/hooks/useIsMobile', () => ({ 'default': () => false }));
vi.mock('ui/shared/reCaptcha/ReCaptcha', () => ({ 'default': () => null }));
vi.mock('ui/shared/reCaptcha/useReCaptcha', () => ({ 'default': () => ({ executeAsync }) }));
vi.mock('./utils', () => ({
  convertFormDataToRequestsBody: requests, getFormDefaultValues: () => ({}), getUpdateTarget: () => undefined, isUpdateMode: () => false,
}));
vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  return {
    [String('Box')]: Block, [String('Grid')]: Block, [String('GridItem')]: Block, [String('Text')]: Block,
    chakra: { form: ({ children, onSubmit }: React.ComponentProps<'form'>) => <form onSubmit={ onSubmit }>{ children }</form>, div: Block, span: Block },
  };
});
vi.mock('toolkit/chakra/alert', () => ({ [String('Alert')]: ({ children }: { children?: React.ReactNode }) => <div role="alert">{ children }</div> }));
vi.mock('toolkit/chakra/button', () => ({ [String('Button')]: ({ children }: { children?: React.ReactNode }) => <button type="submit">{ children }</button> }));
vi.mock('toolkit/chakra/heading', () => ({ [String('Heading')]: () => null }));
vi.mock('toolkit/components/forms/fields/FormFieldEmail', () => ({ [String('FormFieldEmail')]: () => null }));
vi.mock('toolkit/components/forms/fields/FormFieldRadio', () => ({ [String('FormFieldRadio')]: () => null }));
vi.mock('toolkit/components/forms/fields/FormFieldText', () => ({ [String('FormFieldText')]: () => null }));
vi.mock('toolkit/components/forms/fields/FormFieldUrl', () => ({ [String('FormFieldUrl')]: () => null }));
vi.mock('toolkit/components/Hint/Hint', () => ({ [String('Hint')]: () => null }));
vi.mock('./fields/PublicTagsSubmitFieldAddresses', () => ({ 'default': () => null }));
vi.mock('./fields/PublicTagsSubmitFieldTags', () => ({ 'default': () => null }));
vi.mock('./fields/PublicTagsUpdateFields', () => ({ 'default': () => null }));

const submit = async(onSubmitResult: (result: unknown) => void) => {
  render(<PublicTagsSubmitForm onSubmitResult={ onSubmitResult }/>);
  await act(async() => {
    fireEvent.click(screen.getByText('Send request'));
    await new Promise((resolve) => setTimeout(resolve, 0));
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
});
