import type { FormFields, FormSubmitResult } from './types';

import { PUBLIC_TAG_APPLICATION_ROW } from 'stubs/publicTagSubmissions';
import { describe, it, expect } from 'vitest';

import * as mocks from './mocks';
import {
  convertFormDataToRequestsBody,
  convertTagApiFieldsToFormFields,
  convertUpdateFormDataToRequestBody,
  getFormDefaultValues,
  getPublicTagFormKey,
  getRequestsProblem,
  getUpdateTarget,
  groupSubmitResult,
  mergeSubmitResult,
} from './utils';

describe('function convertFormDataToRequestsBody()', () => {
  it('should convert form data to requests body', () => {
    const formData = {
      ...mocks.baseFields,
      addresses: [ { hash: mocks.address1 }, { hash: mocks.address2 } ],
      tags: [ convertTagApiFieldsToFormFields(mocks.tag1), convertTagApiFieldsToFormFields(mocks.tag2) ],
    };
    const result = convertFormDataToRequestsBody(formData);
    expect(result).toMatchObject([
      { address: mocks.address1, name: mocks.tag1.name, tagType: mocks.tag1.tagType },
      { address: mocks.address1, name: mocks.tag2.name, tagType: mocks.tag2.tagType },
      { address: mocks.address2, name: mocks.tag1.name, tagType: mocks.tag1.tagType },
      { address: mocks.address2, name: mocks.tag2.name, tagType: mocks.tag2.tagType },
    ]);
  });
});

describe('function convertUpdateFormDataToRequestBody()', () => {
  it('locks identity and sends only nonblank visual changes', () => {
    const formData = {
      ...mocks.baseFields,
      addresses: [ { hash: '0xattacker' } ],
      tags: [ {
        name: 'Retargeted name',
        type: [ 'protocol' as const ],
        url: '   ',
        iconUrl: 'https://assets.example/new-icon.png',
        bgColor: undefined,
        textColor: '#123456',
        tooltipDescription: '',
      } ],
    };

    const result = convertUpdateFormDataToRequestBody(formData, {
      address: mocks.address1,
      label: 'canonical-tag-label',
      displayName: 'Canonical tag',
    });

    expect(result).toEqual({
      requesterName: mocks.baseFields.requesterName,
      requesterEmail: mocks.baseFields.requesterEmail,
      companyName: mocks.baseFields.companyName,
      companyWebsite: mocks.baseFields.companyWebsite,
      address: mocks.address1,
      name: 'canonical-tag-label',
      submissionType: 'update',
      meta: {
        tagIcon: 'https://assets.example/new-icon.png',
        textColor: '#123456',
      },
    });
    expect(result).not.toHaveProperty('tagType');
    expect(result).not.toHaveProperty('description');
  });
});

describe('function getUpdateTarget()', () => {
  it('preserves the exact tag label and address from the action link', () => {
    expect(getUpdateTarget({
      submissionType: 'update',
      address: mocks.address1,
      tagLabel: 'vir-official',
      tagName: 'Vinu Republic',
    })).toEqual({
      address: mocks.address1,
      label: 'vir-official',
      displayName: 'Vinu Republic',
    });
  });

  it('rejects incomplete update links', () => {
    expect(getUpdateTarget({ submissionType: 'update', address: mocks.address1 })).toBeUndefined();
  });
});

describe('retrying a new tag request', () => {
  const details = { ...mocks.baseFields, ownership: 'not_owner' as const, addressSource: 'Directory' };
  const [ firstA, firstB, secondA, secondB ] = convertFormDataToRequestsBody({
    ...details,
    addresses: [ { hash: mocks.address1 }, { hash: mocks.address2 } ],
    tags: [ convertTagApiFieldsToFormFields(mocks.tag2), convertTagApiFieldsToFormFields({ ...mocks.tag1, tagType: 'project' }) ],
  });

  const getRetry = (failed: Array<typeof firstA>) => getFormDefaultValues({}, undefined, failed) as FormFields;
  const getPairs = (data: FormFields) => convertFormDataToRequestsBody(data).map(({ address, name }) => [ address, name ]);
  const getProblem = (data: FormFields, otherResult?: FormSubmitResult) =>
    getRequestsProblem(data, convertFormDataToRequestsBody(data), otherResult);
  const newTag = { ...convertTagApiFieldsToFormFields(firstA), name: 'New' };

  it('restores every submitted value without retrying successful address and tag pairs', () => {
    const retry = getRetry([ firstB, secondA ]);
    expect(convertFormDataToRequestsBody(retry)).toEqual([ firstB, secondA ]);
    expect(getProblem(retry)).toBeUndefined();
  });

  it('keeps associations after a failed tag is renamed and another one removed', () => {
    const retry = getRetry([ firstA, firstB, secondB ]);
    retry.tags.splice(0, 1);
    retry.tags[0].name = 'Corrected';
    expect(convertFormDataToRequestsBody(retry)).toEqual([ { ...firstB, name: 'Corrected' }, { ...secondB, name: 'Corrected' } ]);
  });

  it('names the address or tag that has nothing left to send', () => {
    const retry = getRetry([ firstA, secondB ]);
    expect(getProblem({ ...retry, tags: retry.tags.slice(1) })).toContain(`failed for ${ firstA.address } were removed`);
    expect(getProblem({ ...retry, addresses: retry.addresses.slice(1) })).toContain(`failed for the tag "${ firstA.name }" were removed`);
  });

  it('applies a new tag to both addresses while keeping the original failed pairs', () => {
    const retry = getRetry([ firstA, secondB ]);
    expect(getPairs({ ...retry, tags: [ ...retry.tags, newTag ] })).toEqual([
      [ firstA.address, firstA.name ], [ firstA.address, 'New' ], [ secondB.address, secondB.name ], [ secondB.address, 'New' ],
    ]);
  });

  it('applies all tags to a new address, also when a tag is added at the same time', () => {
    const retry = getRetry([ firstA, secondB ]);
    const addresses = [ ...retry.addresses, { hash: mocks.address3 } ];
    const original = [ [ firstA.address, firstA.name ], [ secondB.address, secondB.name ] ];
    const added = [ [ mocks.address3, firstA.name ], [ mocks.address3, secondB.name ] ];
    expect(getPairs({ ...retry, addresses })).toEqual([ ...original, ...added ]);
    expect(getPairs({ ...retry, addresses, tags: [ ...retry.tags, newTag ] })).toEqual([
      original[0], [ firstA.address, 'New' ], original[1], [ secondB.address, 'New' ], ...added, [ mocks.address3, 'New' ],
    ]);
  });

  it('treats a changed address as new, but not one typed in a different case', () => {
    const retry = getRetry([ firstA, secondB ]);
    const changeFirst = (hash: string) => ({ ...retry, addresses: [ { ...retry.addresses[0], hash }, retry.addresses[1] ] });
    expect(getPairs(changeFirst(mocks.address3))).toEqual([
      [ mocks.address3, firstA.name ], [ mocks.address3, secondB.name ], [ secondB.address, secondB.name ],
    ]);
    expect(getPairs(changeFirst(firstA.address.toLowerCase()))).toHaveLength(2);
  });

  it.each([
    [ 'ok' as const, 'was already sent' ],
    [ 'unknown' as const, 'may already have been sent' ],
  ])('does not send a pair again if its status is %s', (status, message) => {
    const earlier = { payload: firstA, error: '', submission: PUBLIC_TAG_APPLICATION_ROW, status } as FormSubmitResult[number];
    const retry = getRetry([ firstB ]);
    const addAgain = { ...newTag, name: ` ${ firstA.name.toUpperCase() } ` };
    const addresses = [ { ...retry.addresses[0], hash: firstA.address.toLowerCase() } ];

    expect(getProblem({ ...retry, addresses, tags: [ ...retry.tags, addAgain ] }, [ earlier ])).toContain(message);
    expect(getProblem({ ...retry, tags: [ { ...retry.tags[0], name: firstA.name } ] }, [ earlier ])).toContain(message);
    expect(getProblem(retry, [ earlier ])).toBeUndefined();
  });

  it('allows a new attempt at a pair that was rejected', () => {
    expect(getProblem(getRetry([ firstA ]), [ { status: 'error', error: 'Rejected', payload: firstA } ])).toBeUndefined();
  });

  it('rejects the same address and tag listed twice', () => {
    const retry = getRetry([ firstA ]);
    expect(getProblem({ ...retry, tags: [ ...retry.tags, { ...newTag, name: firstA.name.toLowerCase() } ] })).toContain('more than once');
    expect(getProblem({ ...retry, addresses: [ ...retry.addresses, { hash: firstA.address.toLowerCase() } ] })).toContain('more than once');
  });

  it('asks for the moderator answers again if the failed requests gave different ones', () => {
    const retry = getRetry([ firstA, { ...secondB, requesterName: 'Latest', meta: { ...secondB.meta, ownerStatement: 'owner' } } ]);
    expect(retry).toMatchObject({ requesterName: 'Latest', ownership: undefined, addressSource: undefined, description: undefined });
  });
});

describe('function mergeSubmitResult()', () => {
  const [ ok, error, otherError ] = mocks.mixedResponses;

  it('keeps only the failures that were not part of the new round', () => {
    const retried = { ...ok, payload: error.payload } as FormSubmitResult[number];
    expect(mergeSubmitResult([ ok, error, otherError ], [ retried ])).toEqual([ otherError, retried ]);
  });
});

describe('function getFormDefaultValues()', () => {
  const updateQuery = {
    submissionType: 'update',
    address: mocks.address1,
    tagLabel: 'vir-official',
    tagName: 'Vinu Republic',
  };
  const retrySubmission = {
    requesterName: 'Retry Person',
    requesterEmail: 'retry@example.com',
    companyName: 'Retry Co',
    companyWebsite: 'https://retry.example',
    address: mocks.address1,
    name: 'vir-official',
    submissionType: 'update' as const,
    meta: {
      tagUrl: 'https://vir.example',
      tagIcon: 'https://vir.example/icon.png',
      bgColor: '#112233',
      textColor: '#fefefe',
      tooltipDescription: 'VIR retry',
    },
  };

  it('restores a failed update from memory without making the target editable', () => {
    expect(getFormDefaultValues(updateQuery, undefined, [ retrySubmission ])).toMatchObject({
      addresses: [ { hash: mocks.address1 } ],
      requesterName: 'Retry Person',
      requesterEmail: 'retry@example.com',
      companyName: 'Retry Co',
      companyWebsite: 'https://retry.example',
      tags: [ {
        name: 'vir-official',
        type: [ 'name' ],
        url: 'https://vir.example',
        iconUrl: 'https://vir.example/icon.png',
        bgColor: '#112233',
        textColor: '#fefefe',
        tooltipDescription: 'VIR retry',
      } ],
    });
  });

  it('does not carry a failed update into a different immutable target', () => {
    const defaults = getFormDefaultValues({
      ...updateQuery,
      address: mocks.address2,
      tagLabel: 'another-tag',
      tagName: 'Another tag',
    }, undefined, [ retrySubmission ]);

    expect(defaults.requesterName).toBeUndefined();
    expect(defaults.addresses).toEqual([ { hash: mocks.address2 } ]);
    expect(defaults.tags).toEqual([ {
      name: 'another-tag',
      type: [ 'name' ],
      url: undefined,
      iconUrl: undefined,
      bgColor: undefined,
      textColor: undefined,
      tooltipDescription: undefined,
    } ]);
  });
});

describe('function getPublicTagFormKey()', () => {
  it('remounts when mode or immutable update target changes', () => {
    const createKey = getPublicTagFormKey({});
    const firstUpdateKey = getPublicTagFormKey({
      submissionType: 'update',
      address: mocks.address1,
      tagLabel: 'vir-official',
      tagName: 'Vinu Republic',
    });
    const secondUpdateKey = getPublicTagFormKey({
      submissionType: 'update',
      address: mocks.address2,
      tagLabel: 'another-tag',
      tagName: 'Another tag',
    });

    expect(createKey).not.toBe(firstUpdateKey);
    expect(firstUpdateKey).not.toBe(secondUpdateKey);
  });

  it('does not remount when only the cosmetic display name changes', () => {
    const friendlyNameKey = getPublicTagFormKey({
      submissionType: 'update',
      address: mocks.address1,
      tagLabel: 'vir-official',
      tagName: 'Vinu Republic',
    });
    const labelFallbackKey = getPublicTagFormKey({
      submissionType: 'update',
      address: mocks.address1,
      tagLabel: 'vir-official',
      tagName: 'vir-official',
    });

    expect(friendlyNameKey).toBe(labelFallbackKey);
  });
});

describe('function groupSubmitResult()', () => {
  it('group success result', () => {
    const result = groupSubmitResult(mocks.allSuccessResponses);
    expect(result).toMatchObject({
      requesterName: mocks.baseFields.requesterName,
      requesterEmail: mocks.baseFields.requesterEmail,
      companyName: mocks.baseFields.companyName,
      companyWebsite: mocks.baseFields.companyWebsite,
      items: [
        {
          error: null,
          addresses: [ mocks.address1, mocks.address2, mocks.address3, mocks.address4, mocks.address5 ],
          tags: [ mocks.tag1, mocks.tag2, mocks.tag3 ],
        },
      ],
    });
  });

  it('group result with error', () => {
    const result = groupSubmitResult(mocks.mixedResponses);
    expect(result).toMatchObject({
      requesterName: mocks.baseFields.requesterName,
      requesterEmail: mocks.baseFields.requesterEmail,
      companyName: mocks.baseFields.companyName,
      companyWebsite: mocks.baseFields.companyWebsite,
      items: [
        {
          error: null,
          addresses: [ mocks.address1 ],
          tags: [ mocks.tag1 ],
        },
        {
          error: null,
          addresses: [ mocks.address3 ],
          tags: [ mocks.tag3 ],
        },
        {
          error: 'Some error',
          addresses: [ mocks.address1, mocks.address2 ],
          tags: [ mocks.tag2, mocks.tag3 ],
        },
        {
          error: 'Some error',
          addresses: [ mocks.address3 ],
          tags: [ mocks.tag1 ],
        },
        {
          error: 'Another nasty error',
          addresses: [ mocks.address3 ],
          tags: [ mocks.tag2 ],
        },
      ],
    });
  });

  it('keeps requests without a clear answer apart from rejected ones', () => {
    const error = mocks.mixedResponses[1];
    const unknown = { ...error, status: 'unknown' } as FormSubmitResult[number];
    expect(groupSubmitResult([ error, unknown ])?.items.map(({ status }) => status)).toEqual([ 'error', 'unknown' ]);
  });
});
