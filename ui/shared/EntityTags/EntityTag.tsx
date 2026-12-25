import type { HTMLChakraProps } from '@chakra-ui/react';
import React from 'react';

import type { EntityTag as TEntityTag, TagRenderMode } from './types';

import appConfig from 'configs/app';
import { useMultichainContext } from 'lib/contexts/multichain';
import * as mixpanel from 'lib/mixpanel/index';
import { Link, LinkExternalIcon } from 'toolkit/chakra/link';
import { Skeleton } from 'toolkit/chakra/skeleton';
import { Tag } from 'toolkit/chakra/tag';

import EntityTagIcon from './EntityTagIcon';
import EntityTagTooltip from './EntityTagTooltip';
import EntityTagUpdateRequest from './EntityTagUpdateRequest';
import FittedTagName from './FittedTagName';
import { getTagLinkParams, getTagText } from './utils';

interface Props extends HTMLChakraProps<'span'> {
  data: TEntityTag;
  addressHash?: string;
  isLoading?: boolean;
  noLink?: boolean;
  // 'category' (default) — for category-only tag types, render the
  // human category label ("Liquidity Pool" / "Exchange" / ...) so the
  // badge communicates the entity class rather than re-displaying a
  // name that AddressEntity already shows in the adjacent cell.
  // 'name' — always render the tag's specific name. Used by callers
  // that have already filtered to one specific tag (e.g., the search
  // result summary on /accounts/label/[slug]).
  renderMode?: TagRenderMode;
}

const EntityTag = ({ data, addressHash, isLoading, noLink, renderMode = 'category', maxW, ...rest }: Props) => {
  const multichainContext = useMultichainContext();

  const linkParams = !noLink ? getTagLinkParams(data, multichainContext, renderMode) : undefined;
  const hasLink = Boolean(linkParams);
  const iconColor = data.meta?.textColor ?? 'icon.secondary';

  const handleLinkClick = React.useCallback(() => {
    if (!linkParams?.href) {
      return;
    }

    mixpanel.logEvent(mixpanel.EventTypes.PAGE_WIDGET, {
      Type: 'Address tag',
      Info: data.slug,
      URL: linkParams.href,
    });
  }, [ linkParams?.href, data.slug ]);

  if (isLoading) {
    return <Skeleton loading borderRadius="sm" w="100px" h="24px"/>;
  }

  const canRequestUpdate =
    data.tagType === 'name' &&
    addressHash !== undefined &&
    addressHash !== '' &&
    appConfig.features.account.isEnabled &&
    appConfig.features.publicTagsSubmission.isEnabled;

  const text = getTagText(data, renderMode, addressHash);

  const tag = (
    <EntityTagTooltip data={ data }>
      <Link
        external={ linkParams?.type === 'external' }
        href={ linkParams?.href }
        onClick={ handleLinkClick }
        noIcon
        cursor={ hasLink ? 'pointer' : 'default' }
        maxW={ canRequestUpdate ? '100%' : maxW }
        minW={ canRequestUpdate ? 0 : undefined }
        { ...rest }
      >
        <Tag
          bg={ data.meta?.bgColor }
          color={ data.meta?.textColor }
          startElement={ <EntityTagIcon data={ data }/> }
          endElement={ linkParams?.type === 'external' ? <LinkExternalIcon color={ iconColor }/> : null }
          endElementProps={ linkParams?.type === 'external' ? { ml: -1 } : undefined }
          _hover={ hasLink ? { opacity: 0.76 } : undefined }
          variant={ hasLink ? 'clickable' : 'subtle' }
        >
          <FittedTagName text={ text }/>
        </Tag>
      </Link>
    </EntityTagTooltip>
  );

  if (!canRequestUpdate) {
    return tag;
  }

  return <EntityTagUpdateRequest data={ data } addressHash={ addressHash } maxW={ maxW }>{ tag }</EntityTagUpdateRequest>;
};

export default React.memo(EntityTag);
