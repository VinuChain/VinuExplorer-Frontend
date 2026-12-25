import React from 'react';

import { Tooltip } from './tooltip';

// test story: a trigger with its own click handler wrapped in a tooltip
export const TooltipClickStory = () => {
  const [ count, setCount ] = React.useState(0);
  const handleClick = React.useCallback(() => setCount((c) => c + 1), []);
  return (
    <Tooltip content="tip text">
      <button onClick={ handleClick }>clicks: { count }</button>
    </Tooltip>
  );
};

// test story: a controlled tooltip that starts closed and is opened later by the caller
export const TooltipControlledStory = () => {
  const [ open, setOpen ] = React.useState(false);
  const handleOpen = React.useCallback(() => setOpen(true), []);
  return (
    <>
      <button onClick={ handleOpen }>open it</button>
      <Tooltip content="tip text" open={ open }><span>trigger</span></Tooltip>
    </>
  );
};
