// @vitest-environment jsdom

import type { UseQueryResult } from '@tanstack/react-query';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import type { UserInfo } from 'types/api/account';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MyProfileEmail from './MyProfileEmail';

const { apiFetch, account, fetchProtectedResource } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  account: { isEnabled: true, authUrl: undefined as string | undefined },
  fetchProtectedResource: vi.fn(),
}));

vi.mock('@tanstack/react-query', () => ({ useQueryClient: () => ({ setQueryData: vi.fn() }) }));
vi.mock('configs/app', () => ({ 'default': { features: { account }, services: { reCaptchaV2: { siteKey: 'key' } } } }));
vi.mock('lib/api/resources', () => ({ resourceKey: (name: string) => name }));
vi.mock('lib/api/useApiFetch', () => ({ 'default': () => apiFetch }));
vi.mock('lib/mixpanel', () => ({ logEvent: vi.fn(), EventTypes: {} }));
vi.mock('@chakra-ui/react', () => ({
  chakra: { form: ({ children, onSubmit }: React.ComponentProps<'form'>) => <form onSubmit={ onSubmit }>{ children }</form> },
}));
vi.mock('toolkit/chakra/button', () => ({
  [String('Button')]: ({ children }: { children?: React.ReactNode }) => <button type="submit">{ children }</button>,
}));
vi.mock('toolkit/chakra/heading', () => ({ [String('Heading')]: () => null }));
vi.mock('toolkit/chakra/toaster', () => ({ toaster: { success: vi.fn(), error: vi.fn() } }));
vi.mock('toolkit/components/forms/fields/FormFieldText', async() => {
  const { useFormContext } = await import('react-hook-form');
  const Field = ({ name, required }: { name: string; required?: boolean }) => (
    <input aria-label={ name } { ...useFormContext().register(name, { required }) }/>
  );
  return { [String('FormFieldText')]: Field };
});
vi.mock('ui/shared/IconSvg', () => ({ 'default': () => null }));
vi.mock('toolkit/components/forms/fields/FormFieldEmail', async() => {
  const { useFormContext } = await import('react-hook-form');
  const Field = ({ readOnly, required }: { readOnly?: boolean; required?: boolean }) => (
    <input aria-label="email" readOnly={ readOnly } { ...useFormContext().register('email', { required }) }/>
  );
  return { [String('FormFieldEmail')]: Field };
});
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

const profileQuery = { data: { name: 'Old name', nickname: 'nick', email: null } } as unknown as UseQueryResult<UserInfo, unknown>;

const type = (label: string, value: string) => fireEvent.input(screen.getByLabelText(label), { target: { value } });
const save = () => act(async() => {
  fireEvent.click(screen.getByText('Save changes'));
  await new Promise((resolve) => setTimeout(resolve, 0));
});

describe('MyProfileEmail', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    account.authUrl = undefined;
    apiFetch.mockResolvedValue({ name: 'New name', nickname: 'nick', email: null });
    fetchProtectedResource.mockResolvedValue(undefined);
  });

  afterEach(cleanup);

  it('does not save the name again when only the email step failed', async() => {
    fetchProtectedResource.mockRejectedValue(new Error('Too many requests'));
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', 'New name');
    type('email', 'a@example.com');
    await save();
    await save();

    expect(fetchProtectedResource).toHaveBeenCalledTimes(2);
    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect((screen.getByLabelText('email') as HTMLInputElement).value).toBe('a@example.com');
  });

  it('saves a new name for a user without an email', async() => {
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', 'New name');
    await save();

    expect(apiFetch).toHaveBeenCalledTimes(1);
    expect(fetchProtectedResource).not.toHaveBeenCalled();
  });

  it('opens the confirmation step after sending a code', async() => {
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('email', 'a@example.com');
    await save();

    expect(screen.getByText('Confirmation code')).toBeTruthy();
  });

  it('lets a user without a name add just an email', async() => {
    const nameless = { data: { name: null, nickname: null, email: null } } as unknown as UseQueryResult<UserInfo, unknown>;
    render(<MyProfileEmail profileQuery={ nameless }/>);
    type('email', 'a@example.com');
    await save();

    expect(fetchProtectedResource).toHaveBeenCalledTimes(1);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('does not save an emptied name', async() => {
    render(<MyProfileEmail profileQuery={ profileQuery }/>);
    type('name', '');
    await save();

    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('does not offer to link an email when an external provider handles sign-in', () => {
    account.authUrl = '/auth/provider';
    render(<MyProfileEmail profileQuery={ profileQuery }/>);

    expect((screen.getByLabelText('email') as HTMLInputElement).readOnly).toBe(true);
    expect(screen.queryByText('Save changes')).toBeNull();
  });
});
