import { NextRequest } from 'next/server';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { account } from './account';

const { accountFeature } = vi.hoisted(() => ({
  accountFeature: { isEnabled: true, authUrl: undefined as string | undefined },
}));

vi.mock('configs/app', () => ({
  'default': { app: { baseUrl: 'https://explorer.test' }, features: { account: accountFeature } },
}));

const getRedirect = (path: string, headers?: Record<string, string>) => {
  const location = account(new NextRequest(`https://explorer.test${ path }`, { headers }))?.headers.get('location');
  return location ? new URL(location) : undefined;
};

describe('account middleware', () => {
  beforeEach(() => {
    accountFeature.authUrl = undefined;
  });

  it('sends signed-out users to the home page when there is no external sign-in', () => {
    expect(getRedirect('/account/watchlist')?.href).toBe('https://explorer.test/');
  });

  it('sends signed-out users to the external sign-in and remembers the page', () => {
    accountFeature.authUrl = '/auth/auth0';
    const url = getRedirect('/txs?tab=watchlist&q=a%20b');

    expect(url?.origin).toBe('https://explorer.test');
    expect(url?.pathname).toBe('/auth/auth0');
    expect(url?.searchParams.get('path')).toBe('/txs?tab=watchlist&q=a%20b');
  });

  it('keeps the query of an absolute sign-in address', () => {
    accountFeature.authUrl = 'https://auth.test/login?client=explorer';
    const url = getRedirect('/auth/profile');

    expect(url?.origin).toBe('https://auth.test');
    expect(url?.searchParams.get('client')).toBe('explorer');
    expect(url?.searchParams.get('path')).toBe('/auth/profile');
  });

  it('lets public pages and signed-in users through', () => {
    accountFeature.authUrl = '/auth/auth0';
    expect(getRedirect('/txs')).toBeUndefined();
    expect(getRedirect('/account/watchlist', { cookie: '_explorer_key=token' })).toBeUndefined();
  });
});
