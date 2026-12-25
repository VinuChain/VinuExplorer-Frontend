import { Box, chakra } from '@chakra-ui/react';
import React from 'react';

interface Props {
  children: React.ReactNode;
  className?: string;
}

const Container = ({ children, className }: Props) => {
  return (
    <Box
      className={ className }
      minWidth={{ base: '100vw', lg: 'fit-content' }}
      m="0 auto"
      bgColor="bg.primary"
    >
      { /* Skip link (WCAG 2.4.1). A plain anchor, because next/link scrolls to the target without moving focus to it. */ }
      <chakra.a
        href="#main"
        srOnly
        _focus={{
          position: 'fixed',
          top: 2,
          left: 2,
          w: 'auto',
          h: 'auto',
          clip: 'auto',
          overflow: 'visible',
          m: 0,
          px: 4,
          py: 2,
          zIndex: 'banner',
          bg: 'bg.primary',
          color: 'link.primary',
          borderWidth: '1px',
          borderRadius: 'md',
        }}
      >
        Skip to main content
      </chakra.a>
      { children }
    </Box>
  );
};

export default React.memo(chakra(Container));
