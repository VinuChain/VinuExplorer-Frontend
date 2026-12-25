import { Box, chakra, Flex } from '@chakra-ui/react';
import { useRouter } from 'next/router';
import React from 'react';

import type { AddressMetadataTagType } from 'types/api/addressMetadata';
import type { EntityTag as TEntityTag, EntityTagType } from 'ui/shared/EntityTags/types';

import { route } from 'nextjs/routes';

import config from 'configs/app';
import useAddressListMetadata from 'lib/address/useAddressListMetadata';
import { useMultichainContext } from 'lib/contexts/multichain';
import getQueryParamString from 'lib/router/getQueryParamString';
import { TOP_ADDRESS } from 'stubs/address';
import { TOKEN_INFO_ERC_20 } from 'stubs/token';
import { generateListStub } from 'stubs/utils';
import { Link } from 'toolkit/chakra/link';
import { Skeleton } from 'toolkit/chakra/skeleton';
import AddressesLabelSearchListItem from 'ui/addressesLabelSearch/AddressesLabelSearchListItem';
import AddressesLabelSearchTable from 'ui/addressesLabelSearch/AddressesLabelSearchTable';
import { getAddressLabelSortValue, getTokenLabelSortValue } from 'ui/addressesLabelSearch/labelSortValues';
import TokenLabelSearchListItem from 'ui/addressesLabelSearch/TokenLabelSearchListItem';
import TokenLabelSearchTable from 'ui/addressesLabelSearch/TokenLabelSearchTable';
import { ACTION_BAR_HEIGHT_DESKTOP } from 'ui/shared/ActionBar';
import DataListDisplay from 'ui/shared/DataListDisplay';
import EntityTag from 'ui/shared/EntityTags/EntityTag';
import { CATEGORY_BROWSE_SLUG, getAddressLabelTags, getCategoryLabel, withFallbackLabelIcons } from 'ui/shared/EntityTags/utils';
import PageTitle from 'ui/shared/Page/PageTitle';
import useQueryWithPages from 'ui/shared/pagination/useQueryWithPages';
import useClientSort from 'ui/shared/sort/useClientSort';
import StickyPaginationWithText from 'ui/shared/StickyPaginationWithText';

interface LabelRouteState {
  slug: string;
  tagType: string;
  tagName: string;
  isCategoryBrowse: boolean;
}

const TOKEN_TRACKER_TAG_TYPES = new Set([ 'meme', 'stablecoin', 'layer_1', 'layer_2' ]);

// Pick a user-facing display string for the label-search header that
// never leaks the `_category` browse sentinel. Precedence:
//   1. explicit ?tagName=… query param (set by EntityTag links)
//   2. curated category label for the tag_type (so direct nav like
//      /accounts/label/_category?tagType=meme reads "Meme", not "_category")
//   3. raw slug, unless it's the sentinel, in which case fall back to
//      a titlecased tag_type or empty string
function resolveDisplayName({
  tagName,
  slug,
  tagType,
}: {
  tagName: string;
  slug: string;
  tagType: string;
}): string {
  if (tagName) {
    return tagName;
  }

  const category = tagType ? getCategoryLabel(tagType as EntityTagType) : undefined;
  if (category) {
    return category;
  }

  if (slug === CATEGORY_BROWSE_SLUG) {
    return tagType ? tagType.replace(/[_-]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '';
  }

  return slug;
}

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

const AccountsLabelTokenSearch = ({ slug, tagType, tagName, isCategoryBrowse }: LabelRouteState) => {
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

const AccountsLabelSearch = () => {
  const router = useRouter();
  const slug = getQueryParamString(router.query.slug);
  const tagType = getQueryParamString(router.query.tagType);
  const tagName = getQueryParamString(router.query.tagName);
  const view = getQueryParamString(router.query.view);

  const isCategoryBrowse = slug === CATEGORY_BROWSE_SLUG;
  const routeState = { slug, tagType, tagName, isCategoryBrowse };

  if (TOKEN_TRACKER_TAG_TYPES.has(tagType) && view !== 'accounts') {
    return <AccountsLabelTokenSearch { ...routeState }/>;
  }

  return <AccountsLabelAddressSearch { ...routeState }/>;
};

export default AccountsLabelSearch;
