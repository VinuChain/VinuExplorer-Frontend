import { useMemo } from 'react';

import type { AddressesItem } from 'types/api/addresses';
import type { AddressMetadataTagApi } from 'types/api/addressMetadata';

import useAddressesMetadata from './useAddressesMetadata';

export function mergeTags(existing: Array<AddressMetadataTagApi>, fetched: Array<AddressMetadataTagApi>) {
  const existingSlugs = new Set(existing.map((tag) => tag.slug));
  return [ ...existing, ...fetched.filter((tag) => !existingSlugs.has(tag.slug)) ];
}

// The address list responses can come without tags, so they are requested separately and merged in.
export default function useAddressListMetadata(items: Array<AddressesItem> | undefined, isPlaceholderData: boolean) {
  const hashes = useMemo(() => (items ?? []).map((item) => item.hash), [ items ]);
  const { getMetadata } = useAddressesMetadata(hashes, !isPlaceholderData);

  return useMemo(() => items?.map((item): AddressesItem => {
    const metadata = getMetadata(item.hash);
    if (!metadata?.tags.length) {
      return item;
    }

    return {
      ...item,
      metadata: {
        ...metadata,
        tags: mergeTags(item.metadata?.tags ?? [], metadata.tags),
      },
    };
  }), [ items, getMetadata ]);
}
