import type { GetServerSidePropsContext } from 'next';

import { getServerSideProps } from 'pages/epochs/index';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { features } = vi.hoisted(() => ({
  features: { celo: { isEnabled: false }, vinuEpochs: { isEnabled: false } },
}));

vi.mock('configs/app', () => ({ 'default': { features } }));
vi.mock('configs/multichain', () => ({ 'default': () => undefined }));
vi.mock('./handlers', () => ({ base: async() => ({ props: {} }) }));
vi.mock('nextjs/PageNextJs', () => ({ 'default': () => null }));
vi.mock('next/dynamic', () => ({ 'default': () => () => null }));

const load = () => getServerSideProps({} as GetServerSidePropsContext);

describe('/epochs', () => {
  beforeEach(() => {
    features.celo.isEnabled = false;
    features.vinuEpochs.isEnabled = false;
  });

  it('is not found when neither epochs feature is enabled', async() => {
    expect(await load()).toEqual({ notFound: true });
  });

  it.each([ 'celo', 'vinuEpochs' ] as const)('opens when the %s feature is enabled', async(name) => {
    features[name].isEnabled = true;
    expect(await load()).toEqual({ props: {} });
  });
});
