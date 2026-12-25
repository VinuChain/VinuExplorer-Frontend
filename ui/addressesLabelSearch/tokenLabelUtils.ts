import type { TokenInfo } from 'types/api/token';

import { urlValidator } from 'toolkit/components/forms/validators/url';
import { makePrettyLink } from 'toolkit/utils/url';

export function getTokenLabelWebsite(token: TokenInfo) {
  const tagWebsite = token.metadata?.tags.find((tag) => tag.meta?.tagUrl)?.meta?.tagUrl;
  return makePrettyLink([ token.socials?.website, tagWebsite ].find((url) => url && urlValidator(url) === true));
}
