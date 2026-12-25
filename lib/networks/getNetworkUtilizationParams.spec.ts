import { describe, expect, it } from 'vitest';

import getNetworkUtilizationParams from './getNetworkUtilizationParams';

describe('getNetworkUtilizationParams', () => {
  it.each([ 0, 1.73e-8, 0.0099 ])('treats %p as not measurable', (value) => {
    expect(getNetworkUtilizationParams(value).isMeasurable).toBe(false);
  });

  it.each([ 0.01, 12.5, 100 ])('treats %p as measurable', (value) => {
    expect(getNetworkUtilizationParams(value).isMeasurable).toBe(true);
  });

  it('still classifies load and colour', () => {
    expect(getNetworkUtilizationParams(90).load).toBe('high');
    expect(getNetworkUtilizationParams(60).load).toBe('medium');
    expect(getNetworkUtilizationParams(10).load).toBe('low');
  });
});
