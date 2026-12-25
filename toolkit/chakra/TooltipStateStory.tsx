import React from 'react';

import { Tooltip } from './tooltip';

// keeps the triggers clear of the page corner, where a tooltip is drawn for a moment before it gets its position
const STYLE = { paddingTop: '80px' };

// test story: the caller fixes `open` and only records what the tooltip asks for
export const TooltipFixedOpenStory = ({ open }: { open: boolean }) => {
  const [ requests, setRequests ] = React.useState<Array<boolean>>([]);
  const handleOpenChange = React.useCallback((details: { open: boolean }) => {
    setRequests((prev) => [ ...prev, details.open ]);
  }, []);

  return (
    <div style={ STYLE }>
      <Tooltip content="tip text" open={ open } onOpenChange={ handleOpenChange }>
        <button>trigger</button>
      </Tooltip>
      <div>requests: { requests.join(',') || 'none' }</div>
    </div>
  );
};

interface TooltipDisabledByClickStoryProps {
  defaultOpen?: boolean;
  // pass `false` when the test needs a tap on the trigger to open the tooltip
  isDisabledByTrigger?: boolean;
}

// test story: a click on the trigger (by default) or on the `disable` button disables the tooltip, another button enables it again
export const TooltipDisabledByClickStory = ({ defaultOpen, isDisabledByTrigger = true }: TooltipDisabledByClickStoryProps) => {
  const [ isDisabled, setIsDisabled ] = React.useState(false);
  const [ requests, setRequests ] = React.useState<Array<boolean>>([]);
  const handleOpenChange = React.useCallback((details: { open: boolean }) => {
    setRequests((prev) => [ ...prev, details.open ]);
  }, []);
  const handleDisable = React.useCallback(() => setIsDisabled(true), []);
  const handleEnable = React.useCallback(() => setIsDisabled(false), []);

  return (
    <div style={ STYLE }>
      <Tooltip content="tip text" disabled={ isDisabled } defaultOpen={ defaultOpen } onOpenChange={ handleOpenChange }>
        <button onClick={ isDisabledByTrigger ? handleDisable : undefined }>trigger</button>
      </Tooltip>
      <button onClick={ handleEnable } style={{ marginLeft: '100px' }}>enable</button>
      <div>requests: { requests.join(',') || 'none' }</div>
      <button onClick={ handleDisable }>disable</button>
    </div>
  );
};
