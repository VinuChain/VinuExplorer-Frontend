import { Flex, Grid, GridItem } from '@chakra-ui/react';
import { uniq } from 'es-toolkit';
import React from 'react';

import type { FormPrefillQuery, FormSubmitResult } from './types';

import { route } from 'nextjs-routes';

import { Alert } from 'toolkit/chakra/alert';
import { Button } from 'toolkit/chakra/button';
import { Heading } from 'toolkit/chakra/heading';
import { Link } from 'toolkit/chakra/link';
import { makePrettyLink } from 'toolkit/utils/url';

import PublicTagsSubmitResultSuccess from './result/PublicTagsSubmitResultSuccess';
import PublicTagsSubmitResultWithErrors from './result/PublicTagsSubmitResultWithErrors';
import { getFormPrefillQuery, groupSubmitResult } from './utils';

interface Props {
  data: FormSubmitResult | undefined;
  onAddNewTagClick?: () => void;
  onEditClick?: (query?: FormPrefillQuery) => void;
}

const PublicTagsSubmitResult = ({ data, onAddNewTagClick, onEditClick }: Props) => {
  const groupedData = React.useMemo(() => groupSubmitResult(data), [ data ]);

  const handleEditClick = React.useCallback(() => {
    if (groupedData) {
      const failedAddresses = uniq(groupedData.items.flatMap(({ addresses, error }) => error ? addresses : []));
      onEditClick?.(getFormPrefillQuery(groupedData, failedAddresses));
    }
  }, [ groupedData, onEditClick ]);

  if (!groupedData) {
    return null;
  }

  const hasErrors = groupedData.items.some((item) => item.error !== null);
  const companyWebsite = makePrettyLink(groupedData.companyWebsite);

  return (
    <div>
      { !hasErrors && (
        <Alert status="success" mb={ 6 }>
          Success! All tags went into moderation pipeline and soon will appear in the explorer.
        </Alert>
      ) }

      <Heading level="2">Company info</Heading>
      <Grid rowGap={ 3 } columnGap={ 6 } gridTemplateColumns="170px 1fr" mt={ 6 }>
        <GridItem>Your name</GridItem>
        <GridItem>{ groupedData.requesterName }</GridItem>
        <GridItem>Email</GridItem>
        <GridItem>{ groupedData.requesterEmail }</GridItem>
        { groupedData.companyName && (
          <>
            <GridItem>Company name</GridItem>
            <GridItem>{ groupedData.companyName }</GridItem>
          </>
        ) }
        { companyWebsite && (
          <>
            <GridItem>Company website</GridItem>
            <GridItem>
              <Link external href={ companyWebsite.href }>{ companyWebsite.domain }</Link>
            </GridItem>
          </>
        ) }
      </Grid>

      <Heading level="2" mt={ 8 } mb={ 5 }>Public tags/labels</Heading>
      { hasErrors ? (
        <PublicTagsSubmitResultWithErrors data={ groupedData } onEditClick={ onEditClick }/>
      ) : (
        <PublicTagsSubmitResultSuccess data={ groupedData }/>
      ) }

      <Flex flexDir={{ base: 'column', lg: 'row' }} columnGap={ 6 } mt={ 8 } rowGap={ 3 }>
        { hasErrors && (
          <Button variant="outline" w={{ base: '100%', lg: 'auto' }} onClick={ handleEditClick }>
            Edit
          </Button>
        ) }
        <Link href={ route({ pathname: '/public-tags/submit' }) } asChild>
          <Button w={{ base: '100%', lg: 'auto' }} onClick={ onAddNewTagClick }>Add new tag</Button>
        </Link>
      </Flex>
    </div>
  );
};

export default React.memo(PublicTagsSubmitResult);
