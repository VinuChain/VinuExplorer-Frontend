import type { NextApiRequest, NextApiResponse } from 'next';

import headPublicUrl from 'nextjs/utils/headPublicUrl';
import { httpLogger } from 'nextjs/utils/logger';

import metrics from 'lib/monitoring/metrics';
import getQueryParamString from 'lib/router/getQueryParamString';
import { SECOND } from 'toolkit/utils/consts';

const DEADLINE = 10 * SECOND;

export default async function mediaTypeHandler(req: NextApiRequest, res: NextApiResponse) {
  const url = getQueryParamString(req.query.url);

  try {
    const end = metrics?.apiRequestDuration.startTimer();
    const response = await headPublicUrl(url, AbortSignal.timeout(DEADLINE));
    const duration = end?.({ route: '/media-type', code: response.status });

    if (response.status !== 200) {
      throw new Error(`Unexpected status ${ response.status }`);
    }

    const contentType = response.headers.get('content-type');
    const mediaType = (() => {
      if (contentType?.startsWith('video')) {
        return 'video';
      }

      if (contentType?.startsWith('image')) {
        return 'image';
      }

      if (contentType?.startsWith('text/html')) {
        return 'html';
      }
    })();
    httpLogger.logger.info({ message: 'API fetch', url, code: response.status, duration });

    res.status(200).json({ type: mediaType });
  } catch (error) {
    // Anyone can make this fail, so it stays out of the log at the default level
    httpLogger.logger.debug({ message: 'Media type check failed', url, err: error });
    res.status(200).json({ type: undefined });
  }
}
