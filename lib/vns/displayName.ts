import punycode from 'punycode';

const HIDDEN_CHARS_RES = [
  // Bidi controls: U+202A..U+202E (LRE/RLE/PDF/LRO/RLO) and
  // U+2066..U+2069 (LRI/RLI/FSI/PDI).
  /[\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068\u2069]/gu,
  // Zero-width chars: ZWSP (200B), ZWNJ (200C), ZWJ (200D), BOM (FEFF).
  // ZWJ in a class trips the lint rule below, but stripping it is the point.
  // eslint-disable-next-line no-misleading-character-class
  /[\u200B\u200C\u200D\uFEFF]/gu,
  // ASCII control chars (C0 + DEL), matched on purpose so they can be stripped.
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001F\u007F]/g,
];

// 'Anything outside printable ASCII' - gates the punycode encode path.
const NON_ASCII_RE = /[^\u0020-\u007E]/;

const DEFAULT_MAX_LEN = 64;

// Names come from the API, so a missing one shows as blank instead of crashing the page.
const stripHiddenChars = (text: string) => HIDDEN_CHARS_RES.reduce((result, re) => result.replace(re, ''), text || '');

function encodeLabel(label: string): string {
  if (!NON_ASCII_RE.test(label)) {
    return label;
  }
  try {
    return punycode.toASCII(label);
  } catch {
    // punycode.toASCII can throw on truly malformed UTF-16 (lone
    // surrogates). The renderer must be total, so strip non-ASCII as
    // the last-resort form.
    return label.replace(/[^\u0020-\u007E]/g, '');
  }
}

/**
 * Returns a safe-to-render version of a user-controlled VNS name: strips bidi,
 * zero-width and control characters, encodes non-ASCII labels to Punycode and
 * truncates to `maxLen` codepoints.
 *
 * Do NOT use this for backend / RPC paths - those should use `encodeVnsName` instead.
 */
export function safeDisplayName(name: string, maxLen: number = DEFAULT_MAX_LEN): string {
  // Each dot-separated label is encoded on its own.
  const display = stripHiddenChars(name).split('.').map(encodeLabel).join('.');
  // Count codepoints rather than UTF-16 code units, so truncation never splits a surrogate pair.
  const codepoints = Array.from(display);

  return codepoints.length > maxLen ? codepoints.slice(0, maxLen).join('') + '\u2026' : display;
}

/**
 * Strips bidi, zero-width and control characters from text for an HTML attribute
 * (`alt`, `title`, `aria-*`), so hidden characters do not change what a screen reader speaks.
 * Names shown on screen should use `safeDisplayName` instead.
 */
export function sanitizeAttributeText(text: string, maxLen: number = DEFAULT_MAX_LEN): string {
  return Array.from(stripHiddenChars(text)).slice(0, maxLen).join('');
}
