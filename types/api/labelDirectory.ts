import type { AddressMetadataTagType } from './addressMetadata';

export interface LabelDirectoryCategory {
  tag_type: AddressMetadataTagType;
  // Fallback label: the UI prefers getCategoryLabel(tag_type) when it returns one.
  display_name: string;
  count: number;
}

export interface LabelDirectoryResponse {
  categories: Array<LabelDirectoryCategory>;
}
