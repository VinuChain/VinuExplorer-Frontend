import type { TokenInfo } from 'types/api/token';

import { currencyUnits } from 'lib/units';

// A token without a symbol gets no unit, because the coin's ticker would be wrong. The asset is named next to the amount.
export const getAssetUnit = (token: Pick<TokenInfo, 'symbol'> | null | undefined) => token ? token.symbol ?? '' : currencyUnits.ether;
