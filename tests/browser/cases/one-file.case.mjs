// one-file (R10): one HTML file that loads nothing, from disk in three engines and from a server.
import { readFileSync } from 'node:fs';

export const id = 'one-file';
export const requirement = 'R10';
export const engines = ['file', 'chromium', 'firefox', 'webkit'];
export const timeoutMs = 150000;
export const description = 'file: the built file\'s text has exactly one script element, inline, and nothing that loads: no src, no href but data: (the icon) and the blob address the still is saved through, no url() but data:, no @import, fetch, XMLHttpRequest, import(), Worker, WebSocket, EventSource, sendBeacon or http(s) address. Each browser: the file opened from disk at its default address (the dark studio) asks for nothing but itself (Firefox reports no request for a file; Chromium and WebKit the document only), logs no error, and draws a picture (the canvas\'s largest channel over 30). Chromium also: served from a local server, the server is asked for the page alone.';

const LOADERS = [
  /\bsrc\s*=/i, /@import/i, /\bfetch\s*\(/, /XMLHttpRequest/, /\bimport\s*\(/, /importScripts/, /new\s+Worker/, /SharedWorker/,
  /WebSocket/, /EventSource/, /sendBeacon/, /https?:\/\//i, /\burl\((?!\s*["']?data:)/i,
];

export async function run(ctx) {
  if (ctx.engine === 'file') {
    const text = readFileSync(ctx.file, 'utf8');
    const scripts = text.match(/<script\b[^>]*>/gi) ?? [];
    const hrefs = [...text.matchAll(/\bhref\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi)].map((m) => m[1]);
    const badHref = hrefs.filter((h) => !/^["']?data:/.test(h) && !/^URL\.createObjectURL\(/.test(h));
    const found = LOADERS.filter((re) => re.test(text)).map(String);
    const pass = scripts.length === 1 && scripts[0] === '<script>' && !badHref.length && !found.length;
    return { pass, detail: { bytes: Buffer.byteLength(text), scripts: scripts.length, badHref, found } };
  }
  const { openPage, readCanvas, serveFile } = ctx.lib;
  const { page, log } = await ctx.open({ timeoutMs: 120000 });
  const self = ctx.url.split('#')[0];
  const others = log.requests.filter((u) => u.split('#')[0] !== self && !/^(data|blob):/.test(u));
  const r = await readCanvas(page, { cols: 16 });
  const detail = { requests: log.requests.length, others: others.slice(0, 3), max: r.max, errors: log.errors.slice(0, 3) };
  let pass = !others.length && !log.errors.length && r.max > 30;
  if (ctx.engine === 'chromium') {
    const server = await serveFile(ctx.file);
    try {
      const served = await openPage(await ctx.newContext(), server.url, { timeoutMs: 120000 });
      detail.served = { requests: [...server.requests], errors: served.log.errors.slice(0, 3) };
      if (server.requests.some((p) => p !== '/') || served.log.errors.length) pass = false;
    } finally {
      await server.close();
    }
  }
  return { pass, detail };
}
