/**
 * Percent-encode a VNS name for use inside a URL path segment.
 *
 * Wrap any name that goes into a `route({ pathname, query })` substitution
 * or a fetch URL with this helper. `nextjs-routes` does dynamic-segment
 * substitution but does NOT percent-encode, so an unescaped `/` or `?` in
 * the name breaks the URL.
 */
export function encodeVnsName(name: string): string {
  // Names come from the API, and a missing one must not turn into a link to "undefined".
  return encodeURIComponent(name || '');
}
