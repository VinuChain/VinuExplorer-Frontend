import { pickBy, isEqual } from 'es-toolkit';

import type {
  FormFieldTag,
  FormFields,
  FormSubmitResult,
  FormSubmitResultGrouped,
  FormSubmitResultItemGrouped,
  PublicTagUpdateTarget,
  SubmitRequestBody,
} from './types';
import type { UserInfo } from 'types/api/account';

import type { Route } from 'nextjs-routes';

import getQueryParamString from 'lib/router/getQueryParamString';

type TagPair = Pick<SubmitRequestBody, 'address' | 'name'>;

function isSamePair(a: TagPair, b: TagPair): boolean {
  return a.address.toLowerCase() === b.address.toLowerCase() &&
    a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
}

// In a retry, an original tag is only sent to the addresses it failed for.
function isPairRequested(address: FormFields['addresses'][number], tag: FormFieldTag): boolean {
  const isOriginalAddress = address.retry?.hash.toLowerCase() === address.hash.toLowerCase();
  return !isOriginalAddress || tag.retryId === undefined || Boolean(address.retry?.tagIds.includes(tag.retryId));
}

export function convertFormDataToRequestsBody(data: FormFields): Array<SubmitRequestBody> {
  const result: Array<SubmitRequestBody> = [];

  for (const address of data.addresses) {
    for (const tag of data.tags) {
      if (!isPairRequested(address, tag)) {
        continue;
      }
      result.push({
        requesterName: data.requesterName,
        requesterEmail: data.requesterEmail,
        companyName: data.companyName,
        companyWebsite: data.companyWebsite,
        address: address.hash,
        name: tag.name,
        tagType: tag.type[0],
        description: data.description,
        meta: pickBy({
          bgColor: tag.bgColor,
          textColor: tag.textColor,
          tagUrl: tag.url,
          tagIcon: tag.iconUrl,
          tooltipDescription: tag.tooltipDescription,
          ownerStatement: data.ownership,
          addressSource: data.addressSource,
        }, Boolean),
      });
    }
  }

  return result;
}

// Explains why a batch must not be sent. `otherResult` holds the requests from earlier rounds that are not in the form.
export function getRequestsProblem(
  { addresses, tags }: Pick<FormFields, 'addresses' | 'tags'>,
  requests: Array<SubmitRequestBody>,
  otherResult: FormSubmitResult = [],
): string | undefined {
  const unmatchedAddress = addresses.find((address) => !tags.some((tag) => isPairRequested(address, tag)));
  if (unmatchedAddress) {
    return `The tags that failed for ${ unmatchedAddress.hash } were removed. Remove this address too, or add a new tag.`;
  }

  const unmatchedTag = tags.find((tag) => !addresses.some((address) => isPairRequested(address, tag)));
  if (unmatchedTag) {
    return `The addresses that failed for the tag "${ unmatchedTag.name }" were removed. Remove this tag too, or add a new address.`;
  }

  for (const [ index, request ] of requests.entries()) {
    const { address, name } = request;
    if (requests.slice(0, index).some((item) => isSamePair(item, request))) {
      return `The tag "${ name }" is listed more than once for ${ address }. Remove the duplicate.`;
    }

    const earlier = otherResult.find(({ status, payload }) => status !== 'error' && isSamePair(payload, request));
    if (earlier) {
      return `The tag "${ name }" ${ earlier.status === 'ok' ? 'was already sent' : 'may already have been sent' } for ${ address }. ` +
        'Rename or remove the tag, or remove the address.';
    }
  }
}

// Failures that the user left out of this round stay in the result until they are retried.
export function mergeSubmitResult(otherResult: FormSubmitResult, result: FormSubmitResult): FormSubmitResult {
  const unresolved = otherResult.filter(({ status, payload }) =>
    status !== 'ok' && !result.some((item) => isSamePair(item.payload, payload)),
  );
  return [ ...unresolved, ...result ];
}

export function convertUpdateFormDataToRequestBody(data: FormFields, target: PublicTagUpdateTarget): SubmitRequestBody {
  const tag = data.tags[0];
  const visualMeta = {
    bgColor: tag?.bgColor,
    textColor: tag?.textColor,
    tagUrl: tag?.url,
    tagIcon: tag?.iconUrl,
    tooltipDescription: tag?.tooltipDescription,
  };

  return {
    requesterName: data.requesterName,
    requesterEmail: data.requesterEmail,
    companyName: data.companyName,
    companyWebsite: data.companyWebsite,
    address: target.address,
    name: target.label,
    submissionType: 'update',
    meta: pickBy(visualMeta, (value) => typeof value === 'string' && value.trim().length > 0),
  };
}

export function convertTagApiFieldsToFormFields(tag: Pick<SubmitRequestBody, 'name' | 'tagType' | 'meta'>): FormFieldTag {
  return {
    name: tag.name,
    type: [ tag.tagType ?? 'name' ],
    url: tag.meta.tagUrl,
    iconUrl: tag.meta.tagIcon,
    bgColor: tag.meta.bgColor,
    textColor: tag.meta.textColor,
    tooltipDescription: tag.meta.tooltipDescription,
  };
}

export function groupSubmitResult(data: FormSubmitResult | undefined): FormSubmitResultGrouped | undefined {
  if (!data) {
    return;
  }

  const _items: Array<FormSubmitResultItemGrouped> = [];

  // group by status, error and address
  for (const item of data) {
    const itemError = item.status === 'ok' ? null : item.error;
    const existingItem = _items.find(({ status, error, addresses }) =>
      status === item.status && error === itemError && addresses[0] === item.payload.address,
    );
    if (existingItem) {
      existingItem.tags.push({ name: item.payload.name, tagType: item.payload.tagType, meta: item.payload.meta });
      continue;
    }

    _items.push({
      status: item.status,
      error: itemError,
      addresses: [ item.payload.address ],
      tags: [ { name: item.payload.name, tagType: item.payload.tagType, meta: item.payload.meta } ],
    });
  }

  const items: Array<FormSubmitResultItemGrouped> = [];

  // merge items with the same status, error and tags
  for (const item of _items) {
    const existingItem = items.find(({ status, error, tags }) =>
      status === item.status && error === item.error && isEqual(tags, item.tags),
    );
    if (existingItem) {
      existingItem.addresses.push(...item.addresses);
      continue;
    }

    items.push(item);
  }

  // Requests left over from an earlier round come first, so the last one has the details the user entered most recently.
  const { payload } = data[data.length - 1];

  return {
    requesterName: payload.requesterName,
    requesterEmail: payload.requesterEmail,
    companyName: payload.companyName,
    companyWebsite: payload.companyWebsite,
    submissionType: payload.submissionType,
    items: items.sort((a, b) => {
      if (a.error && !b.error) {
        return 1;
      }
      if (!a.error && b.error) {
        return -1;
      }
      return 0;
    }),
  };
}

// A retry is not always a full address × tag batch. Keep the failed pairs attached to the editable rows.
function getCreateRetryValues(failed: Array<SubmitRequestBody>) {
  const latest = failed[failed.length - 1];
  // Moderators rely on these answers, so ask again if the failed requests gave different ones.
  const isSameStatement = failed.every(({ description, meta }) =>
    description === latest.description &&
    meta.ownerStatement === latest.meta.ownerStatement &&
    meta.addressSource === latest.meta.addressSource,
  );
  const tags: Array<FormFieldTag> = [];
  const addresses = new Map<string, Array<number>>();
  for (const payload of failed) {
    const tag = convertTagApiFieldsToFormFields(payload);
    let id = tags.findIndex((item) => isEqual(item, tag));
    if (id === -1) {
      id = tags.push(tag) - 1;
    }
    const ids = addresses.get(payload.address) ?? [];
    ids.push(id);
    addresses.set(payload.address, ids);
  }

  return {
    requesterName: latest.requesterName,
    requesterEmail: latest.requesterEmail,
    companyName: latest.companyName,
    companyWebsite: latest.companyWebsite,
    description: isSameStatement ? latest.description : undefined,
    ownership: isSameStatement ? latest.meta.ownerStatement : undefined,
    addressSource: isSameStatement ? latest.meta.addressSource : undefined,
    addresses: Array.from(addresses, ([ hash, tagIds ]) => ({ hash, retry: { hash, tagIds } })),
    tags: tags.map((tag, retryId) => ({ ...tag, retryId })),
  };
}

export function getFormDefaultValues(
  query: Route['query'],
  userInfo: UserInfo | undefined,
  retrySubmissions?: Array<SubmitRequestBody>,
) {
  const updateTarget = getUpdateTarget(query);
  const retrySubmission = retrySubmissions?.[0];
  if (!isUpdateMode(query) && retrySubmissions?.length && retrySubmission?.submissionType !== 'update') {
    return getCreateRetryValues(retrySubmissions);
  }

  const matchingRetry = updateTarget &&
    retrySubmission?.submissionType === 'update' &&
    retrySubmission.address.toLowerCase() === updateTarget.address.toLowerCase() &&
    retrySubmission.name === updateTarget.label ?
    retrySubmission :
    undefined;

  return {
    addresses: updateTarget ? [ { hash: updateTarget.address } ] : getAddressesFromQuery(query),
    requesterName: matchingRetry?.requesterName || getQueryParamString(query?.requesterName) || userInfo?.nickname || userInfo?.name || undefined,
    requesterEmail: matchingRetry?.requesterEmail || getQueryParamString(query?.requesterEmail) || userInfo?.email || undefined,
    companyName: matchingRetry?.companyName ?? getQueryParamString(query?.companyName),
    companyWebsite: matchingRetry?.companyWebsite ?? getQueryParamString(query?.companyWebsite),
    // 'generic' is the first item in the curated Category Label
    // dropdown (PublicTagsSubmitFieldTagType.ALLOWED_CATEGORY_TYPES) —
    // any name-tag default would be rejected at validation since
    // 'name' is no longer offered to submitters.
    tags: [ {
      name: updateTarget?.label ?? '',
      type: [ updateTarget ? 'name' as const : 'generic' as const ],
      url: matchingRetry?.meta.tagUrl,
      iconUrl: matchingRetry?.meta.tagIcon,
      bgColor: matchingRetry?.meta.bgColor,
      textColor: matchingRetry?.meta.textColor,
      tooltipDescription: matchingRetry?.meta.tooltipDescription,
    } ],
  };
}

export function getPublicTagFormKey(query: Route['query']): string {
  const updateTarget = getUpdateTarget(query);

  if (!updateTarget) {
    return isUpdateMode(query) ? 'invalid-update' : 'create';
  }

  return JSON.stringify([
    'update',
    updateTarget.address.toLowerCase(),
    updateTarget.label,
  ]);
}

export function isUpdateMode(query: Route['query']): boolean {
  return getQueryParamString(query?.submissionType) === 'update';
}

export function getUpdateTarget(query: Route['query']): PublicTagUpdateTarget | undefined {
  if (!isUpdateMode(query)) {
    return;
  }

  const address = getQueryParamString(query?.address);
  const label = getQueryParamString(query?.tagLabel);

  if (!address || !label) {
    return;
  }

  return {
    address,
    label,
    displayName: getQueryParamString(query?.tagName) || label,
  };
}

function getAddressesFromQuery(query: Route['query']) {
  if (!query?.addresses) {
    return [ { hash: '' } ];
  }

  if (Array.isArray(query.addresses)) {
    return query.addresses.map((hash) => ({ hash }));
  }

  return [ { hash: query.addresses } ];
}
