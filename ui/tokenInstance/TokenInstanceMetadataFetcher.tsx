import { Spinner, Center } from '@chakra-ui/react';
import { notifyManager, useQueryClient } from '@tanstack/react-query';
import { delay, isEqual } from 'es-toolkit';
import React from 'react';

import type { TokenInstance } from 'types/api/token';

import config from 'configs/app';
import useApiFetch from 'lib/api/useApiFetch';
import { getResourceKey } from 'lib/api/useApiQuery';
import getErrorMessage from 'lib/errors/getErrorMessage';
import getErrorObjPayload from 'lib/errors/getErrorObjPayload';
import getErrorObjStatusCode from 'lib/errors/getErrorObjStatusCode';
import { Alert } from 'toolkit/chakra/alert';
import { DialogBody, DialogContent, DialogHeader, DialogRoot } from 'toolkit/chakra/dialog';
import { toaster } from 'toolkit/chakra/toaster';
import { SECOND } from 'toolkit/utils/consts';
import ReCaptcha from 'ui/shared/reCaptcha/ReCaptcha';
import useReCaptcha from 'ui/shared/reCaptcha/useReCaptcha';

import { useMetadataUpdateContext } from './contexts/metadataUpdate';

const TOAST_ID = 'token-instance-metadata-fetcher';

interface Props {
  hash: string;
  id: string;
}

// The backend loads the metadata in the background and does not say when it is done, so the page asks for the NFT again
const PAUSES = [ 2, 4, 8, 12, 16, 20 ].map((seconds) => seconds * SECOND);
// A request without an answer must not hold up the next one
const REQUEST_TIMEOUT = 10 * SECOND;

function hasChanged(before: TokenInstance | undefined, after: TokenInstance) {
  const fields = [ 'image_url', 'animation_url', 'media_url', 'media_type', 'thumbnails', 'metadata' ] as const;
  return fields.some((field) => !isEqual(before?.[field], after[field]));
}

function getRefusalMessage(error: unknown) {
  return getErrorObjPayload<{ message?: string }>(error)?.message || getErrorMessage(error) || 'Unable to initialize metadata update';
}

const TokenInstanceMetadataFetcher = ({ hash, id }: Props) => {
  const abortController = React.useRef<AbortController>(undefined);

  const { status, setStatus, countRefresh } = useMetadataUpdateContext() || {};
  const apiFetch = useApiFetch();
  const queryClient = useQueryClient();
  const recaptcha = useReCaptcha();

  const requestRefresh = React.useCallback(async(signal: AbortSignal, recaptchaToken?: string) => {
    try {
      return await apiFetch<'general:token_instance_refresh_metadata', unknown, unknown>('general:token_instance_refresh_metadata', {
        pathParams: { hash, id },
        fetchParams: {
          method: 'PATCH',
          signal,
          body: { recaptcha_response: recaptchaToken },
          headers: {
            ...(recaptchaToken && { 'recaptcha-v2-response': recaptchaToken }),
          },
        },
      });
    } catch (error) {
      // Every 429 answer opens the captcha. After a solved one it is the rate limit, and another captcha would not help.
      if (recaptchaToken && getErrorObjStatusCode(error) === 429) {
        throw new Error(getRefusalMessage(error));
      }
      throw error;
    }
  }, [ apiFetch, hash, id ]);

  const waitForChange = React.useCallback(async(signal: AbortSignal, before: TokenInstance | undefined) => {
    for (const pause of PAUSES) {
      await delay(pause, { signal });

      const request = new AbortController();
      const abortRequest = () => request.abort();
      const timeoutId = window.setTimeout(abortRequest, REQUEST_TIMEOUT);
      signal.addEventListener('abort', abortRequest);

      try {
        const instance = await apiFetch<'general:token_instance', TokenInstance, unknown>('general:token_instance', {
          pathParams: { hash, id },
          fetchParams: { signal: request.signal },
        }) as TokenInstance;

        if (hasChanged(before, instance)) {
          return instance;
        }
      } catch (error) {
        // One failed request says nothing about the refresh, so the next one follows
        if (signal.aborted) {
          throw error;
        }
      } finally {
        window.clearTimeout(timeoutId);
        signal.removeEventListener('abort', abortRequest);
      }
    }
  }, [ apiFetch, hash, id ]);

  const initializeUpdate = React.useCallback(async() => {
    abortController.current?.abort();
    abortController.current = new AbortController();
    const { signal } = abortController.current;

    const queryKey = getResourceKey('general:token_instance', { pathParams: { hash, id } });
    const before = queryClient.getQueryData<TokenInstance>(queryKey);

    try {
      await recaptcha.fetchProtectedResource((token) => requestRefresh(signal, token));
      signal.throwIfAborted();

      setStatus?.('WAITING_FOR_RESPONSE');
      toaster.loading({
        id: TOAST_ID,
        title: 'Please wait',
        description: 'Refetching metadata request sent',
        duration: Infinity,
      });

      const instance = await waitForChange(signal, before);
      signal.throwIfAborted();

      if (instance) {
        // An older answer that is still on its way must not replace this one
        await queryClient.cancelQueries({ queryKey });
        signal.throwIfAborted();
        queryClient.setQueryData(queryKey, instance);
        toaster.update(TOAST_ID, {
          title: 'Success!',
          description: 'Metadata has been refreshed',
          type: 'success',
          duration: 5 * SECOND,
        });
        setStatus?.('SUCCESS');
      } else {
        toaster.update(TOAST_ID, {
          title: 'Refresh requested',
          description: 'Nothing new has arrived yet. The metadata may be unchanged, or the refresh may need more time.',
          type: 'info',
          duration: 10 * SECOND,
        });
        setStatus?.('INITIAL');
      }

      // React Query passes new data on a moment later. In the same queue, the count comes after it,
      // so that media with a new URL is not checked at its old URL first.
      countRefresh && notifyManager.schedule(countRefresh);
    } catch (error) {
      if (signal.aborted) {
        return;
      }

      toaster.error({
        id: TOAST_ID,
        title: 'Error',
        description: getRefusalMessage(error),
      });
      setStatus?.('ERROR');
    }
  }, [ countRefresh, hash, id, queryClient, recaptcha, requestRefresh, setStatus, waitForChange ]);

  const handleModalClose = React.useCallback(({ open }: { open: boolean }) => {
    if (!open) {
      abortController.current?.abort();
      setStatus?.('INITIAL');
    }
  }, [ setStatus ]);

  React.useEffect(() => {
    if (status !== 'MODAL_OPENED') {
      return;
    }

    const timeoutId = window.setTimeout(initializeUpdate, 100);
    return () => window.clearTimeout(timeoutId);
  }, [ status, initializeUpdate ]);

  // Leaving the page or opening another NFT ends the refresh
  React.useEffect(() => {
    return () => {
      abortController.current?.abort();
      toaster.remove(TOAST_ID);
      setStatus?.('INITIAL');
    };
  }, [ hash, id, setStatus ]);

  if (status !== 'MODAL_OPENED') {
    return null;
  }

  return (
    <DialogRoot
      open={ status === 'MODAL_OPENED' }
      onOpenChange={ handleModalClose }
      size={{ lgDown: 'full', lg: 'sm' }}
      trapFocus={ false }
      preventScroll={ false }
      modal={ false }
      closeOnInteractOutside={ false }
    >
      <DialogContent>
        <DialogHeader fontWeight="500" textStyle="h3" mb={ 4 }>Sending request</DialogHeader>
        <DialogBody mb={ 0 } minH="78px">
          { config.services.reCaptchaV2.siteKey ? (
            <>
              <Center h="80px">
                <Spinner size="lg"/>
              </Center>
              <ReCaptcha { ...recaptcha } hideWarning/>
            </>
          ) : (
            <Alert status="error">
              Metadata refresh is not available at the moment since reCaptcha is not configured for this application.
              Please contact the service maintainer to make necessary changes in the service configuration.
            </Alert>
          ) }
        </DialogBody>
      </DialogContent>
    </DialogRoot>
  );
};

export default React.memo(TokenInstanceMetadataFetcher);
