// Opt-in, local-only diagnostic reverse proxy. Never commit or share its dumps.
import http from 'node:http';
import https from 'node:https';
import { mkdirSync, existsSync, writeFileSync, unlinkSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const defaultDir = join(homedir(), '.starlight-parity');
export function headerObject(raw) {
  const obj = Object.create(null);
  for (let i = 0; i < raw.length; i += 2) {
    const k = raw[i], v = raw[i + 1];
    if (!Object.hasOwn(obj, k)) obj[k] = v;
    else obj[k] = [].concat(obj[k], v);
  }
  return obj;
}
function serializedHeaders(out) {
  // Observe Node's serialized HTTP/1 header block, including automatic headers.
  if (typeof out._header !== 'string') throw Error('Serialized headers unavailable');
  const lines = out._header.split('\r\n').slice(1);
  const raw = [];
  for (const line of lines) {
    if (!line) break;
    const colon = line.indexOf(':');
    if (colon < 1) throw Error('Unrecognized serialized header');
    raw.push(line.slice(0, colon), line.slice(colon + 1).replace(/^ /, ''));
  }
  return raw;
}
function save(dir, label, dump, raw, bytes) {
  const file = join(dir, 'dump_' + label + '.json');
  const wire = join(dir, 'dump_' + label + '.wire.json');
  if (existsSync(file) || existsSync(wire)) return false;
  let created = false;
  try {
    writeFileSync(wire, JSON.stringify({rawHeaders: raw, bodyBase64: bytes.toString('base64')}), {mode: 0o600, flag: 'wx'});
    created = true;
    writeFileSync(file, JSON.stringify(dump, null, 2) + '\n', {mode: 0o600, flag: 'wx'});
    return true;
  } catch (e) {
    if (created) unlinkSync(wire);
    throw e;
  }
}
export async function startCapture({target, dir = defaultDir, stPort = 18787, slPort = 18788, overwrite = false, log = console.log}) {
  const origin = new URL(target);
  if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash)
    throw Error('Target must be an HTTP(S) origin, e.g. https://example.com/');
  mkdirSync(dir, {recursive: true, mode: 0o700});
  chmodSync(dir, 0o700);
  if (overwrite) for (const label of ['st', 'sl']) for (const suffix of ['.json', '.wire.json']) {
    const p = join(dir, 'dump_' + label + suffix);
    if (existsSync(p)) unlinkSync(p);
  }
  const transport = origin.protocol === 'https:' ? https : http;
  function make(label) {
    let saved = existsSync(join(dir, 'dump_' + label + '.json'));
    return http.createServer(async (req, res) => {
      try {
        if (!req.url?.startsWith('/') || req.url.startsWith('//')) {
          res.writeHead(400).end('Origin-form path required'); return;
        }
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const bytes = Buffer.concat(chunks);
        const raw = [];
        let host = false;
        for (let i = 0; i < req.rawHeaders.length; i += 2) {
          const k = req.rawHeaders[i], v = req.rawHeaders[i + 1];
          if (k.toLowerCase() === 'host') { raw.push(k, origin.host); host = true; }
          else raw.push(k, v);
        }
        if (!host) raw.push('Host', origin.host);
        const out = transport.request(origin, {
          method: req.method, path: req.url, headers: raw, setHost: false, agent: false
        }, upstream => {
          res.writeHead(upstream.statusCode, upstream.rawHeaders);
          upstream.on('error', () => res.destroy());
          upstream.pipe(res);
        });
        out.on('error', () => {
          if (!res.headersSent) res.writeHead(502).end('Upstream connection failed');
          else res.destroy();
        });
        res.on('close', () => { if (!res.writableEnded) out.destroy(); });
        out.end(bytes);
        // Capture only the first chat-completion POST per listener, not model discovery.
        if (!saved && req.method === 'POST') {
          let body;
          try { body = JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes)); } catch {}
          if (body && typeof body === 'object' && Array.isArray(body.messages)) {
            try {
              const actual = serializedHeaders(out);
              saved = save(dir, label, {url: origin.origin + req.url, method: req.method, headers: headerObject(actual), body}, actual, bytes);
              if (saved) log('Saved dump_' + label + '.json (private)');
            } catch { log('Capture failed for ' + label + '; no request content printed'); }
          }
        }
      } catch {
        if (!res.headersSent) res.writeHead(502).end('Diagnostic proxy failed');
        else res.destroy();
      }
    });
  }
  const servers = [make('st'), make('sl')];
  try {
    for (let i = 0; i < servers.length; i++) {
      const server = servers[i], port = [stPort, slPort][i];
      await new Promise((ok, fail) => {
        server.once('error', fail);
        server.listen(port, '127.0.0.1', () => { server.removeListener('error', fail); ok(); });
      });
      log((i === 0 ? 'SillyTavern' : 'Starlight') + ': http://127.0.0.1:' + server.address().port);
    }
    log('Private dumps: ' + dir);
    return servers;
  } catch (e) {
    for (const server of servers) if (server.listening) server.close();
    throw e;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const args = process.argv.slice(2);
  const get = (name, fallback) => args.find(a => a.startsWith('--' + name + '='))?.split('=').slice(1).join('=') ?? fallback;
  try {
    await startCapture({target: args[0], dir: resolve(get('dir', defaultDir)), stPort: Number(get('st-port', 18787)), slPort: Number(get('sl-port', 18788)), overwrite: args.includes('--overwrite')});
  } catch (e) { console.error('Capture startup failed: ' + (e.code ?? e.message)); process.exitCode = 1; }
}
