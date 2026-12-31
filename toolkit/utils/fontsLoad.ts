// A text that is cut to the width of its box has to be measured again when its web font arrives, because the font changes the width.
// The page waits for its fonts once for all these texts, however many it has.

// After a font arrives, the texts wait this long for the other ones, so that a slow font does not hold back the rest.
const MAX_WAIT_MS = 3_000;

const callbacks = new Set<() => void>();
let timer: number | undefined;

const watchedFonts = new WeakSet<FontFace>();
// the promise of a font settles only once, so it says nothing about a later load of the same font
const settledFonts = new WeakSet<FontFace>();

// WebKit, the engine of Safari, says "error" while it still loads a font that replaces the fallback font later.
// So a font with this status has failed only if its promise was rejected.
const isLoading = (font: FontFace) => (font.status === 'loading' || font.status === 'error') && !settledFonts.has(font);

// WebKit doesn't send the events of `document.fonts`, but the promise of each font works in all browsers
const watchFonts = () => {
  const fonts = [ ...document.fonts ].filter(isLoading);
  fonts.filter((font) => !watchedFonts.has(font)).forEach((font) => {
    const handleSettled = () => {
      settledFonts.add(font);
      handleFontSettled();
    };
    watchedFonts.add(font);
    font.loaded.then(handleSettled, handleSettled);
  });
  return fonts.length > 0;
};

const handleFontSettled = () => {
  if (!callbacks.size) {
    return;
  }

  // more fonts can start to load in the meantime
  if (watchFonts()) {
    timer ??= window.setTimeout(() => {
      timer = undefined;
      // the font of a text can be one of the slow ones, so they all keep waiting
      [ ...callbacks ].forEach((callback) => callback());
    }, MAX_WAIT_MS);
    return;
  }

  window.clearTimeout(timer);
  timer = undefined;
  const current = [ ...callbacks ];
  callbacks.clear();
  current.forEach((callback) => callback());
};

// Calls back when all fonts that are loading now have arrived, and never if none is loading.
// If some of them are slow, it also calls back earlier for the ones that are there.
// Measuring a text starts to load its font, so call this after it: then the font of the text is one of them, or it was there already.
// Call it in an effect and return its result, which cancels it.
export const onFontsLoad = (callback: () => void) => {
  // jsdom and very old browsers have no `document.fonts`
  const fonts = document.fonts as FontFaceSet | undefined;
  if (fonts?.status !== 'loading' || !watchFonts()) {
    return () => {};
  }

  callbacks.add(callback);
  return () => {
    callbacks.delete(callback);
  };
};
