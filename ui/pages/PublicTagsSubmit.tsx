import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/router';
import React from 'react';

import type { TabItemRegular } from 'toolkit/components/AdaptiveTabs/types';
import type { PublicTagType } from 'types/api/addressMetadata';
import type { FormSubmitResult, FormSubmitResultItemGrouped, SubmitRequestBody } from 'ui/publicTags/submit/types';

import appConfig from 'configs/app';
import useApiQuery from 'lib/api/useApiQuery';
import { ContentLoader } from 'toolkit/components/loaders/ContentLoader';
import RoutedTabs from 'toolkit/components/RoutedTabs/RoutedTabs';
import PublicTagApplicationsList from 'ui/publicTags/list/PublicTagApplicationsList';
import PublicTagsSubmitForm from 'ui/publicTags/submit/PublicTagsSubmitForm';
import PublicTagsSubmitResult from 'ui/publicTags/submit/PublicTagsSubmitResult';
import { getPublicTagFormKey, isUpdateMode } from 'ui/publicTags/submit/utils';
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

  const router = useRouter();
  const queryClient = useQueryClient();
  const profileQuery = useProfileQuery();
  useRedirectForInvalidAuthToken();
  const updateMode = isUpdateMode(router.query);
  const formKey = getPublicTagFormKey(router.query);
  const pageTitle = updateMode ? 'Request a name tag update' : 'Request a public tag/label';
  const previousFormKey = React.useRef(formKey);

  React.useEffect(() => {
    if (previousFormKey.current === formKey) {
      return;
    }

    previousFormKey.current = formKey;
    setSubmitResult(undefined);
    setRetrySubmissions(undefined);
  }, [ formKey ]);

  const configQuery = useApiQuery('metadata:public_tag_types', {
    queryOptions: {
      enabled: !profileQuery.isLoading && appConfig.features.addressMetadata.isEnabled,
    },
  });

  const handleFormSubmitResult = React.useCallback(async(result: FormSubmitResult) => {
    const failedUpdate = result.find((item) =>
      item.status === 'error' && item.payload.submissionType === 'update',
    );
    setRetrySubmissions(failedUpdate ? [ failedUpdate.payload ] : undefined);
    setSubmitResult(result);

    if (result.every((r) => r.status === 'ok')) {
      try {
        await queryClient.invalidateQueries({
          predicate: (q) => Array.isArray(q.queryKey) && q.queryKey[0] === 'admin:public_tag_applications_list',
        });
      } catch { /* non-fatal — list query refetches on tab mount anyway */ }
      // Keep the receipt if the redirect fails so the user doesn't resubmit accepted requests.
      const navigated = await router.push(
        { pathname: '/public-tags/submit', query: { tab: 'my-requests' } },
        undefined,
        { shallow: true },
      ).catch(() => false);
      if (navigated) {
        setSubmitResult(undefined);
      }
    }
  }, [ queryClient, router ]);

  const handleTabsValueChange = React.useCallback(({ value }: { value: string }) => {
    if (value === 'submit-tag') {
      setSubmitResult(undefined);
    }
  }, []);

  const handleAddNewTagClick = React.useCallback(() => {
    setRetrySubmissions(undefined);
    handleTabsValueChange({ value: 'submit-tag' });
  }, [ handleTabsValueChange ]);

  const handleEditFailedSubmission = React.useCallback((group?: FormSubmitResultItemGrouped) => {
    const failures = submitResult?.filter((item) => item.status === 'error' &&
      (!group || (item.error === group.error && group.addresses.includes(item.payload.address))),
    );
    setRetrySubmissions(failures?.map(({ payload }) => payload));
    setSubmitResult(undefined);
  }, [ submitResult ]);

  const tagTypes = configQuery.data?.tagTypes ?? DEFAULT_TAG_TYPES;

  const tabs: Array<TabItemRegular> = React.useMemo(() => [
    {
      id: 'submit-tag',
      title: updateMode ? 'Update name tag' : 'Submit new tag',
      component: submitResult ? (
        <PublicTagsSubmitResult
          data={ submitResult }
          onAddNewTagClick={ handleAddNewTagClick }
          onEditClick={ handleEditFailedSubmission }
        />
      ) : (
        <PublicTagsSubmitForm
          key={ formKey }
          config={{ tagTypes }}
          onSubmitResult={ handleFormSubmitResult }
          retrySubmissions={ retrySubmissions }
          userInfo={ profileQuery.data }
        />
      ),
    },
    {
      id: 'my-requests',
      title: 'My requests',
      component: <PublicTagApplicationsList/>,
    },
  ], [
    submitResult,
    handleAddNewTagClick,
    handleEditFailedSubmission,
    tagTypes,
    handleFormSubmitResult,
    formKey,
    profileQuery.data,
    retrySubmissions,
    updateMode,
  ]);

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
