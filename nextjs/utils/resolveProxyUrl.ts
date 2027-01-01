import type { NextApiRequest } from 'next';

import appConfig from 'configs/app';
import multichainConfig from 'configs/multichain';

// The configs are typed, but parts of them come from env variables and a JSON file, so any level can be missing at runtime
type ApisConfig = Record<string, { endpoint?: unknown } | null | undefined> | null | undefined;

// Only HTTP(S) URLs have an origin that is safe to compare: "blob:" borrows the origin of the URL inside it,
// and the origin of most other schemes is the string "null"
function parseHttpUrl(value: string, base?: string): URL | undefined {
  try {
    const url = new URL(value, base);
    return [ 'http:', 'https:' ].includes(url.protocol) ? url : undefined;
  } catch {
    return;
  }
}

function getMultichainApis(): Array<ApisConfig> {
  try {
    return multichainConfig()?.chains.map((chain) => chain?.app_config?.apis) ?? [];
  } catch {
    return [];
  }
}

function isOnConfiguredApi(url: URL): boolean {
  const hasMatch = (apis: ApisConfig) => Object.values(apis ?? {}).some((api) => {
    if (typeof api?.endpoint !== 'string') {
      return false;
    }

    return parseHttpUrl(api.endpoint)?.origin === url.origin;
  });

  return hasMatch(appConfig.apis) || getMultichainApis().some(hasMatch);
}

function getBaseUrl(header: string | Array<string> | undefined): string | undefined {
  if (header === undefined) {
    return appConfig.apis.general?.endpoint;
  }

  // Node.js joins the values of a repeated header with a comma
  const value = header.toString();
  return value.includes(',') ? undefined : value;
}

// Returns the URL that a proxy request is for, or undefined if it is not on the origin of a configured API.
// The check is made on the joined URL, because the path can change the host too, e.g. "//host/path".
export default function resolveProxyUrl(path: string, endpointHeader: NextApiRequest['headers'][string]): URL | undefined {
  const baseUrl = getBaseUrl(endpointHeader);
  const url = baseUrl ? parseHttpUrl(path, baseUrl) : undefined;

  if (!url || url.username || url.password) {
    return;
  }

  return isOnConfiguredApi(url) ? url : undefined;
}
