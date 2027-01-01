import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import React from 'react';

import type { TabItemRegular } from 'toolkit/components/AdaptiveTabs/types';
import type { PublicTagType } from 'types/api/addressMetadata';
import type { FormSubmitResult, FormSubmitResultItem, FormSubmitResultItemGrouped, SubmitRequestBody } from 'ui/publicTags/submit/types';

import appConfig from 'configs/app';
import useApiQuery from 'lib/api/useApiQuery';
import { ContentLoader } from 'toolkit/components/loaders/ContentLoader';
import RoutedTabs from 'toolkit/components/RoutedTabs/RoutedTabs';
import PublicTagApplicationsList from 'ui/publicTags/list/PublicTagApplicationsList';
import PublicTagsSubmitForm from 'ui/publicTags/submit/PublicTagsSubmitForm';
import PublicTagsSubmitResult from 'ui/publicTags/submit/PublicTagsSubmitResult';
import { getPublicTagFormKey, isUpdateMode, mergeSubmitResult } from 'ui/publicTags/submit/utils';
import AccountPageDescription from 'ui/shared/AccountPageDescription';
import PageTitle from 'ui/shared/Page/PageTitle';
import useProfileQuery from 'ui/snippets/auth/useProfileQuery';
import useRedirectForInvalidAuthToken from 'ui/snippets/auth/useRedirectForInvalidAuthToken';

// Fallback tag types when the metadata service is not configured.
//
// Keep in lockstep with vinuexplorer-backend
// Explorer.Account.PublicTagSubmission.TagTypes — the metadata service
// may be down or disabled at boot, in which case this fallback is the
// *only* source of allowed tag_types. Missing an entry here silently
// drops the matching curated dropdown option
// (PublicTagsSubmitFieldTagType intersects ALLOWED_CATEGORY_TYPES
// against the resolved tagTypes).
const DEFAULT_TAG_TYPES: Array<PublicTagType> = [
  { id: 'generic', type: 'generic', description: 'General tag' },
  { id: 'protocol', type: 'protocol', description: 'Protocol or dApp tag' },
  { id: 'project', type: 'project', description: 'Project or ecosystem tag' },
  { id: 'smart_contract', type: 'smart_contract', description: 'Smart contract category tag' },
  { id: 'meme', type: 'meme', description: 'Meme token or community project tag' },
  { id: 'stablecoin', type: 'stablecoin', description: 'Stablecoin token tag' },
  { id: 'layer_1', type: 'layer_1', description: 'Layer 1 token tag' },
  { id: 'layer_2', type: 'layer_2', description: 'Layer 2 token tag' },
  { id: 'exchange', type: 'exchange', description: 'Exchange address tag' },
  { id: 'liquidity_pool', type: 'liquidity_pool', description: 'Liquidity pool contract tag' },
  { id: 'defi', type: 'defi', description: 'DeFi protocol address tag' },
  { id: 'burn', type: 'burn', description: 'Burn address tag' },
];

const UPDATE_TARGET_QUERY_PARAMS = [ 'submissionType', 'address', 'tagLabel', 'tagName' ];

const PublicTagsSubmit = () => {
  const [ submitResult, setSubmitResult ] = React.useState<FormSubmitResult>();
  const [ retrySubmissions, setRetrySubmissions ] = React.useState<Array<SubmitRequestBody>>();
  // While the user edits failed requests, this holds the rest: accepted ones, and failures to show again afterwards.
  const [ otherResult, setOtherResult ] = React.useState<FormSubmitResult>();
  // Set when the user leaves the form while its last request is still being answered.
  const [ interruptedFormKey, setInterruptedFormKey ] = React.useState<string>();

  const router = useRouter();
  const queryClient = useQueryClient();
  const profileQuery = useProfileQuery();
  useRedirectForInvalidAuthToken();
  const updateMode = isUpdateMode(router.query);
  const formKey = getPublicTagFormKey(router.query);
  const pageTitle = updateMode ? 'Request a name tag update' : 'Request a public tag/label';
  const currentFormKey = React.useRef<string>(undefined);

  const resetForm = React.useCallback(() => {
    setSubmitResult(undefined);
    setRetrySubmissions(undefined);
    setOtherResult(undefined);
  }, []);

  React.useEffect(() => {
    currentFormKey.current = formKey;
    return () => {
      currentFormKey.current = undefined;
      resetForm();
    };
  }, [ formKey, resetForm ]);

  const configQuery = useApiQuery('metadata:public_tag_types', {
    queryOptions: {
      enabled: !profileQuery.isLoading && appConfig.features.addressMetadata.isEnabled,
    },
  });

  const handleFormSubmitResult = React.useCallback(async(result: FormSubmitResult) => {
    // The user may have left this form, or the page, while the last request was being answered.
    const isCurrentForm = () => currentFormKey.current === formKey;
    const mergedResult = mergeSubmitResult(otherResult ?? [], result);

    setInterruptedFormKey((key) => key === formKey ? undefined : key);
    if (isCurrentForm()) {
      setSubmitResult(mergedResult);
    }

    if (result.some(({ status }) => status !== 'error')) {
      try {
        await queryClient.invalidateQueries({
          predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[0] === 'admin:public_tag_applications_list',
        });
      } catch { /* non-fatal — list query refetches on tab mount anyway */ }
    }

    if (isCurrentForm() && mergedResult.every(({ status }) => status === 'ok')) {
      // Keep the receipt if the redirect fails so the user doesn't resubmit accepted requests.
      const navigated = await router.push(
        { pathname: '/public-tags/submit', query: { tab: 'my-requests' } },
        undefined,
        { shallow: true },
      ).catch(() => false);
      if (navigated) {
        resetForm();
      }
    }
  }, [ formKey, otherResult, queryClient, resetForm, router ]);

  const handleFormInterrupt = React.useCallback(() => {
    setInterruptedFormKey(formKey);
  }, [ formKey ]);

  const handleTabsValueChange = React.useCallback(({ value }: { value: string }) => {
    // Failed requests stay until the user edits them or starts a new tag.
    if (value === 'submit-tag' && submitResult?.every(({ status }) => status === 'ok')) {
      resetForm();
    }
  }, [ resetForm, submitResult ]);

  const handleEditFailedSubmission = React.useCallback((group?: FormSubmitResultItemGrouped) => {
    const isSelected = (item: FormSubmitResultItem) => group ?
      item.status === group.status && item.status !== 'ok' && item.error === group.error && group.addresses.includes(item.payload.address) :
      item.status === 'error';

    setRetrySubmissions(submitResult?.filter(isSelected).map(({ payload }) => payload));
    setOtherResult([
      ...(otherResult ?? []).filter(({ status }) => status === 'ok'),
      ...(submitResult ?? []).filter((item) => !isSelected(item)),
    ]);
    setSubmitResult(undefined);
  }, [ otherResult, submitResult ]);

  const tagTypes = configQuery.data?.tagTypes ?? DEFAULT_TAG_TYPES;

  const submitTabContent = React.useMemo(() => {
    if (interruptedFormKey === formKey) {
      return <ContentLoader/>;
    }

    if (submitResult) {
      return (
        <PublicTagsSubmitResult
          data={ submitResult }
          onAddNewTagClick={ resetForm }
          onEditClick={ handleEditFailedSubmission }
        />
      );
    }

    return (
      <PublicTagsSubmitForm
        key={ formKey }
        config={{ tagTypes }}
        onSubmitResult={ handleFormSubmitResult }
        onInterrupt={ handleFormInterrupt }
        retrySubmissions={ retrySubmissions }
        otherResult={ otherResult }
        userInfo={ profileQuery.data }
      />
    );
  }, [
    formKey,
    handleEditFailedSubmission,
    handleFormInterrupt,
    handleFormSubmitResult,
    interruptedFormKey,
    otherResult,
    profileQuery.data,
    resetForm,
    retrySubmissions,
    submitResult,
    tagTypes,
  ]);

  const tabs: Array<TabItemRegular> = React.useMemo(() => [
    {
      id: 'submit-tag',
      title: updateMode ? 'Update name tag' : 'Submit new tag',
      component: submitTabContent,
    },
    {
      id: 'my-requests',
      title: 'My requests',
      component: <PublicTagApplicationsList/>,
    },
  ], [ submitTabContent, updateMode ]);

  if (router.isReady === false || profileQuery.isLoading || (appConfig.features.addressMetadata.isEnabled && configQuery.isPending)) {
    return (
      <>
        <PageTitle title={ pageTitle }/>
        <ContentLoader/>
      </>
    );
  }

  if (!profileQuery.data) {
    return (
      <>
        <PageTitle title={ pageTitle }/>
        <AccountPageDescription>
          Please sign in to { updateMode ? 'request this name tag update' : 'submit a public tag/label request' } and see your prior submissions.
        </AccountPageDescription>
      </>
    );
  }

  return (
    <>
      <PageTitle title={ pageTitle }/>
      <RoutedTabs
        tabs={ tabs }
        defaultTabId="submit-tag"
        onValueChange={ handleTabsValueChange }
        preservedParams={ updateMode ? UPDATE_TARGET_QUERY_PARAMS : undefined }
      />
    </>
  );
};

export default PublicTagsSubmit;
