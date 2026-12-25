import type { Page } from '@playwright/test';

// Keeps tests from loading token icons over the network.
export default function mockMissingTokenIcons(page: Page) {
  return page.route('https://raw.githubusercontent.com/VinuChain/vinuchain-lists/main/tokens/**', (route) => route.fulfill({ status: 404, body: '' }));
}
