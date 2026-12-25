import { createListCollection } from '@chakra-ui/react';
import React from 'react';

import type { FormFields } from '../types';
import type { PublicTagType } from 'types/api/addressMetadata';

import type { SelectOption } from 'toolkit/chakra/select';
import { FormFieldSelect } from 'toolkit/components/forms/fields/FormFieldSelect';
import { CATEGORY_LABELS } from 'ui/shared/EntityTags/utils';
interface Props {
  index: number;
  tagTypes: Array<PublicTagType> | undefined;
}

const CATEGORY_OPTIONS: Array<SelectOption> = Object.entries(CATEGORY_LABELS).map(([ value, label ]) => ({ value, label }));

const PublicTagsSubmitFieldTagType = ({ index, tagTypes }: Props) => {

  const collection = React.useMemo(() => {
    // Offer only the categories that the backend accepts, or all of them if it sends no list.
    const backendTypes = new Set((tagTypes ?? []).map((t) => t.type));
    const items = CATEGORY_OPTIONS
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
