// @vitest-environment jsdom

import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from 'vitest/lib';

import PublicTagsSubmitFieldTag from './fields/PublicTagsSubmitFieldTag';
import { address1, address2, baseFields } from './mocks';
import PublicTagsSubmitResultSuccess from './result/PublicTagsSubmitResultSuccess';
import PublicTagsSubmitResultWithErrors from './result/PublicTagsSubmitResultWithErrors';

const Block = vi.hoisted(() => ({ children }: { children?: React.ReactNode }) => children);

vi.mock('@chakra-ui/react', () => ({
  [String('Box')]: Block, [String('Flex')]: Block, [String('Grid')]: Block, [String('GridItem')]: Block, chakra: { span: Block },
}));
vi.mock('lib/contexts/multichain', () => ({ useMultichainContext: () => null }));
vi.mock('lib/hooks/useIsMobile', () => ({ 'default': () => false }));
vi.mock('lib/mixpanel/index', () => ({}));
vi.mock('toolkit/chakra/button', () => ({ [String('Button')]: () => null }));
vi.mock('toolkit/chakra/link', () => ({ [String('Link')]: Block, [String('LinkExternalIcon')]: () => null }));
vi.mock('toolkit/chakra/skeleton', () => ({ [String('Skeleton')]: Block }));
vi.mock('toolkit/chakra/tag', () => ({ [String('Tag')]: Block }));
vi.mock('toolkit/chakra/tooltip', () => ({ [String('Tooltip')]: Block }));
vi.mock('toolkit/components/buttons/AddButton', () => ({ 'default': () => null }));
vi.mock('toolkit/components/buttons/RemoveButton', () => ({ 'default': () => null }));
vi.mock('toolkit/components/forms/fields/FormFieldColor', () => ({ [String('FormFieldColor')]: () => null }));
vi.mock('toolkit/components/forms/fields/FormFieldText', () => ({ [String('FormFieldText')]: () => null }));
vi.mock('toolkit/components/forms/fields/FormFieldUrl', () => ({ [String('FormFieldUrl')]: () => null }));
vi.mock('ui/publicTags/list/PublicTagApplicationPreview', () => ({ 'default': () => null }));
vi.mock('ui/shared/entities/address/AddressEntity', () => ({ 'default': ({ address }: { address: { hash: string } }) => <i>{ address.hash }</i> }));
vi.mock('ui/shared/EntityTags/EntityTagIcon', () => ({ 'default': () => null }));
vi.mock('ui/shared/EntityTags/EntityTagTooltip', () => ({ 'default': Block }));
vi.mock('ui/shared/EntityTags/FittedTagName', () => ({ 'default': ({ text }: { text: string }) => <b>{ text }</b> }));
vi.mock('ui/shared/IconSvg', () => ({ 'default': () => null }));
vi.mock('./fields/PublicTagsSubmitFieldTagIcon', () => ({ 'default': () => null }));
vi.mock('./fields/PublicTagsSubmitFieldTagType', () => ({ 'default': () => null }));

// this type has a category label, "Exchange", which lists show instead of the name
const TAG = { name: 'My exchange', tagType: 'exchange' as const, meta: {} };
const RESULT = { ...baseFields, items: [ { status: 'ok' as const, addresses: [ address1 ], tags: [ TAG ], error: null } ] };

describe('the preview of a submitted tag shows its name, not its category', () => {
  afterEach(cleanup);

  it('in the form', () => {
    const field = {
      name: TAG.name, type: [ TAG.tagType ], url: undefined, iconUrl: undefined, bgColor: undefined, textColor: undefined, tooltipDescription: undefined,
    };
    render(<PublicTagsSubmitFieldTag index={ 0 } field={ field } tagTypes={ undefined } errors={ undefined } isDisabled={ false }/>);
    expect(screen.queryByText('My exchange')).not.toBeNull();
  });

  it('when everything was sent', () => {
    render(<PublicTagsSubmitResultSuccess data={ RESULT }/>);
    expect(screen.queryByText('My exchange')).not.toBeNull();
  });

  it('next to the addresses it was sent for', () => {
    const items = [
      RESULT.items[0],
      { ...RESULT.items[0], addresses: [ address2 ], tags: [ { ...TAG, name: 'Other' }, { ...TAG, name: 'Other', tagType: 'project' as const } ] },
    ];
    const { container } = render(<PublicTagsSubmitResultSuccess data={{ ...RESULT, items }}/>);
    expect(Array.from(container.querySelectorAll('i, b'), (node) => node.textContent)).toEqual([ address1, 'My exchange', address2, 'Other', 'Other' ]);
  });

  it('when something was not sent', () => {
    render(<PublicTagsSubmitResultWithErrors data={{ ...RESULT, items: [ { ...RESULT.items[0], status: 'error', error: 'Some error' } ] }}/>);
    expect(screen.queryByText('My exchange')).not.toBeNull();
  });
});
