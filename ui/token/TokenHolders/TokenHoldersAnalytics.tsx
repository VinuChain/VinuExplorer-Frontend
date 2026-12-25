import { Box, Flex } from '@chakra-ui/react';
import React, { useCallback, useState } from 'react';

import type { HolderChartPeriod } from 'types/client/address';

import { Button } from 'toolkit/chakra/button';
import AddressCsvExportLink from 'ui/address/AddressCsvExportLink';

import TokenHoldersChart, { DEFAULT_CHART_PERIOD } from './TokenHoldersChart';
import TokenHoldersConcentration from './TokenHoldersConcentration';
import TokenHoldersDistribution from './TokenHoldersDistribution';

type AnalyticsTab = 'chart' | 'distribution';

interface Props {
  hash: string;
  isLoading: boolean;
}

const TokenHoldersAnalytics = ({ hash, isLoading }: Props) => {
  const [ activeChartTab, setActiveChartTab ] = useState<AnalyticsTab>('chart');
  // Shared with the CSV-export link so the download covers the period on screen.
  const [ chartPeriod, setChartPeriod ] = useState<HolderChartPeriod>(DEFAULT_CHART_PERIOD);

  const handleSelectChartTab = useCallback(() => setActiveChartTab('chart'), []);
  const handleSelectDistributionTab = useCallback(() => setActiveChartTab('distribution'), []);

  return (
    <>
      <Box mb={ 8 }>
        <Flex gap={ 2 } mb={ 3 } borderBottomWidth="1px" borderColor="border.divider" alignItems="center" flexWrap="wrap">
          <Button
            size="sm"
            variant={ activeChartTab === 'chart' ? 'solid' : 'ghost' }
            onClick={ handleSelectChartTab }
            aria-pressed={ activeChartTab === 'chart' }
          >
            Holder count over time
          </Button>
          <Button
            size="sm"
            variant={ activeChartTab === 'distribution' ? 'solid' : 'ghost' }
            onClick={ handleSelectDistributionTab }
            aria-pressed={ activeChartTab === 'distribution' }
          >
            Value distribution
          </Button>
          <AddressCsvExportLink
            address={ hash }
            params={ activeChartTab === 'chart' ? { type: 'holder-chart', period: chartPeriod } : { type: 'distribution' } }
            isLoading={ isLoading }
            ml="auto"
          />
        </Flex>
        { activeChartTab === 'chart' &&
          <TokenHoldersChart hash={ hash } period={ chartPeriod } onChangePeriod={ setChartPeriod }/> }
        { activeChartTab === 'distribution' && <TokenHoldersDistribution hash={ hash }/> }
      </Box>
      <TokenHoldersConcentration hash={ hash }/>
    </>
  );
};

export default TokenHoldersAnalytics;
