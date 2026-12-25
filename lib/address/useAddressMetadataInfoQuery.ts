import type { AddressMetadataInfoFormatted, AddressMetadataTagFormatted } from 'types/client/addressMetadata';

import config from 'configs/app';
import type { Params } from 'lib/api/useApiQuery';
import useApiQuery from 'lib/api/useApiQuery';
import { useMultichainContext } from 'lib/contexts/multichain';

import parseMetaPayload from './parseMetaPayload';

type QueryOptions = Params<'metadata:info', unknown, AddressMetadataInfoFormatted>['queryOptions'];

export default function useAddressMetadataInfoQuery(addresses: Array<string>, isEnabled = true, queryOptions?: QueryOptions) {

  const resource = 'metadata:info';

  const multichainContext = useMultichainContext();
  const feature = multichainContext?.chain?.app_config.features.addressMetadata || config.features.addressMetadata;
  const chainId = multichainContext?.chain?.app_config.chain.id || config.chain.id;

  return useApiQuery<typeof resource, unknown, AddressMetadataInfoFormatted>(resource, {
    queryParams: {
      addresses,
      chainId,
      tagsLimit: '20',
    },
    queryOptions: {
      // Labels are optional, so a rate-limited request must not replace the page with an error.
      throwOnError: false,
      ...queryOptions,
      enabled: isEnabled && addresses.length > 0 && feature.isEnabled && Boolean(chainId),
      select: (data) => {
        const addresses = Object.entries(data.addresses)
          .map(([ address, { tags, reputation } ]) => {
            const formattedTags: Array<AddressMetadataTagFormatted> = tags.map((tag) => ({ ...tag, meta: parseMetaPayload(tag.meta) }));
            return [ address.toLowerCase(), { tags: formattedTags, reputation } ] as const;
          })
          .reduce((result, item) => {
            result[item[0]] = item[1];
            return result;
          }, {} as AddressMetadataInfoFormatted['addresses']);

        return { addresses };
      },
    },
  });
}
