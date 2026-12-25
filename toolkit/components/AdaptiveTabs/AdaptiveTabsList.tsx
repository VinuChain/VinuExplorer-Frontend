import type { HTMLChakraProps } from '@chakra-ui/react';
import { Box } from '@chakra-ui/react';
import React from 'react';

import type { TabItemRegular } from './types';

import useIsMobile from 'lib/hooks/useIsMobile';

import { Skeleton } from '../../chakra/skeleton';
import type { TabsProps } from '../../chakra/tabs';
import { TabsCounter, TabsList, TabsTrigger } from '../../chakra/tabs';
import { useIsSticky } from '../../hooks/useIsSticky';
import AdaptiveTabsMenu from './AdaptiveTabsMenu';
import useAdaptiveTabs from './useAdaptiveTabs';
import useScrollToActiveTab from './useScrollToActiveTab';
import { menuButton, getTabValue } from './utils';

export interface SlotProps extends HTMLChakraProps<'div'> {
  widthAllocation?: 'available' | 'fixed';
}

export interface BaseProps {
  tabs: Array<TabItemRegular>;
  // styles the tabs row - the element holding the tabs and both slots - not the trigger list
  listProps?: HTMLChakraProps<'div'> | (({ isSticky, activeTab }: { isSticky: boolean; activeTab: string }) => HTMLChakraProps<'div'>);
  // styles only the `role="tablist"` element, for callers that need to lay the triggers out
  tabsListProps?: HTMLChakraProps<'div'>;
  rightSlot?: React.ReactNode;
  rightSlotProps?: SlotProps;
  leftSlot?: React.ReactNode;
  leftSlotProps?: SlotProps;
  stickyEnabled?: boolean;
  isLoading?: boolean;
}

interface Props extends BaseProps {
  activeTab: string;
  variant: TabsProps['variant'];
}

const HIDDEN_ITEM_STYLES: HTMLChakraProps<'button'> = {
  position: 'absolute',
  top: '-9999px',
  left: '-9999px',
  visibility: 'hidden',
};

const getItemStyles = (index: number, tabsCut: number | undefined, isLoading: boolean | undefined) => {
  if (tabsCut === undefined || isLoading) {
    return HIDDEN_ITEM_STYLES as never;
  }

  return index < tabsCut ? {} : HIDDEN_ITEM_STYLES as never;
};

const getMenuStyles = (tabsLength: number, tabsCut: number | undefined, isLoading: boolean | undefined) => {
  if (tabsCut === undefined || isLoading) {
    return HIDDEN_ITEM_STYLES;
  }

  return tabsCut >= tabsLength ? HIDDEN_ITEM_STYLES : {};
};

const AdaptiveTabsList = (props: Props) => {

  const {
    tabs,
    activeTab,
    listProps,
    rightSlot,
    rightSlotProps,
    leftSlot,
    leftSlotProps,
    tabsListProps,
    stickyEnabled,
    isLoading,
    variant,
  } = props;

  const isMobile = useIsMobile();

  const tabsList = React.useMemo(() => {
    return [ ...tabs, menuButton ];
  }, [ tabs ]);

  const { tabsCut, tabsRefs, listRef, rightSlotRef, leftSlotRef } = useAdaptiveTabs(tabsList, isLoading || isMobile);
  const isSticky = useIsSticky(listRef, 5, stickyEnabled);
  const activeTabIndex = tabsList.findIndex((tab) => getTabValue(tab) === activeTab) ?? 0;
  useScrollToActiveTab({ activeTabIndex, listRef, tabsRefs, isMobile, isLoading });

  if (tabs.length === 1 && !leftSlot && !rightSlot) {
    return null;
  }

  const isReady = !isLoading && tabsCut !== undefined;
  // An empty list stays mounted to keep the row's height, but it must not add a gap before the slots.
  // It has no visible triggers with a single tab, or when `tabsCut` is 0.
  const hasVisibleTriggers = !isReady || (tabs.length > 1 && (tabsCut ?? 0) > 0);

  return (
    // `role="tablist"` may only contain tabs, so the slots and the menu trigger sit outside `TabsList`.
    // This wrapper takes the row styles and `listRef`, since cutting, scrolling and stickiness apply to the whole row.
    <Box
      ref={ listRef }
      data-testid="tabs-row"
      display="flex"
      // Repeats the gap that the `secondary` recipe sets inside the list, which does not reach the slots.
      columnGap={ variant === 'secondary' && hasVisibleTriggers ? 2 : undefined }
      // Positioned so that the hidden menu trigger (`left: -9999px`) resolves against this row.
      position={ props.stickyEnabled ? 'sticky' : 'relative' }
      flexWrap="nowrap"
      alignItems="center"
      whiteSpace="nowrap"
      bgColor="bg.primary"
      marginBottom={ 6 }
      mx={{ base: '-12px', lg: 'unset' }}
      px={{ base: '12px', lg: 'unset' }}
      w={{ base: 'calc(100% + 24px)', lg: '100%' }}
      overflowX={{ base: 'auto', lg: 'initial' }}
      overscrollBehaviorX="contain"
      css={{
        scrollSnapType: 'x mandatory',
        scrollPaddingInline: '12px', // mobile page padding
        // hide scrollbar
        '&::-webkit-scrollbar': { /* Chromiums */
          display: 'none',
        },
        '-ms-overflow-style': 'none', /* IE and Edge */
        scrollbarWidth: 'none', /* Firefox */
      }}
      {
        ...(props.stickyEnabled ? {
          boxShadow: { base: isSticky ? 'md' : 'none', lg: 'none' },
          top: 0,
          zIndex: { base: 'sticky2', lg: 'docked' },
        } : { })
      }
      {
        ...(typeof listProps === 'function' ? listProps({ isSticky, activeTab }) : listProps)
      }
    >
      { leftSlot && (
        <Box
          ref={ leftSlotRef }
          { ...leftSlotProps }
          flexGrow={ leftSlotProps?.widthAllocation === 'available' && tabsCut !== undefined ? 1 : undefined }
        >
          { leftSlot }
        </Box>
      )
      }
      { /* The recipe's `width: 100%` would push the slots out of the row, so the list sizes to its tabs.
         * That leaves `fitted` and `justify` no spare width to distribute. Vertical orientation is unsupported. */ }
      <TabsList w="auto" flexShrink={ 0 } flexWrap="nowrap" alignItems="center" { ...tabsListProps }>
        { tabs.length > 1 && tabs.map((tab, index) => {
          const value = getTabValue(tab);
          const ref = tabsRefs[index];

          return (
            <TabsTrigger
              key={ value }
              value={ value }
              ref={ ref }
              scrollSnapAlign="start"
              flexShrink={ 0 }
              { ...getItemStyles(index, tabsCut, isLoading) }
            >
              { typeof tab.title === 'function' ? tab.title() : tab.title }
              <TabsCounter count={ tab.count }/>
            </TabsTrigger>
          );
        }) }
        { tabs.slice(0, isReady ? 0 : 5).map((tab, index) => {
          const value = `${ getTabValue(tab) }-pre`;
          return (
            <TabsTrigger
              key={ value }
              value={ value }
              flexShrink={ 0 }
              bgColor={
                activeTabIndex === index && (variant === 'solid' || variant === undefined) ?
                  { _light: 'blackAlpha.50', _dark: 'whiteAlpha.50' } :
                  undefined
              }
            >
              <Skeleton loading>
                { typeof tab.title === 'function' ? tab.title() : tab.title }
                <TabsCounter count={ tab.count }/>
              </Skeleton>
            </TabsTrigger>
          );
        }) }
      </TabsList>
      { tabs.length > 1 && (
        <AdaptiveTabsMenu
          ref={ tabsRefs[tabs.length] }
          tabs={ tabs }
          tabsCut={ tabsCut ?? 0 }
          isActive={ activeTabIndex > 0 && tabsCut !== undefined && tabsCut > 0 && activeTabIndex >= tabsCut }
          { ...getMenuStyles(tabs.length, tabsCut, isLoading) }
        />
      ) }
      {
        rightSlot ? (
          <Box
            ref={ rightSlotRef }
            ml="auto"
            { ...rightSlotProps }
            flexGrow={ rightSlotProps?.widthAllocation === 'available' && tabsCut !== undefined ? 1 : undefined }
          >
            { rightSlot }
          </Box>
        ) :
          null
      }
    </Box>
  );
};

export default React.memo(AdaptiveTabsList);
