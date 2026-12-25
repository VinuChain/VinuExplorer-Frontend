import type { Feature } from './types';

import apis from '../apis';
import services from '../services';

const title = 'Public tag submission';

// The metadata service is optional: without it, PublicTagsSubmit uses its static list of tag types.
const config: Feature<{}> = (() => {
  if (services.reCaptchaV2.siteKey && apis.admin) {
    return Object.freeze({
      title,
      isEnabled: true,
    });
  }

  return Object.freeze({
    title,
    isEnabled: false,
  });
})();

export default config;
