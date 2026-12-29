import type { UseQueryResult } from '@tanstack/react-query';
import React from 'react';

import type { ResourceError } from 'lib/api/resources';

type Query = Pick<UseQueryResult<unknown, ResourceError>, 'dataUpdatedAt' | 'error' | 'isError' | 'isPlaceholderData'>;

export default function useTxsRefreshError({ dataUpdatedAt, error, isError, isPlaceholderData }: Query) {
  const [ lastSuccess, setLastSuccess ] = React.useState<number>();
  const denied = error?.status === 401 || error?.status === 403;

  // After a denial, a failed retry must not reveal rows from the previous success.
  React.useEffect(() => {
    if (denied) {
      setLastSuccess(undefined);
    } else if (!isError && !isPlaceholderData && dataUpdatedAt > 0) {
      setLastSuccess(dataUpdatedAt);
    }
  }, [ dataUpdatedAt, denied, isError, isPlaceholderData ]);

  return isError && !denied && !isPlaceholderData && dataUpdatedAt === lastSuccess;
}
