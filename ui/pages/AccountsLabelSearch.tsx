import { Box, chakra, Flex } from '@chakra-ui/react';
import { useRouter } from 'next/router';
import React from 'react';

import type { EntityTag as TEntityTag, EntityTagType } from 'ui/shared/EntityTags/types';

import useAddressListMetadata from 'lib/address/useAddressListMetadata';
import getQueryParamString from 'lib/router/getQueryParamString';
import { TOP_ADDRESS } from 'stubs/address';
import { generateListStub } from 'stubs/utils';
import { Skeleton } from 'toolkit/chakra/skeleton';
import AddressesLabelSearchListItem from 'ui/addressesLabelSearch/AddressesLabelSearchListItem';
import AddressesLabelSearchTable from 'ui/addressesLabelSearch/AddressesLabelSearchTable';
import type { LabelRouteState } from 'ui/addressesLabelSearch/labelRouteState';
import { resolveDisplayName } from 'ui/addressesLabelSearch/labelRouteState';
import { getAddressLabelSortValue } from 'ui/addressesLabelSearch/labelSortValues';
import TokenLabelSearch from 'ui/addressesLabelSearch/TokenLabelSearch';
import { ACTION_BAR_HEIGHT_DESKTOP } from 'ui/shared/ActionBar';
import DataListDisplay from 'ui/shared/DataListDisplay';
import EntityTag from 'ui/shared/EntityTags/EntityTag';
import { CATEGORY_BROWSE_SLUG, withFallbackLabelIcons } from 'ui/shared/EntityTags/utils';
import PageTitle from 'ui/shared/Page/PageTitle';
import useQueryWithPages from 'ui/shared/pagination/useQueryWithPages';
import useClientSort from 'ui/shared/sort/useClientSort';
import StickyPaginationWithText from 'ui/shared/StickyPaginationWithText';

const TOKEN_TRACKER_TAG_TYPES = new Set([ 'meme', 'stablecoin', 'layer_1', 'layer_2' ]);

const AccountsLabelAddressSearch = ({ slug, tagType, tagName, isCategoryBrowse }: LabelRouteState) => {
  const { isError, isPlaceholderData, data, pagination } = useQueryWithPages({
    resourceName: 'general:addresses_metadata_search',
    filters: {
      slug: isCategoryBrowse ? undefined : slug,
      tag_type: tagType,
    },
    options: {
      placeholderData: generateListStub<'general:addresses_metadata_search'>(
        TOP_ADDRESS,
        50,
        {
          next_page_params: null,
        },
      ),
    },
  });

  const enrichedItems = useAddressListMetadata(data?.items, isPlaceholderData);
  const { rows, sortValue, onSortToggle } = useClientSort({
    items: enrichedItems,
    page: pagination.page,
    getValue: getAddressLabelSortValue,
    isEnabled: !isPlaceholderData && pagination.page === 1 && !data?.next_page_params,
  });

  const content = rows ? (
    <>
      <Box hideBelow="lg">
        <AddressesLabelSearchTable
          top={ pagination.isVisible ? ACTION_BAR_HEIGHT_DESKTOP : 0 }
          items={ rows }
          sortValue={ sortValue }
          onSortToggle={ onSortToggle }
          isLoading={ isPlaceholderData }
        />
      </Box>
      <Box hideFrom="lg">
        { rows.map(({ item, rank }, index) => {
          return (
            <AddressesLabelSearchListItem
              key={ item.hash + (isPlaceholderData ? index : '') }
              item={ item }
              index={ rank }
              isLoading={ isPlaceholderData }
            />
          );
        }) }
      </Box>
    </>
  ) : null;

  const text = (() => {
    if (isError) {
      return null;
    }

    const num = data?.items.length || 0;
    const labelTagFromResults = enrichedItems
      ?.flatMap((item) => withFallbackLabelIcons(item.metadata?.tags ?? []))
      .find((tag) =>
        tag.tagType === tagType &&
        (isCategoryBrowse || tag.slug === slug || tag.name === tagName) &&
        tag.meta?.tagIcon,
      );

    const tagData: TEntityTag = {
      tagType: tagType as EntityTagType,
      slug,
      // Already the display name; renderMode="name" below stops EntityTag replacing it with the category label.
      name: resolveDisplayName({ tagName, slug, tagType }),
      ordinal: 0,
      meta: labelTagFromResults?.meta,
    };

    return (
      <Flex alignItems="center" columnGap={ 2 } flexWrap="wrap" rowGap={ 1 }>
        <Skeleton loading={ isPlaceholderData } display="inline-block">
          Found{ ' ' }
          <chakra.span fontWeight={ 700 }>
            { num }{ data?.next_page_params || pagination.page > 1 ? '+' : '' }
          </chakra.span>{ ' ' }
          matching result{ num > 1 ? 's' : '' } for
        </Skeleton>
        <EntityTag data={ tagData } isLoading={ isPlaceholderData } noLink renderMode="name"/>
      </Flex>
    );
  })();

  const actionBar = <StickyPaginationWithText text={ text } pagination={ pagination }/>;

  return (
    <>
      <PageTitle title="Search result" withTextAd/>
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

const AccountsLabelSearch = () => {
  const router = useRouter();
  const slug = getQueryParamString(router.query.slug);
  const tagType = getQueryParamString(router.query.tagType);
  const tagName = getQueryParamString(router.query.tagName);
  const view = getQueryParamString(router.query.view);

  const isCategoryBrowse = slug === CATEGORY_BROWSE_SLUG;
  const routeState = { slug, tagType, tagName, isCategoryBrowse };

  if (TOKEN_TRACKER_TAG_TYPES.has(tagType) && view !== 'accounts') {
    return <TokenLabelSearch { ...routeState }/>;
  }

  return <AccountsLabelAddressSearch { ...routeState }/>;
};

export default AccountsLabelSearch;
