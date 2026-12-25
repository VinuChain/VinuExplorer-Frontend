export default function getOrigin(url: string | undefined) {
  try {
    return url ? new URL(url).origin : undefined;
  } catch {}
}
