// A text that is cut to the width of its box has to be measured again when its web font arrives, because the font changes the width.
// The page waits for its fonts once for all these texts, however many it has.

const callbacks = new Set<() => void>();
let isWaiting = false;

// WebKit, the engine of Safari, says "error" while it still loads a font that replaces the fallback font later, so only "unloaded" is certain
const getStartedFonts = () => [ ...document.fonts ].filter(({ status }) => status !== 'unloaded');

// WebKit doesn't send the events of `document.fonts`, but the promise of each font works in all browsers
const waitForFonts = async() => {
  let count = 0;
  let fonts = getStartedFonts();

  // more fonts can start to load in the meantime
  while (fonts.length > count) {
    count = fonts.length;
    await Promise.allSettled(fonts.map(({ loaded }) => loaded));
    fonts = getStartedFonts();
  }
};

const callBack = () => {
  const current = [ ...callbacks ];
  callbacks.clear();
  isWaiting = false;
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

  callbacks.add(callback);
  if (!isWaiting) {
    isWaiting = true;
    waitForFonts().then(callBack);
  }

  return () => {
    callbacks.delete(callback);
  };
};
