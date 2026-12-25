import type { AddressParam } from 'types/api/addressParams';

import { getCategoryLabel, getTagName } from 'ui/shared/EntityTags/utils';

type AddressLike = Pick<AddressParam, 'hash'> & Partial<AddressParam>;
type AddressTag = NonNullable<AddressParam['metadata']>['tags'][number];

// A category tag whose name only repeats the category label (e.g. a project tag named
// "Project") does not identify the address, so it must not become its title.
const isIdentityTag = (tag: AddressTag) => Boolean(tag.name) &&
  tag.name.trim().toLowerCase() !== getCategoryLabel(tag.tagType)?.toLowerCase();

export const findNameTag = (tags: Array<AddressTag> | undefined) => tags?.find((tag) => tag.tagType === 'name' && tag.name);

export const getAddressNameTag = ({ metadata }: AddressLike) => findNameTag(metadata?.tags) ?? metadata?.tags?.find(isIdentityTag);

export const isProxyAddress = ({ implementations, proxy_type: proxyType }: AddressLike) =>
  Boolean(implementations?.length) && proxyType !== 'eip7702';

// The name AddressEntity shows in place of the hash, if there is one.
export function getAddressDisplayName(address: AddressLike) {
  if (isProxyAddress(address)) {
    const implementationName = address.implementations?.length === 1 ? address.implementations[0].name : undefined;
    return findNameTag(address.metadata?.tags)?.name || implementationName || address.name;
  }

  const nameTag = getAddressNameTag(address);
  return (nameTag && getTagName(nameTag, address.hash)) || address.ens_domain_name || address.name;
}
