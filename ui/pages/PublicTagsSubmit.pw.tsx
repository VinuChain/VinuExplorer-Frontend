import type { BrowserContext } from '@playwright/test';
import React from 'react';

import type { SubmitRequestBody } from 'ui/publicTags/submit/types';

import config from 'configs/app';
import buildUrl from 'lib/api/buildUrl';
import { publicTagTypes } from 'mocks/metadata/publicTagTypes';
import * as profile from 'mocks/user/profile';
import { contextWithAuth } from 'playwright/fixtures/auth';
import { test as base, expect } from 'playwright/lib';
import { PUBLIC_TAG_APPLICATION_ROW } from 'stubs/publicTagSubmissions';
import { address1, address2 } from 'ui/publicTags/submit/mocks';

import PublicTagsSubmit from './PublicTagsSubmit';

const test = base.extend<{ context: BrowserContext }>({
  context: contextWithAuth,
});

test.setTimeout(30_000);

test('retries only the unsent address after the second challenge closes +@mobile', async({ render, page, mockApiResponse }) => {
  await mockApiResponse('general:user_info', profile.base);
  await mockApiResponse('metadata:public_tag_types', publicTagTypes);
  const submissions: Array<SubmitRequestBody> = [];
  await page.route(buildUrl('admin:public_tag_application', { chainId: config.chain.id }), (route) => {
    submissions.push(route.request().postDataJSON().submission);
    return route.fulfill({ json: PUBLIC_TAG_APPLICATION_ROW });
  });
  await page.evaluate(() => {
    Object.assign(window, { captchaResults: [ 'first', null, 'retry' ] });
  });
  const component = await render(<PublicTagsSubmit/>);
  const address = component.getByLabel(/Smart contract \/ Address/i);
  const tag = component.getByLabel('Tag (max 35 characters)*');
  const source = component.getByLabel(/Where did you discover/i);
  const send = component.getByRole('button', { name: 'Send request' });
  await component.getByText('This is not my address').click();
  await source.fill('Listed by the project');
  await address.fill(address1);
  await component.getByRole('button', { name: 'Add item' }).first().click();
  await address.nth(1).fill(address2);
  await tag.fill('Example label');
  await component.getByLabel(/Tag URL/i).fill('https://example.org');
  await component.getByLabel(/Background \(Hex\)/i).fill('#112233');
  await component.getByLabel(/Text \(Hex\)/i).fill('#ffffff');
  await component.getByLabel(/connection/i).fill('Listed in the official directory');
  await send.click();

  await expect(component.getByText(/captcha was not solved/i)).toBeVisible();
  expect(submissions.map(({ address }) => address)).toEqual([ address1 ]);
  await component.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(address).toHaveCount(1);
  await expect(address).toHaveValue(address2);
  await expect(tag).toHaveValue('Example label');
  await expect(source).toHaveValue('Listed by the project');
  await expect(component.getByLabel(/connection/i)).toHaveValue('Listed in the official directory');
  await send.click();

  await expect(component.getByText(/Success!/)).toBeVisible();
  await expect(send).toHaveCount(0);
  const addNew = component.getByText('Add new tag', { exact: true });
  await addNew.evaluate((button) => button.addEventListener('click', (event) => event.preventDefault(), { once: true }));
  await addNew.click();
  await expect(tag).toHaveValue('');
  await expect(address).toHaveValue('');
  expect(submissions[1]).toEqual({ ...submissions[0], address: address2 });
  expect(submissions).toHaveLength(2);
});

test('does not resend successful pairs when different tags fail for each address', async({ render, mockApiResponse, page }) => {
  await mockApiResponse('general:user_info', profile.base);
  await mockApiResponse('metadata:public_tag_types', publicTagTypes);
  const submissions: Array<[string, string]> = [];
  const status = [ 422, 200, 200, 422, 200, 200 ];
  await page.route(buildUrl('admin:public_tag_application', { chainId: config.chain.id }), (route) => {
    const { address, name } = route.request().postDataJSON().submission;
    submissions.push([ address, name ]);
    return route.fulfill({ status: status[submissions.length - 1], json: { ...PUBLIC_TAG_APPLICATION_ROW, message: 'Check details' } });
  });

  const component = await render(<PublicTagsSubmit/>);
  const address = component.getByLabel(/Smart contract \/ Address/i);
  const tag = component.getByLabel('Tag (max 35 characters)*');
  const add = component.getByRole('button', { name: 'Add item' });
  const send = component.getByRole('button', { name: 'Send request' });
  await component.getByText('This is my personal/project address').click();
  await address.fill(address1);
  await add.first().click();
  await address.nth(1).fill(address2);
  await tag.fill('First');
  await add.last().click();
  await tag.nth(1).fill('Second');
  await component.getByLabel(/connection/i).fill('Official list');
  await send.click();

  await component.getByRole('button', { name: 'Edit', exact: true }).click();
  await expect(tag).toHaveCount(2);
  await tag.first().fill('Corrected');
  await send.click();

  await expect(component.getByText(/Success!/)).toBeVisible();
  await expect(send).toHaveCount(0);
  expect(submissions).toEqual([
    [ address1, 'First' ], [ address1, 'Second' ], [ address2, 'First' ], [ address2, 'Second' ],
    [ address1, 'Corrected' ], [ address2, 'Second' ],
  ]);
});

test('does not send an accepted or unconfirmed tag again by accident', async({ render, mockApiResponse, page }) => {
  await mockApiResponse('general:user_info', profile.base);
  await mockApiResponse('metadata:public_tag_types', publicTagTypes);
  const submissions: Array<string> = [];
  await page.route(buildUrl('admin:public_tag_application', { chainId: config.chain.id }), (route) => {
    submissions.push(route.request().postDataJSON().submission.name);
    return submissions.length === 2 ? route.abort() : route.fulfill({ json: PUBLIC_TAG_APPLICATION_ROW });
  });

  const component = await render(<PublicTagsSubmit/>);
  const tag = component.getByLabel('Tag (max 35 characters)*');
  const add = component.getByRole('button', { name: 'Add item' });
  const send = component.getByRole('button', { name: 'Send request' });
  await component.getByText('This is my personal/project address').click();
  await component.getByLabel(/Smart contract \/ Address/i).fill(address1);
  await tag.fill('First');
  await add.last().click();
  await tag.nth(1).fill('Second');
  await component.getByLabel(/connection/i).fill('Official list');
  await send.click();

  await expect(component.getByText(/could not confirm that this request was saved/)).toBeVisible();
  await expect(component.getByRole('button', { name: 'Edit', exact: true })).toHaveCount(0);
  await component.getByRole('button', { name: 'Send again' }).click();
  await expect(tag).toHaveValue('Second');
  await add.last().click();
  await tag.nth(1).fill('first');
  await send.click();
  await expect(component.getByText(/The tag "first" was already sent/)).toBeVisible();
  expect(submissions).toEqual([ 'First', 'Second' ]);

  await tag.nth(1).fill('Third');
  await send.click();
  await expect(component.getByText(/Success!/)).toBeVisible();
  expect(submissions).toEqual([ 'First', 'Second', 'Second', 'Third' ]);
});
