import { Box, type BadgeProps } from '@chakra-ui/react';
import React from 'react';

import type { PublicTagApplicationStatus } from 'types/api/publicTagSubmissions';

import { Badge } from 'toolkit/chakra/badge';
import { Tooltip } from 'toolkit/chakra/tooltip';

const STATUS_VARIANTS: Record<PublicTagApplicationStatus, { colorPalette: BadgeProps['colorPalette']; label: string }> = {
  pending: { colorPalette: 'orange', label: 'Pending review' },
  processing: { colorPalette: 'blue', label: 'Applying' },
  approved: { colorPalette: 'green', label: 'Approved' },
  rejected: { colorPalette: 'red', label: 'Rejected' },
};

interface Props {
  status: PublicTagApplicationStatus;
  reason?: string | null;
}

const PublicTagApplicationStatusBadge = ({ status, reason }: Props) => {
  const { colorPalette, label } = STATUS_VARIANTS[status];
  const badge = <Badge colorPalette={ colorPalette }>{ label }</Badge>;

  const note = (() => {
    if (status === 'rejected' && reason) {
      return { tooltip: reason, ariaLabel: `Rejected: ${ reason }` };
    }

    if (status === 'processing') {
      return {
        tooltip: 'This approved request is being applied. It cannot be edited while processing.',
        ariaLabel: 'Applying: approved changes are being applied',
      };
    }
  })();

  if (!note) {
    return badge;
  }

  return (
    <Tooltip content={ note.tooltip }>
      <Box
        as="span"
        tabIndex={ 0 }
        role="note"
        aria-label={ note.ariaLabel }
        display="inline-block"
      >
        { badge }
      </Box>
    </Tooltip>
  );
};

export default React.memo(PublicTagApplicationStatusBadge);
