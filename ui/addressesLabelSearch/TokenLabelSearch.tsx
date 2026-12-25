import { Box, chakra, Flex } from '@chakra-ui/react';
import React from 'react';

import type { AddressMetadataTagType } from 'types/api/addressMetadata';
import type { EntityTag as TEntityTag, EntityTagType } from 'ui/shared/EntityTags/types';

import { route } from 'nextjs/routes';

import config from 'configs/app';
import { useMultichainContext } from 'lib/contexts/multichain';
import { TOKEN_INFO_ERC_20 } from 'stubs/token';
import { generateListStub } from 'stubs/utils';
import { Link } from 'toolkit/chakra/link';
import { Skeleton } from 'toolkit/chakra/skeleton';
import { ACTION_BAR_HEIGHT_DESKTOP } from 'ui/shared/ActionBar';
import DataListDisplay from 'ui/shared/DataListDisplay';
import EntityTag from 'ui/shared/EntityTags/EntityTag';
import { getAddressLabelTags } from 'ui/shared/EntityTags/utils';
import PageTitle from 'ui/shared/Page/PageTitle';
import useQueryWithPages from 'ui/shared/pagination/useQueryWithPages';
import useClientSort from 'ui/shared/sort/useClientSort';
import StickyPaginationWithText from 'ui/shared/StickyPaginationWithText';

import type { LabelRouteState } from './labelRouteState';
import { resolveDisplayName } from './labelRouteState';
import { getTokenLabelSortValue } from './labelSortValues';
import TokenLabelSearchListItem from './TokenLabelSearchListItem';
import TokenLabelSearchTable from './TokenLabelSearchTable';

function getTokenLabelStub(tagType: string, tagName: string, slug: string) {
  return {
    ...TOKEN_INFO_ERC_20,
    metadata: {
      tags: [
        {
          tagType: tagType as AddressMetadataTagType,
          name: tagName || slug,
          slug,
          ordinal: 0,
          meta: null,
        },
      ],
    },
  };
}

const TokenLabelSearch = ({ slug, tagType, tagName, isCategoryBrowse }: LabelRouteState) => {
  const multichainContext = useMultichainContext();
  // Not a copy of the current query: its page and cursor belong to the token list.
  const accountsHref = route({
    pathname: '/accounts/label/[slug]',
    query: { slug, tagType, ...(tagName && { tagName }), view: 'accounts' },
  }, multichainContext);

  const { isError, isPlaceholderData, data, pagination } = useQueryWithPages({
    resourceName: 'general:tokens_metadata_search',
    filters: {
      slug: isCategoryBrowse ? undefined : slug,
      tag_type: tagType,
    },
    options: {
      placeholderData: generateListStub<'general:tokens_metadata_search'>(
        getTokenLabelStub(tagType, tagName, slug),
        50,
        {
          next_page_params: null,
        },
      ),
    },
  });
  const { rows, sortValue, onSortToggle } = useClientSort({
    items: data?.items,
    page: pagination.page,
    getValue: getTokenLabelSortValue,
    isEnabled: !isPlaceholderData && pagination.page === 1 && !data?.next_page_params,
  });

  const content = rows ? (
    <>
      <Box hideBelow="lg">
        <TokenLabelSearchTable
          items={ rows }
          top={ pagination.isVisible ? ACTION_BAR_HEIGHT_DESKTOP : 0 }
          sortValue={ sortValue }
          onSortToggle={ onSortToggle }
          isLoading={ isPlaceholderData }
        />
      </Box>
      <Box hideFrom="lg">
        { rows.map(({ item, rank }, index) => (
          <TokenLabelSearchListItem
            key={ item.address_hash + (isPlaceholderData ? index : '') }
            item={ item }
            index={ rank }
            isLoading={ isPlaceholderData }
          />
        )) }
      </Box>
    </>
  ) : null;

  const label = resolveDisplayName({ tagName, slug, tagType });
  const labelTagFromResults = data?.items
    .flatMap((item) => getAddressLabelTags(item.metadata?.tags))
    .find((tag) =>
      tag.tagType === tagType &&
      (isCategoryBrowse || tag.slug === slug || tag.name === tagName) &&
      tag.meta,
    );
  const labelTag: TEntityTag = {
    tagType: tagType as EntityTagType,
    slug,
    name: label,
    ordinal: 0,
    meta: labelTagFromResults?.meta,
  };

  const text = (() => {
    if (isError) {
      return null;
    }

    const num = data?.items.length || 0;

    return (
      <Flex alignItems="center" columnGap={ 2 } flexWrap="wrap" rowGap={ 1 }>
        <Skeleton loading={ isPlaceholderData } display="inline-block">
          Found{ ' ' }
          <chakra.span fontWeight={ 700 }>
            { num }{ data?.next_page_params || pagination.page > 1 ? '+' : '' }
          </chakra.span>{ ' ' }
          matching token{ num > 1 ? 's' : '' } for
        </Skeleton>
        <EntityTag data={ labelTag } isLoading={ isPlaceholderData } noLink renderMode="name"/>
      </Flex>
    );
  })();

  const titleDetails = (
    <Flex flexDir="column" rowGap={ 2 } color="text.secondary" textStyle="sm" maxW="760px">
      <Flex alignItems="center" columnGap={ 2 } flexWrap="wrap" rowGap={ 1 }>
        <chakra.span color="text.primary" fontWeight={ 700 }>{ label.toUpperCase() }</chakra.span>
        <chakra.span>Related labels:</chakra.span>
        <Link
          href={ accountsHref }
          variant="underlaid"
        >
          Accounts
        </Link>
      </Flex>
      <chakra.p>
        Tracks key token metrics for { config.chain.name } contracts tagged as { label }. Only indexed tokens with updated token metadata are listed.
      </chakra.p>
      <chakra.p textStyle="xs">
        Label source attribution is required if this data is reused externally.
      </chakra.p>
    </Flex>
  );

  const actionBar = <StickyPaginationWithText text={ text } pagination={ pagination }/>;

  return (
    <>
      <PageTitle title="Token Tracker" secondRow={ titleDetails } withTextAd/>
      <DataListDisplay
        isError={ isError }
        itemsNum={ data?.items.length }
        emptyText={ text }
        actionBar={ actionBar }
      >
        { content }
      </DataListDisplay>
    </>
  );
};

export default TokenLabelSearch;
