import type { EntityTag, EntityTagType, TagRenderMode } from './types';

import { route } from 'nextjs/routes';

import type { TMultichainContext } from 'lib/contexts/multichain';

// On /accounts/label/[slug] this slug means "every address with a tag of this type": the page leaves
// `slug` out of the API call. The underscore keeps it apart from slugs of submitted tags.
export const CATEGORY_BROWSE_SLUG = '_category';

// Tag types whose label shows the category instead of the tag's name, which AddressEntity already shows.
// Clicking the label lists every address of that type.
// The submit form offers these categories in this order.
export const CATEGORY_LABELS: Partial<Record<EntityTagType, string>> = {
  generic: 'General',
  meme: 'Meme',
  stablecoin: 'Stablecoin',
  layer_1: 'Layer 1',
  layer_2: 'Layer 2',
  exchange: 'Exchange',
  liquidity_pool: 'Liquidity Pool',
  defi: 'DeFi',
  protocol: 'Protocol',
  project: 'Project',
  smart_contract: 'Smart Contract',
  burn: 'Burn',
};

// The tag type can come straight from the URL, so only the map's own keys count.
export function isCategoryTagType(tagType: EntityTagType): boolean {
  return Object.hasOwn(CATEGORY_LABELS, tagType);
}

export function getCategoryLabel(tagType: EntityTagType): string | undefined {
  return isCategoryTagType(tagType) ? CATEGORY_LABELS[tagType] : undefined;
}

// True for a tag whose name only repeats its category, such as a project tag named "Project".
export function isNamedAsCategory(tag: Pick<EntityTag, 'name' | 'tagType'>) {
  return tag.name.trim().toLowerCase() === getCategoryLabel(tag.tagType)?.toLowerCase();
}

function getSubmittedTagIcon(tags: Array<EntityTag>): string | undefined {
  return tags.find((tag) => tag.tagType === 'name' && tag.meta?.tagIcon)?.meta?.tagIcon ??
    tags.find((tag) => tag.meta?.tagIcon)?.meta?.tagIcon;
}

export function withFallbackLabelIcons(tags: Array<EntityTag>): Array<EntityTag> {
  const submittedTagIcon = getSubmittedTagIcon(tags);
  if (!submittedTagIcon) {
    return tags;
  }

  return tags.map((tag) => {
    if (!isCategoryTagType(tag.tagType) || tag.meta?.tagIcon) {
      return tag;
    }

    return {
      ...tag,
      meta: {
        ...tag.meta,
        tagIcon: submittedTagIcon,
      },
    };
  });
}

// The tags to show as labels next to an address. AddressEntity already shows the name tag,
// and "General" says too little to be a label, unless the page asks for it.
export function getAddressLabelTags(tags: Array<EntityTag> | null | undefined, { withGeneric = false } = {}): Array<EntityTag> {
  return withFallbackLabelIcons(tags ?? []).filter((tag) => tag.tagType !== 'name' && (withGeneric || tag.tagType !== 'generic'));
}

export function getTagLinkParams(
  data: EntityTag,
  multichainContext?: TMultichainContext | null,
  renderMode: TagRenderMode = 'category',
): { type: 'external' | 'internal'; href: string } | undefined {
  if (data.meta?.warpcastHandle) {
    return {
      type: 'external',
      href: `https://warpcast.com/${ data.meta.warpcastHandle }`,
    };
  }

  if (renderMode === 'category' && isCategoryTagType(data.tagType)) {
    return {
      type: 'internal',
      href: route(
        {
          pathname: '/accounts/label/[slug]',
          query: { slug: CATEGORY_BROWSE_SLUG, tagType: data.tagType, tagName: getCategoryLabel(data.tagType) },
        },
        multichainContext,
      ),
    };
  }

  if (data.meta?.tagUrl) {
    return {
      type: 'external',
      href: data.meta.tagUrl,
    };
  }

  // The name chip of a category tag leads to the addresses with this tag, not to the whole category.
  if (isCategoryTagType(data.tagType)) {
    return {
      type: 'internal',
      href: route({ pathname: '/accounts/label/[slug]', query: { slug: data.slug, tagType: data.tagType, tagName: data.name } }, multichainContext),
    };
  }
}

export function getTagName(data: EntityTag, addressHash?: string) {
  if (data.tagType === 'name' && data.meta?.cexDeposit === 'true' && addressHash) {
    return `${ data.name } (${ addressHash.slice(0, 2 + 5) })`;
  }

  return data.name;
}

export function getTagText(data: EntityTag, renderMode: TagRenderMode, addressHash?: string) {
  if (data.meta?.warpcastHandle) {
    return `@${ data.meta.warpcastHandle }`;
  }

  const categoryLabel = renderMode === 'category' ? getCategoryLabel(data.tagType) : undefined;
  return categoryLabel || getTagName(data, addressHash);
}
