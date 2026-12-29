// @vitest-environment jsdom

import { afterEach, expect, it } from 'vitest';
import { cleanup, renderHook } from 'vitest/lib';

import useTxsRefreshError from './useTxsRefreshError';

afterEach(cleanup);

const success: Parameters<typeof useTxsRefreshError>[0] = {
  dataUpdatedAt: 1,
  error: null,
  isError: false,
  isPlaceholderData: false,
};
const failure = (status: number) => ({ ...success, error: { status, statusText: 'Failed' }, isError: true });

it.each([ 401, 403 ])('requires another success after a %s before retaining rows', (status) => {
  const { result, rerender } = renderHook(useTxsRefreshError, { initialProps: success });
  rerender(failure(400));
  expect(result.current).toBe(true);
  rerender(failure(status));
  expect(result.current).toBe(false);
  rerender(failure(400));
  expect(result.current).toBe(false);
  rerender({ ...success, dataUpdatedAt: 2 });
  rerender({ ...failure(500), dataUpdatedAt: 2 });
  expect(result.current).toBe(true);
});

it('does not treat an initial failure without placeholder data as a failed refresh', () => {
  const { result, rerender } = renderHook(useTxsRefreshError, { initialProps: { ...success, dataUpdatedAt: 0 } });
  rerender({ ...failure(500), dataUpdatedAt: 0 });
  expect(result.current).toBe(false);
});

it('does not treat a placeholder or a different snapshot as a previous success', () => {
  const { result, rerender } = renderHook(useTxsRefreshError, { initialProps: { ...success, isPlaceholderData: true } });
  rerender(failure(400));
  expect(result.current).toBe(false);
  rerender(success);
  rerender({ ...failure(400), dataUpdatedAt: 2 });
  expect(result.current).toBe(false);
});
