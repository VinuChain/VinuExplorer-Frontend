import type { QueryClient, UseQueryResult } from '@tanstack/react-query';
import { useQuery } from '@tanstack/react-query';

import type { TokenInstance } from 'types/api/token';

import type { StaticRoute } from 'nextjs-routes';
import { route } from 'nextjs-routes';

import config from 'configs/app';
import getErrorObjStatusCode from 'lib/errors/getErrorObjStatusCode';
import { SECOND } from 'toolkit/utils/consts';

import type { MediaType, Size, TransportType } from './utils';
import { getPreliminaryMediaType } from './utils';

const BUSY_STATUS = 503;

interface MediaParams {
  data: TokenInstance;
  size: Size;
  allowedTypes?: Array<MediaType>;
}

interface Params extends MediaParams {
  field: 'animation_url' | 'image_url';
  isEnabled: boolean;
}

interface MediaInfo {
  src: string;
  srcSet?: string;
  mediaType: MediaType;
  transport: TransportType;
}

function getQueryKey({ data, size, allowedTypes }: MediaParams, field: Params['field']) {
  return [ 'nft-media-info', data.id, data[field], size, ...(allowedTypes ? allowedTypes : []) ];
}

// While the results are cached, the image is enough when it has a known type and the last check of the animation ended without one
export function isKnownImageEnough(queryClient: QueryClient, params: MediaParams): boolean {
  const animation = queryClient.getQueryState(getQueryKey(params, 'animation_url'));
  const isAnimationWithoutType = animation?.data === null || animation?.status === 'error';

  return isAnimationWithoutType && Boolean(queryClient.getQueryData(getQueryKey(params, 'image_url')));
}

export default function useNftMediaInfo({ data, size, allowedTypes, field, isEnabled }: Params): UseQueryResult<Array<MediaInfo> | null> {
  const url = data[field];
  const query = useQuery({
    queryKey: getQueryKey({ data, size, allowedTypes }, field),
    queryFn: async({ signal }) => {
      const metadataField = field === 'animation_url' ? 'animation_url' : 'image';
      const mediaType = await getMediaType(data, field, signal);

      if (!mediaType || (allowedTypes ? !allowedTypes.includes(mediaType) : false)) {
        return null;
      }

      const cdnData = getCdnData(data, size, mediaType);
      const ipfsData = getIpfsData(data.metadata?.[metadataField], mediaType);

      return [
        cdnData,
        ipfsData,
        url ? { src: url, mediaType, transport: 'http' as const } : undefined,
      ].filter(Boolean);
    },
    enabled: isEnabled,
    // A known type stays while it is cached. If it was checked again, a failed check would hide media that is already showing.
    staleTime: ({ state }) => state.data ? Infinity : 0,
    // Only a busy server gets here. Every NFT of a page waits for a different time, so that they do not all ask again at once.
    retryDelay: (failureCount) => (2 ** (failureCount + 1) + 2 * Math.random()) * SECOND,
    // With the function from the default options, a failed query would not load again when the full-screen view opens again
    throwOnError: false,
  });

  return query;
}

async function getMediaType(data: TokenInstance, field: Params['field'], signal: AbortSignal): Promise<MediaType | undefined> {
  const url = data[field];

  if (!url) {
    return;
  }

  // If the media_url is the same as the url, we can use the media_type field to determine the media type.
  if (url === data.media_url) {
    const mediaType = castMimeTypeToMediaType(data.media_type || undefined);
    if (mediaType) {
      return mediaType;
    }
  }

  // Media can be an image, video, or HTML page.
  // We pre-fetch the resources to determine their content type.
  // We must do this via Node.js due to strict CSP for connect-src.
  // To avoid overloading our server, we first check the file URL extension.
  // If it is valid, we will trust it and display the corresponding media component.

  const preliminaryType = getPreliminaryMediaType(url);

  if (preliminaryType) {
    return preliminaryType;
  }

  try {
    const mediaTypeResourceUrl = route({ pathname: '/node-api/media-type' as StaticRoute<'/api/media-type'>['pathname'], query: { url } });
    const response = await fetch(mediaTypeResourceUrl, { signal });

    if (response.status === BUSY_STATUS) {
      throw Object.assign(new Error('The media type check is busy'), { status: BUSY_STATUS });
    }

    const payload = await response.json() as { type: MediaType | undefined };

    return payload.type;
  } catch (error) {
    // Neither a cancelled check nor a busy server says anything about the media, so the query must not keep them as "no type"
    if (signal.aborted || getErrorObjStatusCode(error) === BUSY_STATUS) {
      throw error;
    }

    return;
  }
}

function castMimeTypeToMediaType(mimeType: string | undefined): MediaType | undefined {
  if (!mimeType) {
    return;
  }

  if (mimeType.startsWith('image/')) {
    return 'image';
  }

  if (mimeType.startsWith('video/')) {
    return 'video';
  }
}

function getCdnData(data: TokenInstance, size: Size, mediaType: MediaType): MediaInfo | undefined {
  // CDN is only used for images
  if (mediaType !== 'image') {
    return;
  }

  if (!data.thumbnails) {
    return;
  }

  switch (size) {
    case 'sm': {
      return {
        src: data.thumbnails['60x60'] || data.thumbnails['250x250'] || data.thumbnails['500x500'] || data.thumbnails['original'],
        // the smallest thumbnail is already greater than sm size by two times
        // so there is no need to pass srcSet
        srcSet: undefined,
        mediaType: 'image',
        transport: 'http',
      };
    }
    case 'md': {
      const srcSet = data.thumbnails['250x250'] && data.thumbnails['500x500'] ? `${ data.thumbnails['500x500'] } 2x` : undefined;
      const src = (srcSet ? data.thumbnails['250x250'] : undefined) || data.thumbnails['500x500'] || data.thumbnails.original;

      return {
        src,
        srcSet,
        mediaType: 'image',
        transport: 'http',
      };
    }
    default: {
      if (data.thumbnails.original) {
        return {
          src: data.thumbnails.original,
          mediaType: 'image',
          transport: 'http',
        };
      }
    }
  }
}

function getIpfsData(url: unknown, mediaType: MediaType): MediaInfo | undefined {
  if (!config.UI.views.nft.verifiedFetch.isEnabled) {
    return;
  }

  // Currently we only load images via IPFS
  if (mediaType !== 'image') {
    return;
  }

  if (typeof url !== 'string') {
    return;
  }

  if (!url.includes('ipfs')) {
    return;
  }

  return {
    src: url,
    mediaType,
    transport: 'ipfs',
  };
}
