// @vitest-environment jsdom

import type { UseQueryResult } from '@tanstack/react-query';
import React from 'react';

import type { UserInfo } from 'types/api/account';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from 'vitest/lib';

import MyProfileEmail from './MyProfileEmail';

const { apiFetch, account, fetchProtectedResource } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  account: { isEnabled: true, authUrl: undefined as string | undefined },
  fetchProtectedResource: vi.fn(),
}));

vi.mock('configs/app', () => ({ 'default': { features: { account }, services: { reCaptchaV2: { siteKey: 'key' } } } }));
vi.mock('lib/api/resources', () => ({ resourceKey: (name: string) => name }));
vi.mock('lib/api/useApiFetch', () => ({ 'default': () => apiFetch }));
vi.mock('lib/mixpanel', () => ({ logEvent: vi.fn(), EventTypes: {} }));
vi.mock('@chakra-ui/react', () => ({
  chakra: { form: ({ children, onSubmit }: React.ComponentProps<'form'>) => <form onSubmit={ onSubmit }>{ children }</form> },
}));
vi.mock('toolkit/chakra/button', () => {
  const Button = ({ children, disabled }: React.ComponentProps<'button'>) => <button type="submit" disabled={ disabled }>{ children }</button>;
  return { Button };
});
vi.mock('toolkit/chakra/heading', () => ({ Heading: 'h2' }));
vi.mock('toolkit/chakra/toaster', () => ({ toaster: { success: vi.fn(), error: vi.fn() } }));
vi.mock('toolkit/components/forms/fields/FormFieldText', async() => {
  const { useFormContext } = await import('react-hook-form');
  interface Props {
    name: string;
    required?: boolean;
    readOnly?: boolean;
    rules?: { pattern?: RegExp };
  }
  const Field = ({ name, required, readOnly, rules }: Props) => (
    <input aria-label={ name } aria-required={ required } readOnly={ readOnly } { ...useFormContext().register(name, { ...rules, required }) }/>
  );
  return { FormFieldText: Field };
});
vi.mock('ui/shared/IconSvg', () => ({ 'default': () => null }));
vi.mock('toolkit/hooks/useDisclosure', async() => {
  const { useState } = await import('react');
  return {
    useDisclosure: () => {
      const [ open, setOpen ] = useState(false);
      return { open, onOpen: () => setOpen(true), onClose: () => setOpen(false) };
    },
  };
});
vi.mock('ui/shared/reCaptcha/ReCaptcha', () => ({ 'default': () => null }));
vi.mock('ui/shared/reCaptcha/useReCaptcha', () => ({ 'default': () => ({ fetchProtectedResource }) }));
vi.mock('ui/snippets/auth/AuthModal', () => ({ 'default': () => <div>Confirmation code</div> }));

const profile = (name?: string, email: string | null = null) => ({ data: { name, email, address_hash: null } } as UseQueryResult<UserInfo>);
const profileQuery = profile('Old name');

const type = (label: string, value: string) => fireEvent.input(screen.getByLabelText(label), { target: { value } });
const save = () => act(async() => {
  fireEvent.click(screen.getByText('Save changes'));
});

describe('MyProfileEmail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    account.authUrl = undefined;
    apiFetch.mockResolvedValue({ name: 'New name', nickname: 'nick', email: null });
    fetchProtectedResource.mockImplementation((send) => send('test-token'));
  });

  afterEach(cleanup);

  it('does not save the name again when only the email step failed', async() => {
    apiFetch.mockResolvedValueOnce({ name: 'New name', email: null, address_hash: null })
      .mockRejectedValueOnce(new Error('Too many requests'))
      .mockResolvedValueOnce({});
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', 'New name');
    type('email', 'a@example.com');
    await save();
    expect(screen.queryByText('Confirmation code')).toBeNull();
    expect((screen.getByLabelText('email') as HTMLInputElement).value).toBe('a@example.com');
    await save();

    const sendCode = [ 'general:auth_send_otp', {
      fetchParams: {
        method: 'POST',
        body: { email: 'a@example.com', recaptcha_response: 'test-token' },
        headers: { 'recaptcha-v2-response': 'test-token' },
      },
    } ];
    expect(apiFetch.mock.calls).toEqual([
      [ 'general:user_info', { fetchParams: { method: 'PUT', body: { name: 'New name' } } } ],
      sendCode,
      sendCode,
    ]);
    expect(screen.getByText('Confirmation code')).toBeTruthy();
  });

  it('saves a new name for a user without an email', async() => {
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', 'New name');
    await save();

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(fetchProtectedResource).not.toHaveBeenCalled();
  });

  it('requires the email again when a name edit is reverted', async() => {
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', 'New name');
    expect(screen.getByLabelText('email').getAttribute('aria-required')).not.toBe('true');
    type('name', 'Old name');
    expect(screen.getByLabelText('email').getAttribute('aria-required')).toBe('true');
    await save();

    expect(apiFetch).not.toHaveBeenCalled();
    expect(fetchProtectedResource).not.toHaveBeenCalled();
  });

  it('blocks both updates when the name changes alongside an invalid email', async() => {
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', 'New name');
    type('email', 'invalid');
    await save();

    expect(apiFetch).not.toHaveBeenCalled();
    expect(fetchProtectedResource).not.toHaveBeenCalled();
  });

  it('opens the confirmation step after sending a code', async() => {
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('email', 'a@example.com');
    await save();

    expect(screen.getByText('Confirmation code')).toBeTruthy();
  });

  it('lets a user without a name add just an email', async() => {
    render(<MyProfileEmail profileQuery={ profile() }/>);
    type('email', 'a@example.com');
    await save();

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(apiFetch).toHaveBeenCalledWith('general:auth_send_otp', expect.anything());
  });

  it('adopts the confirmed email without dropping a pending name edit', () => {
    const { rerender } = render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', 'Pending name');
    type('email', 'Person@Example.com');

    rerender(<MyProfileEmail profileQuery={ profile('Old name', 'person@example.com') }/>);

    expect((screen.getByLabelText('name') as HTMLInputElement).value).toBe('Pending name');
    expect((screen.getByLabelText('email') as HTMLInputElement).value).toBe('person@example.com');
  });

  it('does not save an emptied name', async() => {
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', '');
    await save();

    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('saves the name even if a stored email does not match the entry form pattern', async() => {
    render(<MyProfileEmail profileQuery={ profile('Original name', 'o\'brien@example.com') }/>);
    type('name', 'New name');
    await save();

    expect(apiFetch).toHaveBeenCalledWith('general:user_info', { fetchParams: { method: 'PUT', body: { name: 'New name' } } });
    expect(fetchProtectedResource).not.toHaveBeenCalled();
  });

  it('does not offer to link an email when an external provider handles sign-in', () => {
    account.authUrl = '/auth/provider';
    render(<MyProfileEmail profileQuery={ profileQuery }/>);

    expect((screen.getByLabelText('email') as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByText('Save changes')).toBeNull();
  });
});
