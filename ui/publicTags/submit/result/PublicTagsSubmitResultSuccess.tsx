import { Box, Flex, Grid, GridItem } from '@chakra-ui/react';
import React from 'react';

import type { FormSubmitResultGrouped } from '../types';

import AddressEntity from 'ui/shared/entities/address/AddressEntity';
import EntityTag from 'ui/shared/EntityTags/EntityTag';

interface Props {
  data: FormSubmitResultGrouped;
}

const PublicTagsSubmitResultSuccess = ({ data }: Props) => {
  return (
    <Grid gridTemplateColumns={{ base: '1fr', lg: '1fr 1fr' }} rowGap={ 3 } columnGap={ 3 }>
      { data.items.map((item, index) => (
        <React.Fragment key={ index }>
          <GridItem overflow="hidden">
            <Box fontSize="sm" color="text.secondary" fontWeight={ 500 }>Smart contract / Address (0x...)</Box>
            <Flex flexDir="column" rowGap={ 2 } mt={ 2 }>
              { item.addresses.map((hash) => (
                <AddressEntity
                  key={ hash }
                  address={{ hash }}
                  noIcon
                />
              )) }
            </Flex>
          </GridItem>
          <GridItem minW={ 0 }>
            <Box fontSize="sm" color="text.secondary" fontWeight={ 500 }>Tag</Box>
            <Flex rowGap={ 2 } columnGap={ 2 } mt={ 2 } justifyContent="flex-start" flexWrap="wrap">
              { item.tags.map((tag, tagIndex) => (
                <EntityTag
                  key={ tagIndex }
                  maxW={{ base: '100%', lg: '300px' }}
                  data={{
                    ...tag,
                    tagType: tag.tagType ?? 'name',
                    slug: '',
                    ordinal: 0,
                  }}
                  noLink
                  renderMode="name"
                />
              )) }
            </Flex>
          </GridItem>
        </React.Fragment>
      )) }
    </Grid>
  );
};

export default React.memo(PublicTagsSubmitResultSuccess);
