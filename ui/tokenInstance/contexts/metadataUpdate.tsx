import React from 'react';

interface MetadataUpdateProviderProps {
  children: React.ReactNode;
}

interface TMetadataUpdateContext {
  status: Status;
  setStatus: (status: Status) => void;
  // how many refreshes have ended without an error
  refreshCount: number;
  countRefresh: () => void;
}

export const MetadataUpdateContext = React.createContext<TMetadataUpdateContext | null>(null);

type Status = 'INITIAL' | 'MODAL_OPENED' | 'WAITING_FOR_RESPONSE' | 'SUCCESS' | 'ERROR';

export function MetadataUpdateProvider({ children }: MetadataUpdateProviderProps) {

  const [ status, setStatus ] = React.useState<Status>('INITIAL');
  const [ refreshCount, setRefreshCount ] = React.useState(0);
  const countRefresh = React.useCallback(() => setRefreshCount((prev) => prev + 1), []);

  const value = React.useMemo(() => {
    return {
      status,
      setStatus,
      refreshCount,
      countRefresh,
    };
  }, [ status, refreshCount, countRefresh ]);

  return (
    <MetadataUpdateContext.Provider value={ value }>
      { children }
    </MetadataUpdateContext.Provider>
  );
}

export function useMetadataUpdateContext() {
  const context = React.useContext(MetadataUpdateContext);
  if (context === undefined) {
    return null;
  }
  return context;
}
