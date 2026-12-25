import type { IncomingMessage, Server, ServerResponse } from 'http';
import { createServer } from 'http';
import type { AddressInfo } from 'net';

type Respond = (req: IncomingMessage, res: ServerResponse) => void;

// A local HTTP server that records the requests it gets
export interface StubServer {
  origin: string;
  port: number;
  requests: Array<Pick<IncomingMessage, 'method' | 'url' | 'headers'>>;
  respond: Respond;
  reset: () => void;
  close: () => Promise<void>;
}

const respondOk: Respond = (_req, res) => {
  res.setHeader('content-type', 'application/json');
  res.end('{"ok":true}');
};

export function redirectTo(location: string, status = 302): Respond {
  return (_req, res) => {
    res.writeHead(status, { location });
    res.end();
  };
}

export async function startStubServer(host = '127.0.0.1'): Promise<StubServer> {
  const server: Server = createServer((req, res) => {
    stub.requests.push({ method: req.method, url: req.url, headers: req.headers });
    stub.respond(req, res);
  });
  await new Promise<void>((resolve) => server.listen(0, host, resolve));
  const { port } = server.address() as AddressInfo;

  const stub: StubServer = {
    origin: `http://${ host }:${ port }`,
    port,
    requests: [],
    respond: respondOk,
    reset: () => {
      stub.requests = [];
      stub.respond = respondOk;
    },
    close: () => {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(() => resolve()));
    },
  };

  return stub;
}

// Lets a test check which servers got a request before it checks the outcome
export async function settle(call: Promise<unknown>) {
  const [ result ] = await Promise.allSettled([ call ]);
  return result;
}
