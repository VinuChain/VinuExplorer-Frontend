/* eslint-disable no-console */
// Used by .github/workflows/deploy-tools-build.yml, from a tool's own folder.
// Starts the built dist/worker.js the way the tool does, but against a local
// server, and checks that it sends back the app config for the given settings.
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { Worker } from 'node:worker_threads';

const CHAIN_ID = '12345';
const TIME_LIMIT_SECONDS = 60;

const server = createServer((request, response) => {
  response.statusCode = request.url === '/node-api/config' ? 200 : 404;
  response.setHeader('content-type', 'application/json');
  response.end(JSON.stringify({ envs: { NEXT_PUBLIC_NETWORK_ID: CHAIN_ID } }));
});

function finish(error) {
  if (error) {
    console.error('🚨 Worker check failed:', error);
  } else {
    console.log('👍 Worker returned the app config.');
  }
  process.exit(error ? 1 : 0);
}

server.listen(0, '127.0.0.1', () => {
  const worker = new Worker(resolve('dist/worker.js'), {
    workerData: { url: `http://127.0.0.1:${ server.address().port }` },
    env: {},
  });

  worker.on('message', (config) => {
    const chainId = config?.chain?.id;
    finish(chainId === CHAIN_ID ? undefined : `expected chain id ${ CHAIN_ID }, got ${ chainId }`);
  });
  worker.on('error', (error) => finish(error || 'it threw an empty error'));
  worker.on('exit', (code) => finish(`it stopped with exit code ${ code } before sending the config`));
  setTimeout(() => finish(`no answer within ${ TIME_LIMIT_SECONDS } seconds`), TIME_LIMIT_SECONDS * 1000);
});
