import { Box } from '@chakra-ui/react';
import { useQueryClient } from '@tanstack/react-query';
import React, { useCallback, useState } from 'react';
import { FormProvider, useForm } from 'react-hook-form';

import type { PublicTagApplicationRow } from 'types/api/publicTagSubmissions';

import appConfig from 'configs/app';
import useApiFetch from 'lib/api/useApiFetch';
import getErrorMessage from 'lib/errors/getErrorMessage';
import { Alert } from 'toolkit/chakra/alert';
import { Button } from 'toolkit/chakra/button';
import { DialogBody, DialogCloseTrigger, DialogContent, DialogFooter, DialogHeader, DialogRoot } from 'toolkit/chakra/dialog';
import { FormFieldText } from 'toolkit/components/forms/fields/FormFieldText';
import getServerMessage from 'ui/publicTags/getServerMessage';

interface Props {
  item: PublicTagApplicationRow;
  // The request is no longer waiting for review, so the server would reject changes.
  isLocked: boolean;
  open: boolean;
  onOpenChange: ({ open }: { open: boolean }) => void;
}

interface EditFormFields {
  tag_name: string;
  description: string;
}

const PublicTagApplicationEditModal = ({ item, isLocked, open, onOpenChange }: Props) => {
  const apiFetch = useApiFetch();
  const queryClient = useQueryClient();
  const [ error, setError ] = useState<string | null>(null);

  const formApi = useForm<EditFormFields>({
    defaultValues: {
      tag_name: item.tag_name,
      description: item.description ?? '',
    },
  });

  const handleClose = useCallback(() => {
    onOpenChange({ open: false });
  }, [ onOpenChange ]);

  const onSubmit = useCallback(async(data: EditFormFields) => {
    if (isLocked) {
      return;
    }

    const refreshList = () => queryClient.invalidateQueries({
      predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[0] === 'admin:public_tag_applications_list',
    });

    setError(null);
    try {
      await apiFetch('admin:public_tag_application_update', {
        pathParams: { chainId: appConfig.chain.id, id: String(item.id) },
        fetchParams: {
          method: 'PUT',
          body: {
            submission: {
              name: data.tag_name,
              ...(item.tag_type ? { tagType: item.tag_type } : {}),
              description: data.description,
            },
          } as unknown as Record<string, unknown>,
        },
      });
      await refreshList();
      onOpenChange({ open: false });
    } catch (err: unknown) {
      setError(getServerMessage(err) ?? getErrorMessage(err) ?? 'Failed to update tag request.');
      // The save may have failed because the status changed.
      refreshList().catch(() => {});
    }
  }, [ apiFetch, isLocked, item.id, item.tag_type, onOpenChange, queryClient ]);

  return (
    <DialogRoot open={ open } onOpenChange={ onOpenChange } size={{ lgDown: 'full', lg: 'md' }}>
      <DialogContent>
        <DialogHeader>Edit tag request</DialogHeader>
        <DialogCloseTrigger/>
        <FormProvider { ...formApi }>
          <form onSubmit={ formApi.handleSubmit(onSubmit) }>
            <DialogBody>
              { isLocked && (
                <Alert status="warning" mb={ 3 }>
                  This request is no longer waiting for review, so it cannot be edited.
                </Alert>
              ) }
              { error && (
                <Box role="alert" aria-live="assertive" color="red.500" mb={ 2 }>
                  { error }
                </Box>
              ) }
              <FormFieldText<EditFormFields>
                name="tag_name"
                placeholder="Tag name"
                required
              />
              <FormFieldText<EditFormFields>
                name="description"
                placeholder="Description"
                asComponent="Textarea"
                size="2xl"
              />
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={ handleClose }>Cancel</Button>
              <Button
                type="submit"
                disabled={ isLocked }
                loading={ formApi.formState.isSubmitting }
                loadingText="Saving"
              >
                Save
              </Button>
            </DialogFooter>
          </form>
        </FormProvider>
      </DialogContent>
    </DialogRoot>
  );
};

export default React.memo(PublicTagApplicationEditModal);
