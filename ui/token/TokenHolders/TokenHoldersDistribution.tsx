import { Box, Flex, Text } from '@chakra-ui/react';
import React from 'react';

import useApiQuery from 'lib/api/useApiQuery';
import { Skeleton } from 'toolkit/chakra/skeleton';
import DataFetchAlert from 'ui/shared/DataFetchAlert';

interface Props {
  hash: string;
}

const TokenHoldersDistribution = ({ hash }: Props) => {
  // TokenHoldersConcentration on the same page has already loaded this.
  const query = useApiQuery('general:token_holders_distribution', {
    pathParams: { hash },
    // By default, a "too many requests" answer replaces the whole page with an error.
    queryOptions: { refetchOnMount: false, throwOnError: false },
  });

  if (query.isError) return <DataFetchAlert/>;
  if (query.isLoading) return <Skeleton loading h="120px" w="100%"/>;
  const buckets = query.data?.value_buckets ?? [];

  if (buckets.length === 0) {
    return <Text color="text.secondary">Value distribution unavailable for this token (no USD price feed).</Text>;
  }

  const maxCount = Math.max(...buckets.map((b) => b.holder_count), 1);

  return (
    <Box>
      { buckets.map((bucket) => {
        const widthPct = (bucket.holder_count / maxCount) * 100;
        return (
          <Flex key={ bucket.label } gap={ 3 } py={ 2 } alignItems="center">
            <Box w="100px" fontSize="sm" color="text.secondary">{ bucket.label }</Box>
            <Box flex={ 1 } position="relative" h="20px" bg="border.divider" borderRadius="sm">
              <Box
                position="absolute"
                left={ 0 }
                top={ 0 }
                h="100%"
                w={ `${ widthPct }%` }
                bg="green.400"
                borderRadius="sm"
              />
            </Box>
            <Box w="80px" textAlign="right" fontWeight="600" fontSize="sm">
              { bucket.holder_count.toLocaleString() }
            </Box>
          </Flex>
        );
      }) }
    </Box>
  );
};

export default TokenHoldersDistribution;
