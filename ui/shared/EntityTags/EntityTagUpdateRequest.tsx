import type { HTMLChakraProps } from '@chakra-ui/react';
import { Flex } from '@chakra-ui/react';
import React from 'react';

import type { EntityTag } from './types';

import { route } from 'nextjs-routes';

import { Link } from 'toolkit/chakra/link';
import { Tooltip } from 'toolkit/chakra/tooltip';
import IconSvg from 'ui/shared/IconSvg';

interface Props {
  data: EntityTag;
  addressHash: string;
  maxW?: HTMLChakraProps<'span'>['maxW'];
  children: React.ReactNode;
}

// Shows a name tag with a link to request a change to it.
const EntityTagUpdateRequest = ({ data, addressHash, maxW, children }: Props) => {
  const label = `Request an update to ${ data.name }`;
  const href = route({
    pathname: '/public-tags/submit',
    query: {
      submissionType: 'update',
      address: addressHash,
      tagLabel: data.slug,
      tagName: data.name,
    },
  });

  return (
    <Flex
      as="span"
      display="inline-flex"
      alignItems="center"
      gap={ 1 }
      minW={ 0 }
      maxW={ maxW }
      data-testid="entity-tag-with-update"
    >
      <Flex as="span" minW={ 0 } flex="1 1 auto">
        { children }
      </Flex>
      <Tooltip content={ label } disableOnMobile>
        <Link
          href={ href }
          aria-label={ label }
          color="icon.secondary"
          justifyContent="center"
          flexShrink={ 0 }
          boxSize={ 11 }
          borderRadius="sm"
          _hover={{ color: 'link.primary' }}
          noIcon
          data-testid="public-tag-update-link"
        >
          <IconSvg name="edit" boxSize={ 3 }/>
        </Link>
      </Tooltip>
    </Flex>
  );
};

export default EntityTagUpdateRequest;
