import type { EntityTagType } from 'ui/shared/EntityTags/types';

import { CATEGORY_BROWSE_SLUG, getCategoryLabel } from 'ui/shared/EntityTags/utils';

export interface LabelRouteState {
  slug: string;
  tagType: string;
  tagName: string;
  isCategoryBrowse: boolean;
}

// Pick a user-facing display string for the label-search header that
// never leaks the `_category` browse sentinel. Precedence:
//   1. explicit ?tagName=… query param (set by EntityTag links)
//   2. curated category label for the tag_type (so direct nav like
//      /accounts/label/_category?tagType=meme reads "Meme", not "_category")
//   3. raw slug, unless it's the sentinel, in which case fall back to
//      a titlecased tag_type or empty string
export function resolveDisplayName({ tagName, slug, tagType }: Pick<LabelRouteState, 'tagName' | 'slug' | 'tagType'>): string {
  if (tagName) {
    return tagName;
  }

  const category = tagType ? getCategoryLabel(tagType as EntityTagType) : undefined;
  if (category) {
    return category;
  }

  if (slug === CATEGORY_BROWSE_SLUG) {
    return tagType ? tagType.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';
  }

  return slug;
}
