import { Grid } from '@chakra-ui/react';
import React from 'react';

import useApiQuery from 'lib/api/useApiQuery';
import StatsWidget from 'ui/shared/stats/StatsWidget';

interface Props {
  hash: string;
}

const formatPct = (v: number | null | undefined): string => v == null ? '-' : v.toFixed(2) + '%';
const formatGini = (v: number | null | undefined): string => v == null ? '-' : v.toFixed(4);

const TokenHoldersConcentration = ({ hash }: Props) => {
  const query = useApiQuery('general:token_holders_distribution', { pathParams: { hash }, queryOptions: { throwOnError: false } });

  if (query.isError) return null;
  const data = query.data;

  return (
    <Grid gridTemplateColumns={{ base: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' }} gap={{ base: 2, lg: 3 }} mb={ 4 }>
      <StatsWidget label="Top 100" value={ formatPct(data?.top100_percentage) } isLoading={ query.isLoading }/>
      <StatsWidget label="Top 10" value={ formatPct(data?.top10_percentage) } isLoading={ query.isLoading }/>
      <StatsWidget label="Whale (≥1%)" value={ data == null ? '-' : data.whale_holders_count.toLocaleString() } isLoading={ query.isLoading }/>
      <StatsWidget label="Gini" value={ formatGini(data?.gini_coefficient) } hint="0 = perfect equality, 1 = total inequality" isLoading={ query.isLoading }/>
    </Grid>
  );
};

export default TokenHoldersConcentration;
