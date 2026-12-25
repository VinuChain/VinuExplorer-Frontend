import BigNumber from 'bignumber.js';

import { currencyUnits } from 'lib/units';
import { formatBnValue, WEI } from 'ui/shared/value/utils';

export const formatFeelessPercentage = (percentage: number, totalRefunded: string | null | undefined) =>
  // The backend rounds to two decimals, so 0 can also mean "less than 0.005%". It does when there are refunds.
  percentage < 0.005 && BigNumber(totalRefunded ?? 0).gt(0) ?
    '<0.01%' :
    `${ percentage.toLocaleString(undefined, { maximumFractionDigits: 2 }) }%`;

export const formatTotalRefunded = (totalRefunded: string) =>
  formatBnValue({ value: BigNumber(totalRefunded).div(WEI), accuracy: 2, postfix: ` ${ currencyUnits.ether }` });
