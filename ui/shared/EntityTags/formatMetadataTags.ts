import type { EntityTag } from './types';
import type { AddressMetadataTagFormatted } from 'types/client/addressMetadata';

// Name tags identify the address, so they come before its category labels.
const NAME_TAG_PRIORITY = 1_200;
const PUBLIC_TAG_PRIORITY = 1_100;

export default function formatMetadataTags(tags: Array<AddressMetadataTagFormatted> | undefined): Array<EntityTag> {
  return (tags || [])
    .filter((tag) => tag.tagType !== 'note')
    .map((tag) => ({
      ...tag,
      ordinal: (tag.tagType === 'name' ? NAME_TAG_PRIORITY : PUBLIC_TAG_PRIORITY) + Math.max(tag.ordinal ?? 0, 0),
    }));
}
