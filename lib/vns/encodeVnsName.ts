/**
 * nextjs-routes inserts names verbatim, so encode them when building links.
 * Next decodes route parameters. The API URL builder handles its own encoding.
 */
export function encodeVnsName(name: string): string {
  if (!name) return '';
  return encodeURIComponent(name);
}
