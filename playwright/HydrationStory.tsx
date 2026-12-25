import React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

import { Provider } from 'toolkit/chakra/provider';

interface Props {
  children: React.ReactNode;
}

// test story: shows the HTML that the server sends for the children; the button makes it work, like the scripts of the page do when they have loaded
const HydrationStory = ({ children }: Props) => {
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (containerRef.current) {
      containerRef.current.innerHTML = renderToString(<Provider>{ children }</Provider>);
    }
  }, [ children ]);

  const handleHydrateClick = React.useCallback(() => {
    containerRef.current && hydrateRoot(containerRef.current, <Provider>{ children }</Provider>);
  }, [ children ]);

  return (
    <>
      <div ref={ containerRef }/>
      <button onClick={ handleHydrateClick }>Hydrate</button>
    </>
  );
};

export default HydrationStory;
