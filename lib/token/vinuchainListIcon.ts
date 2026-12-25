// Remembers missing icons, so that a token list does not request them again on every mount.
// Entries expire because an <img> error carries no HTTP status: a transient failure looks the same as a real 404.
const MISSING_ICON_TTL_MS = 5 * 60 * 1000;
const missingIcons = new Map<string, number>();

const isMissing = (seenAt: number) => Date.now() - seenAt < MISSING_ICON_TTL_MS;

export function getListIconUrl(addressHash: string) {
  if (isMissing(missingIcons.get(addressHash) ?? 0)) {
    return;
  }

  return `https://raw.githubusercontent.com/VinuChain/vinuchain-lists/main/tokens/${ addressHash }/${ addressHash }.png`;
}

export function markListIconMissing(addressHash: string) {
  // Drop expired entries here, so that the map does not keep growing.
  missingIcons.forEach((seenAt, hash) => {
    if (!isMissing(seenAt)) {
      missingIcons.delete(hash);
    }
  });

  missingIcons.set(addressHash, Date.now());
}
