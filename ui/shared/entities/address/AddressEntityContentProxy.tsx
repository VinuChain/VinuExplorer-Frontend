import { Box, Flex } from '@chakra-ui/react';
import React from 'react';

import { toBech32Address } from 'lib/address/bech32';
import * as EntityBase from 'ui/shared/entities/base/components';
import LinkTextTooltip from 'ui/shared/LinkTextTooltip';

import type { ContentProps } from './AddressEntity';
import AddressEntity, { getDisplayedAddress } from './AddressEntity';
import { findNameTag, getAddressDisplayName } from './utils';

interface CutNameTagProps {
  textRef: React.RefObject<HTMLElement | null>;
  nameTag: string;
}

// Nothing else in the tooltip shows the name tag, so it is there if the page shows only a part of it.
// It is rendered only when the tooltip opens, so nothing is measured before.
const CutNameTag = ({ textRef, nameTag }: CutNameTagProps) => {
  const [ isCut, setIsCut ] = React.useState(false);

  React.useLayoutEffect(() => {
    const text = textRef.current?.firstElementChild;
    setIsCut(Boolean(text && text.scrollWidth > text.clientWidth));
  }, [ textRef ]);

  return isCut ? <Box fontWeight={ 600 } mb={ 2 } wordBreak="break-word">{ nameTag }</Box> : null;
};

const AddressEntityContentProxy = (props: ContentProps) => {
  const textRef = React.useRef<HTMLElement>(null);
  const implementations = props.address.implementations;

  if (!implementations || implementations.length === 0) {
    return null;
  }

  const colNum = Math.min(implementations.length, 3);
  const nameTag = findNameTag(props.address.metadata?.tags)?.name;
  const displayName = getAddressDisplayName(props.address);

  const implementationName = implementations.length === 1 && implementations[0].name ? implementations[0].name : undefined;
  const text = displayName || props.altHash || props.address.hash;

  // The tooltip itself would be a bad description of the link: it has copy buttons, and its addresses can be shortened.
  const implementationTexts = implementations.map(({ name, address_hash: hash, filecoin_robust_address: robust }) => (
    [ name, getDisplayedAddress({ hash, filecoin: { robust } }, props.altHash && toBech32Address(hash)) ].filter(Boolean).join(' ')
  ));
  const description = [
    'Proxy contract',
    props.address.name !== text && props.address.name,
    `${ getDisplayedAddress(props.address, props.altHash) },`,
    `implementation${ implementations.length > 1 ? 's' : '' }:`,
    implementationTexts.join(', '),
  ].filter(Boolean).join(' ');

  const content = (
    <>
      { nameTag && <CutNameTag textRef={ textRef } nameTag={ nameTag }/> }
      <Box fontWeight={ 600 }>
        Proxy contract
        { props.address.name ? ` (${ props.address.name })` : '' }
      </Box>
      <AddressEntity
        address={{ hash: props.address.hash, filecoin: props.address.filecoin }}
        noLink
        noIcon
        noHighlight
        noTooltip
        justifyContent="center"
      />
      <Box fontWeight={ 600 } mt={ 2 }>
        Implementation{ implementations.length > 1 ? 's' : '' }
        { implementationName ? ` (${ implementationName })` : '' }
      </Box>
      <Flex flexWrap="wrap" columnGap={ 3 }>
        { implementations.map((item) => (
          <AddressEntity
            key={ item.address_hash }
            address={{ hash: item.address_hash, filecoin: { robust: item.filecoin_robust_address } }}
            noLink
            noIcon
            noHighlight
            noTooltip
            minW={ `calc((100% - ${ colNum - 1 } * 12px) / ${ colNum })` }
            flex={ 1 }
            justifyContent={ colNum === 1 ? 'center' : undefined }
          />
        )) }
      </Flex>
    </>
  );

  return (
    <LinkTextTooltip
      content={ content }
      description={ description }
      interactive
      contentProps={{ maxW: { base: 'calc(100vw - 8px)', lg: '410px' } }}
      disabled={ props.noTooltip }
      textRef={ textRef }
    >
      <Box display="inline-flex" w="100%" minW={ 0 }>
        <EntityBase.Content
          { ...props }
          truncation={ displayName ? 'tail' : props.truncation }
          text={ text }
          noTooltip
        />
      </Box>
    </LinkTextTooltip>
  );
};

export default React.memo(AddressEntityContentProxy);
