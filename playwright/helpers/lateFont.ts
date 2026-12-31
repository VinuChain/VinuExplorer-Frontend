import type { Page } from '@playwright/test';
import { readFileSync } from 'fs';

// Liberation Sans, which replaces Arial on Linux, has the same widths, so a text has the same size everywhere.
// Its glyphs are narrower than the ones of Poppins, and lower.
export const FALLBACK_FONT = 'Arial, sans-serif';
export const LATE_FONT = `LateFont, ${ FALLBACK_FONT }`;

interface Options {
  family?: string;
  weight?: number;
  // in percent; for two weights of different widths, because both are the same font
  size?: number;
}

// a web font that arrives, or fails to, when the test calls the returned function; each weight is a font file of its own;
// it is the Poppins that all tests use, but as a file, because the style sheet of the tests has it built in
export const addLateFont = async(page: Page, { family = 'LateFont', weight = 500, size = 100 }: Options = {}) => {
  const face = readFileSync('./playwright/fonts.css', 'utf8')
    .split('@font-face')
    .find((text) => [ 'Poppins', 'font-weight: 500', 'U+0000-00FF' ].every((part) => text.includes(part)));
  const body = Buffer.from(face?.match(/base64,([^)]+)/)?.[1] ?? '', 'base64');

  let send: (isFound: boolean) => void;
  const isSent = new Promise<boolean>((resolve) => {
    send = resolve;
  });

  const url = `/${ family }-${ weight }.woff2`;
  await page.route(`**${ url }`, async(route) => {
    await (await isSent ? route.fulfill({ contentType: 'font/woff2', body }) : route.abort());
  });
  await page.addStyleTag({
    content: `@font-face {
      font-family: ${ family };
      font-weight: ${ weight };
      font-display: swap;
      size-adjust: ${ size }%;
      src: url("${ url }") format("woff2");
    }`,
  });

  return async(isFound = true) => {
    send(isFound);
    await page.evaluate(async({ font, shouldLoad }) => {
      let faces: Array<FontFace>;
      try {
        faces = await document.fonts.load(font);
      } catch (error) {
        if (shouldLoad || !(error instanceof DOMException && error.name === 'NetworkError')) {
          throw error;
        }
        return;
      }
      if (!faces.length) {
        throw new Error(`The page has no font "${ font }"`);
      }
      if (!shouldLoad) {
        throw new Error(`The font "${ font }" has loaded, but it should have failed`);
      }
    }, { font: `${ weight } 18px ${ family }`, shouldLoad: isFound });
  };
};
