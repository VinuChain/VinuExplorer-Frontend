import BigNumber from 'bignumber.js';

import { WEI } from 'ui/shared/value/utils';

// Wei amounts exceed what a JS number holds exactly, so they stay strings until BigNumber divides them.
export function formatVc(wei: string, decimals: number): string {
  const value = new BigNumber(wei);

  if (!value.isFinite()) {
    return '-';
  }

  return value.dividedBy(WEI).toFormat(decimals);
}

// Epoch durations run to hours, so hh:mm:ss rather than a relative phrase -
// "4 hours ago" would lose the seconds that distinguish one epoch from the next.
export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return '-';
  }

  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  const pad = (n: number) => String(n).padStart(2, '0');

  return `${ pad(hours) }:${ pad(minutes) }:${ pad(rest) }`;
}
