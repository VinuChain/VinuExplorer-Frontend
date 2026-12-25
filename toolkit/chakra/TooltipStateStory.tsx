import React from 'react';

import type { TooltipProps } from './tooltip';
import { Tooltip } from './tooltip';

// keeps the triggers clear of the page corner, where a tooltip is drawn for a moment before it gets its position
const STYLE = { paddingTop: '80px' };

// A tap outside asks to close twice, on `touchstart` and on `mousedown`, and the delay merges both into one request.
// It is long, so that they count as one on a slow machine too.
const CLOSE_DELAY = 1_000;

// test story: the caller fixes `open` and only records what the tooltip asks for
export const TooltipFixedOpenStory = ({ open }: { open: boolean }) => {
  const [ requests, setRequests ] = React.useState<Array<boolean>>([]);
  const handleOpenChange = React.useCallback((details: { open: boolean }) => {
    setRequests((prev) => [ ...prev, details.open ]);
  }, []);

  return (
    <div style={ STYLE }>
      <Tooltip content="tip text" open={ open } onOpenChange={ handleOpenChange } closeDelay={ CLOSE_DELAY }>
        <button>trigger</button>
      </Tooltip>
      <div>requests: { requests.join(',') || 'none' }</div>
    </div>
  );
};

interface TooltipDisabledByClickStoryProps extends Pick<TooltipProps, 'defaultOpen' | 'openDelay' | 'disableOnMobile'> {
  // pass `false` when the test needs a tap on the trigger to open the tooltip
  isDisabledByTrigger?: boolean;
  isInitiallyDisabled?: boolean;
}

// test story: a click on the trigger (by default) or on the `disable` button disables the tooltip, another button enables it again
export const TooltipDisabledByClickStory = ({
  isDisabledByTrigger = true,
  isInitiallyDisabled = false,
  ...tooltipProps
}: TooltipDisabledByClickStoryProps) => {
  const [ isDisabled, setIsDisabled ] = React.useState(isInitiallyDisabled);
  const [ requests, setRequests ] = React.useState<Array<boolean>>([]);
  const handleOpenChange = React.useCallback((details: { open: boolean }) => {
    setRequests((prev) => [ ...prev, details.open ]);
  }, []);
  const handleDisable = React.useCallback(() => setIsDisabled(true), []);
  const handleEnable = React.useCallback(() => setIsDisabled(false), []);

  return (
    <div style={ STYLE }>
      <Tooltip content="tip text" disabled={ isDisabled } onOpenChange={ handleOpenChange } { ...tooltipProps }>
        <button onClick={ isDisabledByTrigger ? handleDisable : undefined }>trigger</button>
      </Tooltip>
      <button onClick={ handleEnable } style={{ marginLeft: '100px' }}>enable</button>
      <div>requests: { requests.join(',') || 'none' }</div>
      <button onClick={ handleDisable }>disable</button>
    </div>
  );
};

// test story: the caller holds the `open` state and starts with an open tooltip; the buttons disable and enable the tooltip
export const TooltipDisabledWithCallerStateStory = () => {
  const [ isOpen, setIsOpen ] = React.useState(true);
  const [ isDisabled, setIsDisabled ] = React.useState(false);
  const handleOpenChange = React.useCallback((details: { open: boolean }) => setIsOpen(details.open), []);
  const handleDisable = React.useCallback(() => setIsDisabled(true), []);
  const handleEnable = React.useCallback(() => setIsDisabled(false), []);

  return (
    <div style={ STYLE }>
      <Tooltip content="tip text" disabled={ isDisabled } open={ isOpen } onOpenChange={ handleOpenChange }>
        <button>trigger</button>
      </Tooltip>
      <button onClick={ handleEnable } style={{ marginLeft: '100px' }}>enable</button>
      <div>caller state: { isOpen ? 'open' : 'closed' }</div>
      <button onClick={ handleDisable }>disable</button>
    </div>
  );
};

const ENABLED_TOGETHER = [ 'first', 'second', 'third' ];

// test story: a button enables several tooltips at once, all disabled at the start; each trigger has a focusable element inside
export const TooltipsEnabledTogetherStory = () => {
  const [ isDisabled, setIsDisabled ] = React.useState(true);
  const handleEnable = React.useCallback(() => setIsDisabled(false), []);

  return (
    <div style={ STYLE }>
      { ENABLED_TOGETHER.map((name) => (
        <Tooltip key={ name } content={ `${ name } tip` } disabled={ isDisabled }>
          <span><i>-</i><button>{ name }</button></span>
        </Tooltip>
      )) }
      <button onClick={ handleEnable }>enable</button>
    </div>
  );
};
