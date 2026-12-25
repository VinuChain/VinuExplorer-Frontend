// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import PublicTagApplicationPreview from './PublicTagApplicationPreview';

vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  const Anchor = ({ children, href }: { children?: React.ReactNode; href?: string }) => <a href={ href }>{ children }</a>;
  return { chakra: { span: Block, a: Anchor }, [String('HStack')]: Block, [String('VStack')]: Block };
});
vi.mock('toolkit/chakra/image', () => ({ [String('Image')]: () => null }));
vi.mock('toolkit/chakra/link', () => ({
  [String('Link')]: ({ children, href }: { children?: React.ReactNode; href?: string }) => <a href={ href }>{ children }</a>,
}));
vi.mock('toolkit/chakra/tooltip', () => ({ [String('Tooltip')]: ({ children }: { children?: React.ReactNode }) => children }));

const renderPreview = (tagUrl: string) =>
  render(<PublicTagApplicationPreview item={{ tag_name: 'Tag', meta: { tagUrl }, submission_type: 'create' }}/>);

describe('PublicTagApplicationPreview project URL', () => {
  afterEach(cleanup);

  it('links a web address', () => {
    renderPreview('https://project.example');
    expect(screen.getByRole('link').getAttribute('href')).toBe('https://project.example');
  });

  it.each([ 'mailto:team@project.example', 'project.example' ])('shows %s as text', (tagUrl) => {
    renderPreview(tagUrl);
    expect(screen.getByText(tagUrl)).toBeTruthy();
    expect(screen.queryByRole('link')).toBeNull();
  });
});
