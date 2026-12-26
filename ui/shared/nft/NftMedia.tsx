import type { HTMLChakraProps } from '@chakra-ui/react';
import { AspectRatio, Box } from '@chakra-ui/react';
import { useQueryClient } from '@tanstack/react-query';
import React from 'react';
import { useInView } from 'react-intersection-observer';

import type { TokenInstance } from 'types/api/token';

import { Skeleton } from 'toolkit/chakra/skeleton';
import { useDisclosure } from 'toolkit/hooks/useDisclosure';
import { useMetadataUpdateContext } from 'ui/tokenInstance/contexts/metadataUpdate';

import NftFallback from './NftFallback';
import NftHtml from './NftHtml';
import NftImage from './NftImage';
import NftMediaFullscreenModal from './NftMediaFullscreenModal';
import NftVideo from './NftVideo';
import useNftMediaInfo, { isKnownImageEnough } from './useNftMediaInfo';
import type { MediaType, Size } from './utils';
import { mediaStyleProps } from './utils';

interface Props extends Omit<HTMLChakraProps<'div'>, 'size'> {
  data: TokenInstance;
  size?: Size;
  allowedTypes?: Array<MediaType>;
  isLoading?: boolean;
  withFullscreen?: boolean;
  autoplayVideo?: boolean;
  fallback?: React.ReactNode;
}

interface ContentProps extends Props {
  onRetry: () => void;
}

// waiting: not decided yet, so no check may start
// skipped: a known image is enough
// last: the file of that image did not load, so only the animation is left
type AnimationCheck = 'waiting' | 'started' | 'skipped' | 'last';

const NftMediaContent = ({ onRetry, data, size = 'original', allowedTypes, isLoading, withFullscreen, autoplayVideo, fallback, ...rest }: ContentProps) => {
  const [ isMediaLoading, setIsMediaLoading ] = React.useState(true);
  const [ isMediaLoadingError, setIsMediaLoadingError ] = React.useState(false);
  const [ mediaInfoIndex, setMediaInfoIndex ] = React.useState(0);
  const [ mediaInfoField, setMediaInfoField ] = React.useState<'animation_url' | 'image_url'>('animation_url');
  const [ animationCheck, setAnimationCheck ] = React.useState<AnimationCheck>('waiting');

  const queryClient = useQueryClient();

  const { ref, inView } = useInView({ triggerOnce: true });

  // Decided while rendering, because an effect would come after the query has sent its request
  if (animationCheck === 'waiting' && mediaInfoField === 'animation_url' && !isLoading) {
    if (isKnownImageEnough(queryClient, { data, size, allowedTypes })) {
      setAnimationCheck('skipped');
      setMediaInfoField('image_url');
    } else if (inView) {
      setAnimationCheck('started');
    }
  }

  const isEnabled = !isLoading && inView && (mediaInfoField === 'image_url' || animationCheck !== 'waiting');
  const mediaUrl = data[mediaInfoField];
  const mediaInfoQuery = useNftMediaInfo({ data, size, allowedTypes, field: mediaInfoField, isEnabled });
  const canTryImage = mediaInfoField === 'animation_url' && animationCheck !== 'last';
  const canRetryAnimation = animationCheck === 'skipped' && Boolean(data.animation_url);

  React.useEffect(() => {
    // The query can hold the result of an earlier visit, or of another card for an NFT with the same id. That one is enough
    // when there is no URL to check.
    const isKnown = !isLoading && mediaInfoQuery.data === null && !mediaUrl;
    // Any other result without a type only counts when no new check is running or paused
    const isChecked = isEnabled && !mediaInfoQuery.isPending && mediaInfoQuery.fetchStatus === 'idle' && !mediaInfoQuery.data;

    if (isKnown || isChecked) {
      if (canTryImage) {
        setMediaInfoField('image_url');
      } else {
        setIsMediaLoadingError(true);
        setIsMediaLoading(false);
      }
    }
  }, [
    isLoading, isEnabled, mediaInfoQuery.isPending, mediaInfoQuery.fetchStatus, mediaInfoQuery.data,
    canTryImage, mediaUrl,
  ]);

  const handleMediaLoaded = React.useCallback(() => {
    setIsMediaLoading(false);
  }, []);

  const handleMediaLoadError = React.useCallback(() => {
    if (mediaInfoQuery.data) {
      // A poster may already have hidden the skeleton before the video failed.
      setIsMediaLoading(true);
      if (mediaInfoIndex < mediaInfoQuery.data.length - 1) {
        setMediaInfoIndex(mediaInfoIndex + 1);
        return;
      } else if (canTryImage) {
        setMediaInfoField('image_url');
        setMediaInfoIndex(0);
        return;
      } else if (canRetryAnimation) {
        setAnimationCheck('last');
        setMediaInfoField('animation_url');
        setMediaInfoIndex(0);
        return;
      }
    }

    setIsMediaLoading(false);
    setIsMediaLoadingError(true);
  }, [ canTryImage, canRetryAnimation, mediaInfoIndex, mediaInfoQuery.data ]);

  // After a metadata refresh, the media behind a placeholder gets one more chance. Media that is on the page stays as it is.
  const { refreshCount } = useMetadataUpdateContext() || {};
  const handledRefreshCount = React.useRef(refreshCount);

  React.useEffect(() => {
    if (handledRefreshCount.current === refreshCount) {
      return;
    }

    handledRefreshCount.current = refreshCount;
    if (isMediaLoadingError) {
      onRetry();
    }
  }, [ refreshCount, isMediaLoadingError, onRetry ]);

  const { open, onOpen, onOpenChange } = useDisclosure();

  const content = (() => {
    if (isLoading) {
      return null;
    }

    if (isMediaLoadingError) {
      const styleProps = withFullscreen ? {} : mediaStyleProps;
      return fallback ?? <NftFallback { ...styleProps }/>;
    }

    const mediaInfo = mediaInfoQuery.data?.[mediaInfoIndex];
    const props = {
      onLoad: handleMediaLoaded,
      onError: handleMediaLoadError,
      ...(withFullscreen ? { onClick: onOpen } : {}),
      ...(size !== 'sm' ? mediaStyleProps : {}),
    };

    switch (mediaInfo?.mediaType) {
      case 'video': {
        return <NftVideo { ...props } src={ mediaInfo.src } transport={ mediaInfo.transport } autoPlay={ autoplayVideo } instance={ data }/>;
      }
      case 'html':
        return <NftHtml { ...props } src={ mediaInfo.src } transport={ mediaInfo.transport }/>;
      case 'image': {
        return <NftImage { ...props } src={ mediaInfo.src } srcSet={ mediaInfo.srcSet } transport={ mediaInfo.transport }/>;
      }
      default:
        return null;
    }
  })();

  return (
    <>
      <AspectRatio
        ref={ ref }
        ratio={ 1 / 1 }
        overflow="hidden"
        borderRadius="md"
        isolation="isolate"
        { ...rest }
      >
        <>
          <Box
            css={{
              '& > img, & > video': {
                objectFit: 'contain',
              },
            }}
          >
            { content }
          </Box>
          { isMediaLoading && <Skeleton loading position="absolute" left={ 0 } top={ 0 } w="100%" h="100%" zIndex="1"/> }
        </>
      </AspectRatio>
      { open && (
        <NftMediaFullscreenModal open={ open } onOpenChange={ onOpenChange } data={ data } allowedTypes={ allowedTypes } field={ mediaInfoField }/>
      ) }
    </>
  );
};

// The state belongs to the media of one NFT, so it starts again for another NFT, when the NFT gets other media, or for a retry
const NftMedia = (props: Props) => {
  const [ retryCount, setRetryCount ] = React.useState(0);
  const handleRetry = React.useCallback(() => setRetryCount((prev) => prev + 1), []);

  return (
    <NftMediaContent
      key={ JSON.stringify([ props.data.id, props.data.animation_url, props.data.image_url, retryCount ]) }
      { ...props }
      onRetry={ handleRetry }
    />
  );
};

export default React.memo(NftMedia);
