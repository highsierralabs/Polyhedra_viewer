// server: serves one file on 127.0.0.1 at a port the system picks, for the cases that
// open the product from a web server (R10). Owner: T00 (plans/T00-foundation.md, M2).
// Copied from Synthwave_Fractal_Viewer_E tests/browser/lib/server.mjs.
//
// USAGE:  import { serveFile } from '../lib/server.mjs';
//   const server = await serveFile(file);   // { url, requests, close() }
//     url       http://127.0.0.1:<port>/ (the file is served at '/' and at '/<its name>')
//     requests  every path the server was asked for, in order
//     close()   resolves when the server has stopped
//   Anything else is answered 404.

import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename } from 'node:path';

export async function serveFile(file) {
  const body = readFileSync(file);
  const name = `/${basename(file)}`;
  const requests = [];
  const server = createServer((req, res) => {
    requests.push(req.url);
    const path = req.url.split(/[?#]/)[0];
    if (path === '/' || path === name) res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(body);
    else res.writeHead(404).end();
  });
  await new Promise((done, fail) => { server.once('error', fail); server.listen(0, '127.0.0.1', done); });
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    requests,
    close: () => new Promise((done) => { server.closeAllConnections?.(); server.close(() => done()); }),
  };
}
