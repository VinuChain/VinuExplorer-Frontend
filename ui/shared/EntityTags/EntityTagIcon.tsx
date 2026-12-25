import { chakra } from '@chakra-ui/react';
import React from 'react';

import type { EntityTag } from './types';

import { Image } from 'toolkit/chakra/image';
import IconSvg from 'ui/shared/IconSvg';

import { isCategoryTagType } from './utils';

interface Props {
  data: EntityTag;
  ignoreColor?: boolean;
}

// Tags that mark the null address show a flame, like the address itself.
const BURN_TAG_NAMES = [ 'null address', 'burn', 'token burn address' ];

const EntityTagIcon = ({ data, ignoreColor }: Props) => {
  if (BURN_TAG_NAMES.includes(data.name.trim().toLowerCase())) {
    return <IconSvg name="flame" boxSize={ 3 } color="orange.500"/>;
  }

  const iconColor = data.meta?.textColor && !ignoreColor ? data.meta.textColor : 'icon.secondary';

  const defaultIcon = (() => {
    if (data.tagType === 'name') {
      return <IconSvg name="publictags_slim" boxSize={ 3 } color={ iconColor }/>;
    }

    if (isCategoryTagType(data.tagType)) {
      return <chakra.span color={ iconColor }>#</chakra.span>;
    }

    return null;
  })();

  if (data.meta?.tagIcon) {
    return (
      <Image
        boxSize={ 3 }
        src={ data.meta.tagIcon }
        alt={ `${ data.name } icon` }
        fallback={ defaultIcon ?? undefined }
      />
    );
  }

  return defaultIcon;
};

export default React.memo(EntityTagIcon);
