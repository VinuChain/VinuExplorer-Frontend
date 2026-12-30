import { afterEach, describe, expect, it, vi } from 'vitest';

import { make } from './title';

const meta = vi.hoisted(() => ({ promoteBlockscoutInTitle: true }));

vi.mock('configs/app', () => ({ 'default': { features: { marketplace: { isEnabled: false } }, meta } }));

describe('page titles', () => {
  afterEach(() => {
    meta.promoteBlockscoutInTitle = true;
  });

  it('names the service once and distinguishes clusters from domains', () => {
    expect(make('/name-services')).toBe('VinuChain Name Service (VNS) - %network_name% explorer | VinuExplorer');
    expect(make('/name-services/clusters/[name]')).toBe('%network_name% %name% cluster details | VinuExplorer');
    expect(make('/name-services/domains/[name]')).toBe('%network_name% VNS: %name% domain details | VinuExplorer');
  });

  it('respects the suffix setting without changing the home page', () => {
    const home = make('/');
    meta.promoteBlockscoutInTitle = false;
    expect(make('/txs')).not.toContain(' | VinuExplorer');
    expect(make('/')).toBe(home);
  });
});
