// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import TokenSocialLinks from './TokenSocialLinks';

vi.mock('@chakra-ui/react', () => ({ [String('Flex')]: ({ children }: { children?: React.ReactNode }) => <div>{ children }</div> }));
vi.mock('toolkit/chakra/link', () => ({
  [String('Link')]: ({ href, 'aria-label': label }: { href?: string; 'aria-label'?: string }) => <a href={ href } aria-label={ label }/>,
}));
vi.mock('toolkit/chakra/tooltip', () => ({ [String('Tooltip')]: ({ children }: { children?: React.ReactNode }) => children }));
vi.mock('ui/shared/IconSvg', () => ({ 'default': () => null }));

describe('TokenSocialLinks', () => {
  afterEach(cleanup);

  it.each([
    [ 'youtube', 'YouTube' ],
    [ 'instagram', 'Instagram' ],
  ])('shows the %s link', (key, label) => {
    render(<TokenSocialLinks socials={{ [key]: 'https://social.example/token' }}/>);

    expect(screen.getByRole('link', { name: label }).getAttribute('href')).toBe('https://social.example/token');
  });
});
