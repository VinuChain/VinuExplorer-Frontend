import React from 'react';

import type { PublicTagApplicationRow } from 'types/api/publicTagSubmissions';

import * as appConfig from 'configs/app';
import buildUrl from 'lib/api/buildUrl';
import { expectFocusRing } from 'playwright/helpers/focusRing';
import { test, expect } from 'playwright/lib';
import { PUBLIC_TAG_APPLICATION_ROW } from 'stubs/publicTagSubmissions';
import { generateListStub } from 'stubs/utils';

import PublicTagApplicationsList from './PublicTagApplicationsList';

const chainId = appConfig.default.chain.id;

const pathParams = { pathParams: { chainId } };

test('empty state', async({ render, mockApiResponse }) => {
  await mockApiResponse(
    'admin:public_tag_applications_list',
    generateListStub<'admin:public_tag_applications_list'>(PUBLIC_TAG_APPLICATION_ROW, 0, { next_page_params: null }),
    pathParams,
  );

  const component = await render(<PublicTagApplicationsList/>);
  await expect(component.getByText(/No requests yet/i)).toBeVisible();
});

test('four-status mixed list', async({ render, mockApiResponse }) => {
  const items: Array<PublicTagApplicationRow> = [
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 1, status: 'pending' },
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 2, status: 'processing' },
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 3, status: 'approved' },
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 4, status: 'rejected', reject_reason: null },
  ];

  await mockApiResponse(
    'admin:public_tag_applications_list',
    { items, next_page_params: null },
    pathParams,
  );

  const component = await render(<PublicTagApplicationsList/>);
  // 'Approved' and 'Rejected' only exist in real data rows, not placeholder skeletons
  await expect(component.getByText('Approved').first()).toBeVisible();
  await expect(component.getByText('Rejected').first()).toBeVisible();
  await expect(component.getByText('Applying').first()).toBeVisible();
  // 'Pending review' appears in both placeholders and real row; real row also exists
  await expect(component.getByText('Pending review')).not.toHaveCount(0);
});

test('update and processing requests cannot be edited +@dark-mode', async({ render, mockApiResponse, page }) => {
  const items: Array<PublicTagApplicationRow> = [
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 1, status: 'pending', submission_type: 'update', tag_type: null },
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 2, status: 'processing', submission_type: 'create' },
  ];

  await mockApiResponse(
    'admin:public_tag_applications_list',
    { items, next_page_params: null },
    pathParams,
  );

  const component = await render(<PublicTagApplicationsList/>);
  await expect(component.locator('span:visible').filter({ hasText: /^Name tag update$/ }).first()).toBeVisible();
  await expect(component.getByText('Applying').first()).toBeVisible();
  await expect(component.getByRole('button', { name: 'Edit' })).toHaveCount(0);

  const processingBadge = component.locator('[aria-label="Applying: approved changes are being applied"]:visible');
  await processingBadge.press('Shift+Tab');
  await expect(processingBadge).not.toBeFocused();
  await page.keyboard.press('Tab');
  await expect(processingBadge).toBeFocused();
  await expectFocusRing(processingBadge, { inset: true });
});

test('status explanations keep keyboard focus visible in the list +@mobile +@dark-mode', async({ render, mockApiResponse, page }) => {
  const items: Array<PublicTagApplicationRow> = [
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 1, status: 'processing' },
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 2, status: 'rejected', reject_reason: 'Duplicate' },
  ];
  await mockApiResponse('admin:public_tag_applications_list', { items, next_page_params: null }, pathParams);
  const component = await render(<PublicTagApplicationsList/>);

  for (const label of [ 'Applying: approved changes are being applied', 'Rejected: Duplicate' ]) {
    const badge = component.locator(`[aria-label="${ label }"]:visible`);
    await expect(badge).toBeVisible();
    await page.keyboard.press('Shift');
    await badge.focus();
    await expect(badge).toBeFocused();
    await expectFocusRing(badge, { inset: true });
  }
});

test('does not show placeholder values as requests while the list loads +@mobile', async({ render, page }) => {
  const { promise, resolve } = Promise.withResolvers<void>();
  await page.route(buildUrl('admin:public_tag_applications_list', { chainId }), async(route) => {
    await promise;
    await route.fulfill({ json: { items: [ { ...PUBLIC_TAG_APPLICATION_ROW, tag_name: 'Real tag' } ], next_page_params: null } });
  });
  const component = await render(<PublicTagApplicationsList/>);
  const placeholder = component.getByText(PUBLIC_TAG_APPLICATION_ROW.tag_name, { exact: true });
  await expect(placeholder).not.toHaveCount(0);
  await expect(placeholder.filter({ visible: true })).toHaveCount(0);
  await expect(component.getByText('Pending review').filter({ visible: true })).toHaveCount(0);

  resolve();
  await expect(component.getByText('Real tag').filter({ visible: true })).toHaveCount(1);
  await expect(component.getByText('Pending review').filter({ visible: true })).toHaveCount(1);
});

test('partial update preview lists only requested visual changes', async({ render, mockApiResponse }) => {
  const items: Array<PublicTagApplicationRow> = [ {
    ...PUBLIC_TAG_APPLICATION_ROW,
    id: 1,
    submission_type: 'update',
    tag_type: null,
    meta: { tooltipDescription: 'Keep this tooltip' },
  } ];

  await mockApiResponse(
    'admin:public_tag_applications_list',
    { items, next_page_params: null },
    pathParams,
  );

  const component = await render(<PublicTagApplicationsList/>);
  const preview = component.getByLabel('Requested visual changes').first();

  await expect(preview).toContainText('Requested changes for Example Tag');
  await expect(preview).toContainText('Tooltip:');
  await expect(preview).toContainText('Keep this tooltip');
  await expect(preview).not.toContainText('Background color:');
  await expect(preview).not.toContainText('Icon URL:');
});

test('rejected row with reject reason wraps badge in tooltip', async({ render, mockApiResponse }) => {
  const reason = 'Duplicate submission';
  const items: Array<PublicTagApplicationRow> = [
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 1, status: 'rejected', reject_reason: reason },
  ];

  await mockApiResponse(
    'admin:public_tag_applications_list',
    { items, next_page_params: null },
    pathParams,
  );

  const component = await render(<PublicTagApplicationsList/>);
  // the status filter button has the same text, so target the row badge by its label
  const badge = component.locator(`[aria-label="Rejected: ${ reason }"]:visible`).first();
  await expect(badge).toBeVisible();
  // hover the badge to see the reject reason
  await badge.hover();
  await expect(component.page().getByText(reason)).toBeVisible();
});

test('pagination visible when next_page_params is set', async({ render, mockApiResponse }) => {
  await mockApiResponse(
    'admin:public_tag_applications_list',
    generateListStub<'admin:public_tag_applications_list'>(
      PUBLIC_TAG_APPLICATION_ROW,
      5,
      { next_page_params: { items_count: 5, page_number: 1 } },
    ),
    pathParams,
  );

  const component = await render(<PublicTagApplicationsList/>);
  await expect(component.getByRole('button', { name: 'Next page' })).toBeVisible();
});

test('error state renders alert', async({ render, mockApiResponse }) => {
  await mockApiResponse(
    'admin:public_tag_applications_list',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    {} as any,
    { ...pathParams, status: 500 },
  );

  const component = await render(<PublicTagApplicationsList/>);
  // DataListDisplay renders DataFetchAlert on error
  await expect(component.getByText(/Something went wrong/i)).toBeVisible();
});

test('status filter — clicking Approved sends status query param', async({ render, mockApiResponse, page }) => {
  await mockApiResponse(
    'admin:public_tag_applications_list',
    generateListStub<'admin:public_tag_applications_list'>(PUBLIC_TAG_APPLICATION_ROW, 2, { next_page_params: null }),
    pathParams,
  );

  await mockApiResponse(
    'admin:public_tag_applications_list',
    generateListStub<'admin:public_tag_applications_list'>(PUBLIC_TAG_APPLICATION_ROW, 1, { next_page_params: null }),
    { ...pathParams, queryParams: { status: 'approved' } },
  );

  const component = await render(<PublicTagApplicationsList/>);
  // Wait for initial data to load
  await expect(component.getByRole('button', { name: 'Approved' })).toBeVisible();

  const reqPromise = page.waitForRequest(
    (req) => req.url().includes('status=approved'),
    { timeout: 5000 },
  );
  await component.getByRole('button', { name: 'Approved' }).click();
  await reqPromise;
  await expect(component.getByRole('button', { name: 'Approved', pressed: true })).toBeVisible();
  await expect(component.getByRole('button', { name: 'All', pressed: false })).toBeVisible();
});

test('edit modal opens with row tag name pre-filled', async({ render, mockApiResponse, page }) => {
  const items: Array<PublicTagApplicationRow> = [
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 1, status: 'pending', tag_name: 'My Custom Tag' },
  ];

  await mockApiResponse(
    'admin:public_tag_applications_list',
    { items, next_page_params: null },
    pathParams,
  );

  const component = await render(<PublicTagApplicationsList/>);

  // Wait for real data, then click first Edit button
  await expect(component.getByRole('button', { name: 'Edit' }).first()).toBeVisible();
  await component.getByRole('button', { name: 'Edit' }).first().click();

  // Modal renders in a portal; assert via page
  await expect(page.getByText('Edit tag request')).toBeVisible();
  // FormFieldText with floating label uses label not placeholder attribute; assert by input name
  await expect(page.locator('input[name="tag_name"]')).toHaveValue('My Custom Tag');
});

test('edit modal save sends PUT and closes dialog', async({ render, mockApiResponse, page }) => {
  const items: Array<PublicTagApplicationRow> = [
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 1, status: 'pending', tag_name: 'Original Tag' },
  ];

  await mockApiResponse('admin:public_tag_applications_list', { items, next_page_params: null }, pathParams);
  await mockApiResponse('admin:public_tag_application_update', { ...PUBLIC_TAG_APPLICATION_ROW, tag_name: 'Updated Tag' },
    { pathParams: { chainId, id: '1' } });

  const component = await render(<PublicTagApplicationsList/>);
  await expect(component.getByRole('button', { name: 'Edit' }).first()).toBeVisible();
  await component.getByRole('button', { name: 'Edit' }).first().click();
  await expect(page.getByText('Edit tag request')).toBeVisible();

  const tagInput = page.locator('input[name="tag_name"]');
  await tagInput.fill('Updated Tag');

  const putPromise = page.waitForRequest((req) => req.method() === 'PUT', { timeout: 5000 });
  await page.getByRole('button', { name: 'Save' }).click();
  await putPromise;

  await expect(page.getByText('Edit tag request')).toBeHidden();
});

test('edit modal save error renders alert and keeps dialog open', async({ render, mockApiResponse, page }) => {
  const items: Array<PublicTagApplicationRow> = [
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 1, status: 'pending', tag_name: 'Original Tag' },
  ];

  await mockApiResponse('admin:public_tag_applications_list', { items, next_page_params: null }, pathParams);
  await mockApiResponse(
    'admin:public_tag_application_update',
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    { message: 'tag_name: too long' } as any,
    { pathParams: { chainId, id: '1' }, status: 422 },
  );

  const component = await render(<PublicTagApplicationsList/>);
  await expect(component.getByRole('button', { name: 'Edit' }).first()).toBeVisible();
  await component.getByRole('button', { name: 'Edit' }).first().click();
  await expect(page.getByText('Edit tag request')).toBeVisible();

  await page.getByRole('button', { name: 'Save' }).click();

  await expect(page.getByRole('alert')).toHaveText('tag_name: too long');
  await expect(page.getByText('Edit tag request')).toBeVisible();
});

test('edit modal PUT body wraps fields in submission envelope with tagType', async({ render, mockApiResponse, page }) => {
  const items: Array<PublicTagApplicationRow> = [
    { ...PUBLIC_TAG_APPLICATION_ROW, id: 1, status: 'pending', tag_name: 'Original Tag', tag_type: 'name' },
  ];

  await mockApiResponse('admin:public_tag_applications_list', { items, next_page_params: null }, pathParams);
  await mockApiResponse('admin:public_tag_application_update', { ...PUBLIC_TAG_APPLICATION_ROW, tag_name: 'Updated Tag' },
    { pathParams: { chainId, id: '1' } });

  const component = await render(<PublicTagApplicationsList/>);
  await expect(component.getByRole('button', { name: 'Edit' }).first()).toBeVisible();
  await component.getByRole('button', { name: 'Edit' }).first().click();
  await expect(page.getByText('Edit tag request')).toBeVisible();

  const tagInput = page.locator('input[name="tag_name"]');
  await tagInput.fill('Updated Tag');

  const putPromise = page.waitForRequest((req) => req.method() === 'PUT', { timeout: 5000 });
  await page.getByRole('button', { name: 'Save' }).click();
  const putReq = await putPromise;

  const body = putReq.postDataJSON() as { submission: { name: string; tagType: string; description: string } };
  expect(body.submission.name).toBe('Updated Tag');
  expect(body.submission.tagType).toBe('name');
  expect('description' in body.submission).toBe(true);
});

test('clearing filter back to All fires request without status param', async({ render, mockApiResponse, page }) => {
  await mockApiResponse(
    'admin:public_tag_applications_list',
    generateListStub<'admin:public_tag_applications_list'>(PUBLIC_TAG_APPLICATION_ROW, 2, { next_page_params: null }),
    pathParams,
  );
  await mockApiResponse(
    'admin:public_tag_applications_list',
    generateListStub<'admin:public_tag_applications_list'>(PUBLIC_TAG_APPLICATION_ROW, 1, { next_page_params: null }),
    { ...pathParams, queryParams: { status: 'approved' } },
  );

  const component = await render(<PublicTagApplicationsList/>);
  await expect(component.getByRole('button', { name: 'Approved' })).toBeVisible();
  await component.getByRole('button', { name: 'Approved' }).click();

  // Now click All to clear the filter
  const noStatusReqPromise = page.waitForRequest(
    (req) => !req.url().includes('status='),
    { timeout: 5000 },
  );
  await component.getByRole('button', { name: 'All' }).click();
  await noStatusReqPromise;
});
