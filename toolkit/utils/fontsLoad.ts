// A text that is cut to the width of its box has to be measured again when its web font arrives, because the font changes the width.
// One listener on the document tells it to the texts, however many of them the page has.

const callbacks = new Set<() => void>();

const handleLoadingDone = () => {
  // more fonts can have started to load before this event came; then there is another event when they are done
  if (document.fonts.status === 'loading') {
    return;
  }

  const current = [ ...callbacks ];
  callbacks.clear();
  document.fonts.removeEventListener('loadingdone', handleLoadingDone);
  current.forEach((callback) => callback());
};

// Calls back once, when all fonts that are loading now have arrived, and never if none is loading.
// Measuring a text starts to load its font, so call this after it: then the font of the text is one of them, or it was there already.
// Call it in an effect and return its result, which cancels it.
export const onFontsLoad = (callback: () => void) => {
  // jsdom and very old browsers have no `document.fonts`
  const fonts = document.fonts as FontFaceSet | undefined;
  if (fonts?.status !== 'loading') {
    return () => {};
  }

  if (callbacks.size === 0) {
    fonts.addEventListener('loadingdone', handleLoadingDone);
  }
  callbacks.add(callback);

  return () => {
    if (callbacks.delete(callback) && callbacks.size === 0) {
      fonts.removeEventListener('loadingdone', handleLoadingDone);
    }
  };
};
