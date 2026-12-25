import { createListCollection } from '@chakra-ui/react';
import React from 'react';

import type { FormFields } from '../types';
import type { PublicTagType } from 'types/api/addressMetadata';

import type { SelectOption } from 'toolkit/chakra/select';
import { FormFieldSelect } from 'toolkit/components/forms/fields/FormFieldSelect';
interface Props {
  index: number;
  tagTypes: Array<PublicTagType> | undefined;
}

// The curated categories offered to submitters, a subset of AddressMetadataTagType.
const ALLOWED_CATEGORY_TYPES: Array<SelectOption> = [
  { value: 'generic', label: 'General' },
  { value: 'meme', label: 'Meme' },
  { value: 'stablecoin', label: 'Stablecoin' },
  { value: 'layer_1', label: 'Layer 1' },
  { value: 'layer_2', label: 'Layer 2' },
  { value: 'exchange', label: 'Exchange' },
  { value: 'liquidity_pool', label: 'Liquidity Pool' },
  { value: 'defi', label: 'DeFi' },
  { value: 'protocol', label: 'Protocol' },
  { value: 'project', label: 'Project' },
  { value: 'smart_contract', label: 'Smart Contract' },
  { value: 'burn', label: 'Burn' },
];

const PublicTagsSubmitFieldTagType = ({ index, tagTypes }: Props) => {

  const collection = React.useMemo(() => {
    // Offer only the categories that the backend accepts, or all of them if it sends no list.
    const backendTypes = new Set((tagTypes ?? []).map((t) => t.type));
    const items = ALLOWED_CATEGORY_TYPES
      .filter((entry) => backendTypes.size === 0 || backendTypes.has(entry.value));

    return createListCollection<SelectOption>({ items });
  }, [ tagTypes ]);

  return (
    <FormFieldSelect<FormFields, `tags.${ number }.type`>
      name={ `tags.${ index }.type` }
      placeholder="Category label"
      collection={ collection }
      required
    />
  );
};

export default React.memo(PublicTagsSubmitFieldTagType);
