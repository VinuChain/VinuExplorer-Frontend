import { keepPreviousData } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';

import useAddressMetadataInfoQuery from './useAddressMetadataInfoQuery';

export default function useAddressesMetadata(addresses: Array<string>, isEnabled = true) {
  // Sorted so that reordering a list keeps the same query key.
  const sortedAddresses = useMemo(
    () => Array.from(new Set(addresses.map((a) => a.toLowerCase()))).sort(),
    [ addresses ],
  );

  // Labels are optional, so a rate-limited request must not replace the page with an error.
  const query = useAddressMetadataInfoQuery(sortedAddresses, isEnabled, { placeholderData: keepPreviousData, throwOnError: false });

  const getMetadata = useCallback(
    (hash: string) => query.data?.addresses[hash.toLowerCase()],
    [ query.data ],
  );

  return {
    getMetadata,
    isLoading: query.isLoading,
    isError: query.isError,
  };
}
