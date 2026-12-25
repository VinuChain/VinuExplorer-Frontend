import type { HTMLChakraProps } from '@chakra-ui/react';
import { Box, Flex } from '@chakra-ui/react';
import { clamp } from 'es-toolkit';
import React from 'react';

import { Skeleton } from 'toolkit/chakra/skeleton';

interface Props extends Omit<HTMLChakraProps<'div'>, 'direction'> {
  value: number;
  colorScheme?: 'green' | 'gray';
  isLoading?: boolean;
  // 'left' puts the number before the bar, in a fixed-width box so bars line up in a column.
  labelPosition?: 'left' | 'right';
}

const WIDTH = 50;

const Utilization = ({ value, colorScheme = 'green', isLoading, labelPosition = 'right', ...rest }: Props, ref: React.Ref<HTMLDivElement>) => {
  const valueString = (clamp(value * 100 || 0, 0, 100)).toLocaleString(undefined, { maximumFractionDigits: 2 }) + '%';
  // The label is text and needs 4.5:1 contrast (WCAG AA), so it cannot share the bar's green.500.
  const barColor = colorScheme === 'gray' ? 'text.secondary' : 'green.500';
  const labelColor = colorScheme === 'gray' ? 'text.secondary' : 'text.success';

  const bar = (
    <Skeleton loading={ isLoading } w={ `${ WIDTH }px` } h="4px" borderRadius="full" overflow="hidden">
      <Box bg={{ _light: 'blackAlpha.200', _dark: 'whiteAlpha.200' }} h="100%">
        <Box bg={ barColor } w={ valueString } h="100%"/>
      </Box>
    </Skeleton>
  );
  const isLabelLeft = labelPosition === 'left';
  const label = (
    <Skeleton
      loading={ isLoading }
      color={ labelColor }
      fontWeight="bold"
      minW={ isLabelLeft ? '56px' : undefined }
      textAlign={ isLabelLeft ? 'right' : undefined }
    >
      <span>
        { valueString }
      </span>
    </Skeleton>
  );

  return (
    <Flex alignItems="center" columnGap={ 2 } { ...rest } ref={ ref }>
      { isLabelLeft ? label : bar }
      { isLabelLeft ? bar : label }
    </Flex>
  );
};

export default React.memo(React.forwardRef(Utilization));
