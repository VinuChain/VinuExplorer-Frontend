import type { NextApiRequest, NextApiResponse } from 'next';

import createLimiter, { BusyError } from 'nextjs/utils/createLimiter';
import headPublicUrl, { CHECK_HEADER } from 'nextjs/utils/headPublicUrl';
import { httpLogger } from 'nextjs/utils/logger';

import metrics from 'lib/monitoring/metrics';
import getQueryParamString from 'lib/router/getQueryParamString';
import { SECOND } from 'toolkit/utils/consts';

const DEADLINE = 10 * SECOND;

// An inventory page has at most 50 NFTs. Each starts one check at a time, once it is on screen, and only if neither the API
// nor the file extension gives its type. So a full page needs 50 checks at once at most, and the cap has room for two of them.
const MAX_CHECKS = 100;
const MAX_WAIT = 3 * SECOND;

const runLimited = createLimiter({ max: MAX_CHECKS, maxWait: MAX_WAIT });

// The host picks its status, so the metric keeps only the usual ones apart
const COUNTED_STATUSES = [ 200, 404 ];

function getMediaType(contentType: string | null) {
  if (contentType?.startsWith('video')) {
    return 'video';
  }

  if (contentType?.startsWith('image')) {
    return 'image';
  }

  if (contentType?.startsWith('text/html')) {
    return 'html';
  }
}

async function checkMediaType(url: string, res: NextApiResponse) {
  const end = metrics?.apiRequestDuration.startTimer();

  // One deadline for the wait, the name lookups and all redirects. The check also stops when the visitor leaves.
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEADLINE);
  let hasVisitorLeft = false;
  const handleClose = () => {
    hasVisitorLeft = true;
    controller.abort();
  };
  res.on('close', handleClose);

  // Anyone can make a check fail, so failures stay out of the log at the default level. The metric counts them.
  try {
    const response = await runLimited(() => headPublicUrl(url, controller.signal), controller.signal);
    const duration = end?.({ route: '/media-type', code: COUNTED_STATUSES.includes(response.status) ? response.status : 'other' });

    if (response.status !== 200) {
      httpLogger.logger.debug({ message: 'Media type check failed', url, code: response.status, duration });
      return;
    }

    httpLogger.logger.info({ message: 'API fetch', url, code: response.status, duration });
    return getMediaType(response.headers.get('content-type'));
  } catch (error) {
    const code = (() => {
      if (error instanceof BusyError) {
        return 503;
      }

      if (hasVisitorLeft) {
        // what nginx uses when a client closes its request
        return 499;
      }

      return controller.signal.aborted ? 504 : 500;
    })();
    const duration = end?.({ route: '/media-type', code });
    httpLogger.logger.debug({ message: 'Media type check failed', url, code, duration, err: error });
  } finally {
    clearTimeout(timeout);
    res.off('close', handleClose);
  }
}

export default async function mediaTypeHandler(req: NextApiRequest, res: NextApiResponse) {
  // the request comes from this route itself, when the URL leads back to it
  const isOwnRequest = CHECK_HEADER in req.headers;

  res.status(200).json({ type: isOwnRequest ? undefined : await checkMediaType(getQueryParamString(req.query.url), res) });
}
