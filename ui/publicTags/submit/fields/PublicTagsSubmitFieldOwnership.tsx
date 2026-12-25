import { chakra, GridItem } from '@chakra-ui/react';
import React from 'react';
import { useWatch } from 'react-hook-form';

import type { FormFields } from '../types';

import useIsMobile from 'lib/hooks/useIsMobile';
import { FormFieldRadio } from 'toolkit/components/forms/fields/FormFieldRadio';
import { FormFieldText } from 'toolkit/components/forms/fields/FormFieldText';

const PublicTagsSubmitFieldOwnership = () => {
  const isMobile = useIsMobile();
  const ownership = useWatch<FormFields, 'ownership'>({ name: 'ownership' });

  return (
    <>
      <GridItem colSpan={{ base: 1, lg: 3 }}>
        <chakra.div fontSize="sm" fontWeight={ 500 } mb={ 2 }>
          Do you own this address? <chakra.span color="red.500">*</chakra.span>
        </chakra.div>
        <FormFieldRadio<FormFields, 'ownership'>
          name="ownership"
          rules={{ required: 'Please answer the ownership question' }}
          options={ [
            { value: 'owner', label: 'This is my personal/project address' },
            { value: 'not_owner', label: 'This is not my address' },
          ] }
        />
      </GridItem>
      { ownership === 'not_owner' && (
        <>
          <GridItem colSpan={{ base: 1, lg: 2 }} minW={ 0 }>
            <FormFieldText<FormFields>
              name="addressSource"
              placeholder="Where did you discover this address? (optional — paste a link or describe)"
              rules={{ maxLength: 500 }}
              // Drops the value when the field is hidden, so it is not submitted.
              controllerProps={{ shouldUnregister: true }}
            />
          </GridItem>
          { !isMobile && <div/> }
        </>
      ) }
    </>
  );
};

export default React.memo(PublicTagsSubmitFieldOwnership);
