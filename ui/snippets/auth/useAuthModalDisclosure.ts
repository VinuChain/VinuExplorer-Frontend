import { useRouter } from 'next/router';
import React from 'react';

import { useDisclosure } from 'toolkit/hooks/useDisclosure';

import { redirectToAuthProvider } from './redirectToAuthProvider';

// Opens the sign-in modal, or goes to the external sign-in page if there is one.
export default function useAuthModalDisclosure() {
  const router = useRouter();
  const { open, onOpen, onClose } = useDisclosure();

  const handleOpen = React.useCallback(() => {
    if (!redirectToAuthProvider(router.asPath)) {
      onOpen();
    }
  }, [ onOpen, router.asPath ]);

  return React.useMemo(() => ({ open, onOpen: handleOpen, onClose }), [ open, handleOpen, onClose ]);
}
