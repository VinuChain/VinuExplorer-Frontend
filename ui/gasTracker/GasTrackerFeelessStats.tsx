import { Grid } from '@chakra-ui/react';
import React from 'react';

import { formatFeelessPercentage, formatTotalRefunded } from 'ui/shared/gas/feelessStats';
import StatsWidget from 'ui/shared/stats/StatsWidget';

type Props = {
  totalFeeRefunded?: string | null;
  feelessTxPercentage?: number | null;
  isLoading: boolean;
};

type StatItem = {
  id: string;
  label: string;
  value: string;
  hint: string;
};

const GasTrackerFeelessStats = ({ totalFeeRefunded, feelessTxPercentage, isLoading }: Props) => {
  // The placeholder data has both figures, so there is something to show while loading.
  if (feelessTxPercentage == null && totalFeeRefunded == null) {
    return null;
  }

  const items: Array<StatItem> = [];

  if (feelessTxPercentage != null) {
    items.push({
      id: 'feeless-transactions',
      label: 'Feeless transactions',
      value: formatFeelessPercentage(feelessTxPercentage, totalFeeRefunded),
      hint: 'All-time share of transactions that received a full or partial Payback refund.',
    });
  }

  if (totalFeeRefunded != null) {
    items.push({
      id: 'total-refunded',
      label: 'Total refunded',
      value: formatTotalRefunded(totalFeeRefunded),
      hint: 'Cumulative transaction fees returned through Payback quota.',
    });
  }

  items.push({
    id: 'net-fee-model',
    label: 'Net fee model',
    value: 'Payback quota',
    hint: 'Payback can refund all or part of the gross gas fee, so transactions can be Gas-Free or Quota-Subsidized.',
  });

  return (
    <Grid
      gridTemplateColumns={{ base: '1fr', lg: `repeat(${ items.length }, minmax(0, 1fr))` }}
      gap={{ base: 2, lg: 3 }}
      mb={ 6 }
    >
      { items.map((item) => (
        <StatsWidget
          key={ item.id }
          icon="gas"
          label={ item.label }
          value={ item.value }
          hint={ item.hint }
          isLoading={ isLoading }
        />
      )) }
    </Grid>
  );
};

export default GasTrackerFeelessStats;
