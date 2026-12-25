import punycode from 'punycode';

// Bidi controls: U+202A..U+202E (LRE/RLE/PDF/LRO/RLO) and
// U+2066..U+2069 (LRI/RLI/FSI/PDI).
const BIDI_CONTROLS_RE = /[\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068\u2069]/gu;
// Stateless variant for `.test()`; `g` flag on a shared object
// carries `lastIndex` state across calls.
const BIDI_CONTROLS_TEST_RE = /[\u202A\u202B\u202C\u202D\u202E\u2066\u2067\u2068\u2069]/u;
// Zero-width chars: ZWSP (200B), ZWNJ (200C), ZWJ (200D), BOM (FEFF).
// ZWJ in a class trips the lint rule below, but stripping it is the point.
// eslint-disable-next-line no-misleading-character-class
const ZERO_WIDTH_RE = /[\u200B\u200C\u200D\uFEFF]/gu;
// ASCII control chars (C0 + DEL), matched on purpose so they can be stripped.
// eslint-disable-next-line no-control-regex
const ASCII_CONTROLS_RE = /[\u0000-\u001F\u007F]/g;

// 'Anything outside printable ASCII' - gates the punycode encode path.
const NON_ASCII_RE = /[^\u0020-\u007E]/;
// Unicode script regexes - `u` flag required.
const LATIN_RE = /\p{Script=Latin}/u;
const CYRILLIC_RE = /\p{Script=Cyrillic}/u;
const GREEK_RE = /\p{Script=Greek}/u;
const HEBREW_RE = /\p{Script=Hebrew}/u;
const ARABIC_RE = /\p{Script=Arabic}/u;

export type DisplayWarning = 'mixed-script' | 'rtl-override' | 'punycode' | null;

export interface SafeDisplayResult {
  display: string;
  warning: DisplayWarning;
  isTruncated: boolean;
}

const DEFAULT_MAX_LEN = 32;

function detectMixedScript(label: string): boolean {
  let scriptCount = 0;
  if (LATIN_RE.test(label)) scriptCount++;
  if (CYRILLIC_RE.test(label)) scriptCount++;
  if (GREEK_RE.test(label)) scriptCount++;
  if (HEBREW_RE.test(label)) scriptCount++;
  if (ARABIC_RE.test(label)) scriptCount++;
  return scriptCount > 1;
}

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
export function safeDisplayName(
  name: string,
  maxLen: number = DEFAULT_MAX_LEN,
): SafeDisplayResult {
  if (!name) {
    return { display: '', warning: null, isTruncated: false };
  }

  const hadRtlOverride = BIDI_CONTROLS_TEST_RE.test(name);
  const cleaned = name
    .replace(BIDI_CONTROLS_RE, '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(ASCII_CONTROLS_RE, '');

  // Process per dot-separated label so a single non-ASCII label
  // encodes independently of the rest of the name.
  const labels = cleaned.split('.');
  let sawMixedScript = false;
  let sawPunycode = false;
  const encoded = labels
    .map((label) => {
      if (detectMixedScript(label)) {
        sawMixedScript = true;
      }
      const out = encodeLabel(label);
      if (out !== label) {
        sawPunycode = true;
      }
      return out;
    })
    .join('.');

  let warning: DisplayWarning = null;
  if (hadRtlOverride) {
    warning = 'rtl-override';
  } else if (sawMixedScript) {
    warning = 'mixed-script';
  } else if (sawPunycode) {
    warning = 'punycode';
  }

  let display = encoded;
  let isTruncated = false;
  // Use Array.from to count codepoints rather than UTF-16 code units;
  // truncation never splits a surrogate pair.
  const codepoints = Array.from(display);
  if (codepoints.length > maxLen) {
    display = codepoints.slice(0, maxLen).join('') + '\u2026';
    isTruncated = true;
  }

  return { display, warning, isTruncated };
}

/**
 * Strips bidi, zero-width and control characters from text for an HTML attribute
 * (`alt`, `title`, `aria-*`), so hidden characters do not change what a screen reader speaks.
 * Names shown on screen should use `safeDisplayName` instead.
 */
export function sanitizeAttributeText(text: string, maxLen: number = 64): string {
  if (!text) return '';
  const cleaned = text
    .replace(BIDI_CONTROLS_RE, '')
    .replace(ZERO_WIDTH_RE, '')
    .replace(ASCII_CONTROLS_RE, '');
  const codepoints = Array.from(cleaned);
  return codepoints.length > maxLen ? codepoints.slice(0, maxLen).join('') : cleaned;
}
