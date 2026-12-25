import { Box, Flex, Text } from '@chakra-ui/react';
import React, { useCallback } from 'react';

import { HOLDER_CHART_PERIODS, type HolderChartPeriod } from 'types/client/address';

import useApiQuery from 'lib/api/useApiQuery';
import getErrorObjStatusCode from 'lib/errors/getErrorObjStatusCode';
import { Button } from 'toolkit/chakra/button';
import { Skeleton } from 'toolkit/chakra/skeleton';
import DataFetchAlert from 'ui/shared/DataFetchAlert';

export const DEFAULT_CHART_PERIOD: HolderChartPeriod = '30d';

interface Props {
  hash: string;
  period: HolderChartPeriod;
  onChangePeriod: (period: HolderChartPeriod) => void;
}

interface PeriodButtonProps {
  period: HolderChartPeriod;
  isActive: boolean;
  onSelect: (period: HolderChartPeriod) => void;
}

const PeriodButton = ({ period, isActive, onSelect }: PeriodButtonProps) => {
  const handleClick = useCallback(() => onSelect(period), [ period, onSelect ]);
  return (
    <Button
      size="sm"
      variant={ isActive ? 'solid' : 'ghost' }
      onClick={ handleClick }
      aria-pressed={ isActive }
    >
      { period }
    </Button>
  );
};

const TokenHoldersChart = ({ hash, period, onChangePeriod }: Props) => {
  const query = useApiQuery('general:token_holders_chart', {
    pathParams: { hash },
    queryParams: { period },
    queryOptions: { refetchOnMount: false, throwOnError: false },
  });

  // 404 = the backend has not materialised this series yet; anything else is a real failure.
  const isNotComputed = query.isError && getErrorObjStatusCode(query.error) === 404;

  return (
    <Box>
      <Flex gap={ 2 } mb={ 3 }>
        { HOLDER_CHART_PERIODS.map((p) => (
          <PeriodButton key={ p } period={ p } isActive={ period === p } onSelect={ onChangePeriod }/>
        )) }
      </Flex>
      { isNotComputed && <Text color="text.secondary">Holder count history is being computed.</Text> }
      { query.isError && !isNotComputed && <DataFetchAlert/> }
      { query.isLoading && <Skeleton loading h="120px" w="100%"/> }
      { query.data && query.data.items.length === 0 && (
        <Text color="text.secondary">No holder count history yet for the selected period.</Text>
      ) }
      { query.data && query.data.items.length > 0 && (
        <Box maxH="320px" overflowY="auto">
          { query.data.items.map((point) => (
            <Flex
              key={ point.day }
              gap={ 4 }
              py={ 1 }
              borderBottomWidth="1px"
              borderColor="border.divider"
            >
              <Box w="120px" fontSize="sm" color="text.secondary">{ point.day }</Box>
              <Box fontWeight="600">{ point.holder_count.toLocaleString() } holders</Box>
            </Flex>
          )) }
        </Box>
      ) }
    </Box>
  );
};

export default TokenHoldersChart;
