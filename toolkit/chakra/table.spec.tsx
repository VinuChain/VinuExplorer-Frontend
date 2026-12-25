// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

import { afterEach, describe, expect, it, vi } from 'vitest';

import { TableColumnHeaderSortable } from './table';

vi.mock('@chakra-ui/react', () => {
  const Block = ({ children }: { children?: React.ReactNode }) => <div>{ children }</div>;
  const ColumnHeader = ({ children, 'aria-sort': ariaSort }: React.ThHTMLAttributes<HTMLTableCellElement>) =>
    <div role="columnheader" aria-sort={ ariaSort }>{ children }</div>;
  return {
    [String('Table')]: { Root: Block, Body: Block, Header: Block, Row: Block, Cell: Block, ColumnHeader },
    [String('Link')]: ({ children }: { children?: React.ReactNode }) => children,
    [String('Icon')]: () => null,
  };
});
vi.mock('icons/arrows/east.svg', () => ({ 'default': () => null }));

const renderHeader = (sortValue: string, disabled?: boolean) => {
  const onSortToggle = vi.fn();
  render(
    <TableColumnHeaderSortable sortField="balance" sortValue={ sortValue } onSortToggle={ onSortToggle } disabled={ disabled }>
      Balance
    </TableColumnHeaderSortable>,
  );
  return onSortToggle;
};
const getSortState = () => screen.getByRole('columnheader').getAttribute('aria-sort');

describe('TableColumnHeaderSortable', () => {
  afterEach(cleanup);

  it.each([
    [ 'balance-asc', 'ascending' ],
    [ 'balance-desc', 'descending' ],
    [ 'fee-asc', null ],
    [ 'default', null ],
  ])('announces the sort direction for "%s"', (sortValue, expected) => {
    renderHeader(sortValue);
    expect(getSortState()).toBe(expected);
  });

  it('sorts from a native button, which also handles the keyboard', () => {
    const onSortToggle = renderHeader('default');
    const button = screen.getByRole('button', { name: 'Balance' });
    expect(button.tagName).toBe('BUTTON');

    fireEvent.click(button);
    expect(onSortToggle).toHaveBeenCalledWith('balance');
  });

  it('does not sort while it is disabled', () => {
    const onSortToggle = renderHeader('default', true);
    const button = screen.getByRole('button');
    fireEvent.click(button);
    expect(onSortToggle).not.toHaveBeenCalled();
    expect(button.getAttribute('aria-disabled')).toBe('true');
  });

  it('keeps the keyboard focus while it is disabled', () => {
    renderHeader('default', true);
    const button = screen.getByRole('button');
    button.focus();
    expect(document.activeElement).toBe(button);
  });
});
