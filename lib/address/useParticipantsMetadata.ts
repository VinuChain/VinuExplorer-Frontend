import { useMemo } from 'react';

import type { AddressParam } from 'types/api/addressParams';

import useAddressesMetadata from './useAddressesMetadata';

interface WithParticipants {
  from?: AddressParam | null;
  to?: AddressParam | null;
  created_contract?: AddressParam | null;
}

// Adds public labels to the sender, recipient and created contract of each list item.
export default function useParticipantsMetadata<T extends WithParticipants>(items: Array<T> | undefined, isPlaceholderData: boolean) {
  const hashes = useMemo(
    () => (items ?? [])
      .flatMap((item) => [ item.from?.hash, item.to?.hash, item.created_contract?.hash ])
      .filter((hash): hash is string => Boolean(hash)),
    [ items ],
  );
  const { getMetadata } = useAddressesMetadata(hashes, !isPlaceholderData);

  return useMemo(() => {
    const withMetadata = (address: AddressParam | null | undefined) =>
      address && { ...address, metadata: getMetadata(address.hash) ?? address.metadata };

    return items?.map((item): T => ({
      ...item,
      from: withMetadata(item.from),
      to: withMetadata(item.to),
      created_contract: withMetadata(item.created_contract),
    }));
  }, [ items, getMetadata ]);
}
