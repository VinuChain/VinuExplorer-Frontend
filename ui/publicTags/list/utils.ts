import type { PublicTagApplicationRow } from 'types/api/publicTagSubmissions';

import { getCategoryLabel } from 'ui/shared/EntityTags/utils';

export function isPublicTagApplicationEditable(item: PublicTagApplicationRow): boolean {
  return item.status === 'pending' && item.submission_type === 'create';
}

export function getPublicTagApplicationTypeLabel(item: PublicTagApplicationRow): string {
  if (item.submission_type === 'update') {
    return 'Name tag update';
  }

  if (!item.tag_type) {
    return 'Unknown';
  }

  return getCategoryLabel(item.tag_type) ?? item.tag_type;
}
