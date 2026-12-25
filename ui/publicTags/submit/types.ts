import type { AddressMetadataTagType } from 'types/api/addressMetadata';
import type { PublicTagApplicationMeta } from 'types/api/publicTagSubmissions';

export type OwnershipStatement = NonNullable<PublicTagApplicationMeta['ownerStatement']>;

export interface FormFields {
  requesterName: string;
  requesterEmail: string;
  companyName: string | undefined;
  companyWebsite: string | undefined;
  // Tells moderators whether the submitter has authority over the address.
  ownership: OwnershipStatement;
  // How the submitter found the address (free text or URL), for moderators.
  addressSource: string | undefined;
  addresses: Array<{ hash: string }>;
  tags: Array<FormFieldTag>;
  description: string | undefined;
}

export interface FormFieldTag {
  name: string;
  type: Array<AddressMetadataTagType>;
  url: string | undefined;
  iconUrl: string | undefined;
  bgColor: string | undefined;
  textColor: string | undefined;
  tooltipDescription: string | undefined;
}

export interface SubmitRequestBody {
  requesterName: string;
  requesterEmail: string;
  companyName?: string;
  companyWebsite?: string;
  address: string;
  name: string;
  tagType?: AddressMetadataTagType;
  submissionType?: 'update';
  description?: string;
  meta: PublicTagApplicationMeta;
}

export type FormSubmitResultItem =
  { status: 'ok'; payload: SubmitRequestBody } |
  { status: 'error'; payload: SubmitRequestBody; error: string };

export type FormSubmitResult = Array<FormSubmitResultItem>;

export type FormPrefillQuery = Record<string, string | Array<string> | undefined>;

export interface FormSubmitResultGrouped {
  requesterName: string;
  requesterEmail: string;
  companyName?: string;
  companyWebsite?: string;
  submissionType?: 'update';
  items: Array<FormSubmitResultItemGrouped>;
}

export interface FormSubmitResultItemGrouped {
  error: string | null;
  addresses: Array<string>;
  tags: Array<Pick<SubmitRequestBody, 'name' | 'tagType' | 'meta'>>;
}

export interface PublicTagUpdateTarget {
  address: string;
  label: string;
  displayName: string;
}
