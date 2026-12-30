import type { GetServerSidePropsContext } from 'next';

import sitemap from 'deploy/tools/sitemap-generator/next-sitemap.config';
import { getServerSideProps } from 'pages/epochs/index';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { features } = vi.hoisted(() => ({
  features: { celo: { isEnabled: false }, vinuEpochs: { isEnabled: false } },
}));

vi.mock('configs/app', () => ({ 'default': { features } }));
vi.mock('configs/multichain', () => ({ 'default': () => undefined }));
vi.mock('./handlers', () => ({ base: async() => ({ props: {} }) }));
vi.mock('nextjs/PageNextJs', () => ({ 'default': () => null }));
vi.mock('next/dynamic', () => ({ 'default': () => () => null }));

describe('/epochs', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    { celo: false, vinu: false, enabled: false },
    { celo: true, vinu: false, enabled: true },
    { celo: false, vinu: true, enabled: true },
    { celo: true, vinu: true, enabled: true },
  ])('matches the sitemap when Celo=$celo and Vinu=$vinu', async({ celo, vinu, enabled }) => {
    features.celo.isEnabled = celo;
    features.vinuEpochs.isEnabled = vinu;
    vi.stubEnv('NEXT_PUBLIC_CELO_ENABLED', String(celo));
    vi.stubEnv('NEXT_PUBLIC_VINU_EPOCHS_ENABLED', String(vinu));

    const page = await getServerSideProps({} as GetServerSidePropsContext);
    const entry = await sitemap.transform(sitemap, '/epochs');

    expect(page).toEqual(enabled ? { props: {} } : { notFound: true });
    expect(entry?.loc).toBe(enabled ? '/epochs' : undefined);
  });
});
