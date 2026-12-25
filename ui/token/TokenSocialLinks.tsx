import { Flex } from '@chakra-ui/react';
import type { IconName } from 'public/icons/name';
import React from 'react';

import type { TokenSocials } from 'types/api/token';

import { Link } from 'toolkit/chakra/link';
import { Tooltip } from 'toolkit/chakra/tooltip';
import IconSvg from 'ui/shared/IconSvg';

interface Props {
  socials: TokenSocials | null | undefined;
  // Shows smaller icons, and only for the main links.
  isCompact?: boolean;
}

type SocialEntry = {
  key: keyof TokenSocials;
  label: string;
  icon: IconName;
};

const SOCIAL_CONFIG: Array<SocialEntry> = [
  { key: 'website', label: 'Website', icon: 'globe' },
  { key: 'twitter', label: 'X (Twitter)', icon: 'social/twitter_filled' },
  { key: 'telegram', label: 'Telegram', icon: 'social/telegram_filled' },
  { key: 'discord', label: 'Discord', icon: 'social/discord_filled' },
  { key: 'github', label: 'GitHub', icon: 'social/github_filled' },
  { key: 'medium', label: 'Medium', icon: 'social/medium_filled' },
  { key: 'linkedin', label: 'LinkedIn', icon: 'social/linkedin_filled' },
  { key: 'facebook', label: 'Facebook', icon: 'social/facebook_filled' },
  { key: 'reddit', label: 'Reddit', icon: 'social/reddit_filled' },
  { key: 'youtube', label: 'YouTube', icon: 'social/youtube_filled' },
  { key: 'instagram', label: 'Instagram', icon: 'social/instagram_filled' },
  { key: 'coinmarketcap', label: 'CoinMarketCap', icon: 'social/coinmarketcap' },
  { key: 'coingecko', label: 'CoinGecko', icon: 'social/coingecko' },
];

const COMPACT_FIELDS: Array<keyof TokenSocials> = [ 'website', 'twitter', 'telegram', 'coingecko', 'coinmarketcap' ];

const TokenSocialLinks = ({ socials, isCompact }: Props) => {
  if (!socials) {
    return null;
  }

  const items = SOCIAL_CONFIG.filter(({ key }) => Boolean(socials[key]) && (!isCompact || COMPACT_FIELDS.includes(key)));

  if (items.length === 0) {
    return null;
  }

  return (
    <Flex columnGap={ 2 } alignItems="center">
      { items.map(({ key, label, icon }) => {
        return (
          <Tooltip key={ key } content={ label }>
            { /* The tooltip is not an accessible name - it is a sibling popup, not
              * aria-labelledby - so an icon-only link reaches a screen reader as its
              * bare href. Name it explicitly. */ }
            <Link
              external
              href={ socials[key] }
              noIcon
              aria-label={ label }
              display="flex"
              alignItems="center"
              flexShrink={ 0 }
              color="icon.secondary"
              _hover={{ color: 'link.primary' }}
            >
              <IconSvg name={ icon } boxSize={ isCompact ? 4 : 5 }/>
            </Link>
          </Tooltip>
        );
      }) }
    </Flex>
  );
};

export default React.memo(TokenSocialLinks);
