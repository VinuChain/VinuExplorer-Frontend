import type { GetServerSidePropsContext } from 'next';

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { base } from './handlers';

const appConfig = vi.hoisted(() => ({ protocol: 'https' }));

vi.mock('configs/app', () => ({
  'default': { app: appConfig, features: { adsBanner: { isEnabled: false } } },
}));

const UUID = '7d4bbd0c-2a53-4a4c-9f0c-0d3f1f1a2b3c';

function createContext(cookie?: string) {
  const setHeader = vi.fn();
  const context = {
    query: {},
    req: {
      headers: {
        host: 'localhost:3000',
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36',
        'accept-language': 'en',
        'sec-fetch-site': 'none',
        cookie,
      },
    },
    res: { setHeader },
  } as unknown as GetServerSidePropsContext;

  return { context, setHeader };
}

beforeEach(() => {
  fetchMock.resetMocks();
});

describe('base()', () => {
  it('sends no request when a visitor opens a page', async() => {
    await base(createContext(`uuid=${ UUID }`).context);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps the visitor ID of the cookie', async() => {
    const { context, setHeader } = createContext(`uuid=${ UUID }`);

    expect(await base(context)).toMatchObject({ props: { uuid: UUID } });
    expect(setHeader).not.toHaveBeenCalled();
  });

  it.each([
    [ 'https', '; Secure' ],
    [ 'http', '' ],
  ])('gives a new visitor an ID on %s', async(protocol, suffix) => {
    appConfig.protocol = protocol;
    const { context, setHeader } = createContext();

    const result = await base(context);

    const uuid = 'props' in result ? (await result.props).uuid : undefined;
    expect(uuid).toMatch(/^[\da-f-]{36}$/);
    expect(setHeader).toHaveBeenCalledWith('Set-Cookie', `uuid=${ uuid }; Path=/; SameSite=Lax${ suffix }`);
  });
});
