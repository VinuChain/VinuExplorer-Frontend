import { Box } from '@chakra-ui/react';
import { RouterContext } from 'next/dist/shared/lib/router-context.shared-runtime';
import type { NextRouter } from 'next/router';
import React from 'react';

import { tokenInfoERC721a } from 'mocks/tokens/tokenInfo';
import { base as tokenInstance } from 'mocks/tokens/tokenInstance';

import TokenInventoryItem from './TokenInventoryItem';

interface Props {
  id: string;
}

// test story: an item of the inventory, and a router that stays on the page and shows where the links lead
const TokenInventoryItemStory = ({ id }: Props) => {
  const [ target, setTarget ] = React.useState('nowhere');

  const router = React.useMemo(() => ({
    pathname: '/',
    push: async(url: string) => {
      setTarget(url);
      return true;
    },
    prefetch: async() => {},
  }) as unknown as NextRouter, []);

  const item = { ...tokenInstance, id, image_url: null, owner: null };

  return (
    <RouterContext.Provider value={ router }>
      <TokenInventoryItem item={ item } token={ tokenInfoERC721a } isLoading={ false }/>
      <Box wordBreak="break-all">routed to { target }</Box>
    </RouterContext.Provider>
  );
};

export default TokenInventoryItemStory;
