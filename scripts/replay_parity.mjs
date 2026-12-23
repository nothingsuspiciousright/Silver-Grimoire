// Local diagnostic replay. No network unless --run is explicitly selected.
import http from 'node:http';
import https from 'node:https';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gunzipSync, inflateSync, brotliDecompressSync } from 'node:zlib';
import { defaultDir, headerObject } from './capture_parity.mjs';

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const owns = (o, k) => Object.hasOwn(o, k);
const keys = (a, b) => [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
const secret = k => /authorization|(?:api[-_]?key)|cookie|token|secret/i.test(k);
const show = (o, k, masked = false) => !owns(o, k) ? '[absent]' : masked ? '***' : JSON.stringify(o[k]);
const flatten = h => Object.entries(h).flatMap(([k, v]) => [].concat(v).flatMap(x => [k, String(x)]));

export function loadDump(dir, label) {
  const d = JSON.parse(readFileSync(join(dir, 'dump_' + label + '.json'), 'utf8'));
  const url = new URL(d.url);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.hash ||
      typeof d.method !== 'string' || !d.headers || Array.isArray(d.headers) ||
      !d.body || !Array.isArray(d.body.messages)) throw Error('Invalid dump_' + label + '.json');
  const wire = join(dir, 'dump_' + label + '.wire.json');
  let raw = flatten(d.headers), bytes = Buffer.from(JSON.stringify(d.body));
  if (existsSync(wire)) {
    const w = JSON.parse(readFileSync(wire, 'utf8'));
    const b = Buffer.from(w.bodyBase64, 'base64');
    if (!Array.isArray(w.rawHeaders) || w.rawHeaders.length % 2 ||
        !equal(headerObject(w.rawHeaders), d.headers) ||
        !equal(JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(b)), d.body))
      throw Error('Dump/byte sidecar mismatch: ' + label);
    raw = w.rawHeaders; bytes = b;
  }
  return {...d, raw, bytes, exactBody: existsSync(wire)};
}
export function diff(a, b, log = console.log) {
  log('URL: ' + (a.url === b.url ? 'MATCH ' + a.url : 'DIFF ST=' + JSON.stringify(a.url) + ' SL=' + JSON.stringify(b.url)));
  log('Method: ' + (a.method === b.method ? 'MATCH ' + a.method : 'DIFF ST=' + a.method + ' SL=' + b.method));
  log('Headers (case-sensitive names and exact values):');
  let h = 0;
  for (const k of keys(a.headers, b.headers)) {
    const same = owns(a.headers, k) && owns(b.headers, k) && equal(a.headers[k], b.headers[k]);
    if (!same) {
      h++;
      log('  ' + JSON.stringify(k) + ': ST=' + show(a.headers, k, secret(k)) + ' SL=' + show(b.headers, k, secret(k)) + ' [DIFF]');
    } else if (secret(k)) log('  ' + JSON.stringify(k) + ': *** [MATCH]');
  }
  if (!h) log('  No header value/name differences');
  const names = x => x.raw.filter((_, i) => i % 2 === 0);
  if (!equal(names(a), names(b))) log('  Header order: ST=' + JSON.stringify(names(a)) + ' SL=' + JSON.stringify(names(b)));
  log('Body top-level keys (except messages):');
  let count = 0;
  for (const k of keys(a.body, b.body)) if (k !== 'messages' &&
      (!owns(a.body, k) || !owns(b.body, k) || !equal(a.body[k], b.body[k]))) {
    count++;
    log('  ' + JSON.stringify(k) + ': ST=' + show(a.body, k, secret(k)) + ' SL=' + show(b.body, k, secret(k)));
  }
  if (!count) log('  No differences');
  if (!equal(Object.keys(a.body), Object.keys(b.body))) log('  Body key order: ST=' + JSON.stringify(Object.keys(a.body)) + ' SL=' + JSON.stringify(Object.keys(b.body)));
  const am = a.body.messages, bm = b.body.messages, indices = [];
  for (let i = 0; i < Math.max(am.length, bm.length); i++) if (i >= am.length || i >= bm.length || !equal(am[i], bm[i])) indices.push(i);
  log('Messages: ST=' + am.length + ' SL=' + bm.length + ' | differing indices (0-based): ' + (indices.join(', ') || 'none'));
  log('Body bytes: ' + (a.bytes.equals(b.bytes) ? 'MATCH' : 'DIFF') + ' | ST=' + a.bytes.length + ' SL=' + b.bytes.length + (a.exactBody && b.exactBody ? '' : ' (re-serialized JSON; missing byte sidecar)'));
}
function fixLength(raw, bytes) {
  const out = [...raw];
  for (let i = 0; i < out.length; i += 2) if (out[i].toLowerCase() === 'content-length') out[i + 1] = String(bytes.length);
  return out;
}
export function variants(a, b) {
  const {logprobs, top_logprobs, ...c} = a.body;
  const cb = Buffer.from(JSON.stringify(c));
  const eb = Buffer.from(JSON.stringify({...a.body, messages: b.body.messages}));
  return {
    A: {...a, name:'A_st_raw'},
    B: {...b, name:'B_sl_raw'},
    C: {...a, name:'C_st_no_logprobs', bytes:cb, raw:fixLength(a.raw, cb)},
    D: {...a, name:'D_st_sl_headers', raw:fixLength(b.raw, a.bytes), crossOrigin:new URL(a.url).origin !== new URL(b.url).origin},
    E: {...a, name:'E_st_sl_messages', bytes:eb, raw:fixLength(a.raw, eb)}
  };
}
function textOf(v) {
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return v.map(x => typeof x === 'string' ? x : x?.text ?? '').join('');
  return '';
}
function answer(v) {
  if (v?.error) return typeof v.error === 'string' ? v.error : textOf(v.error.message);
  const choice = v?.choices?.find(c => c.index === 0) ?? v?.choices?.[0];
  if (choice) return textOf(choice.delta?.content ?? choice.message?.content ?? choice.text);
  if (v?.type === 'response.output_text.delta') return textOf(v.delta);
  if (v?.type === 'content_block_delta') return textOf(v.delta?.text);
  if (v?.candidates?.[0]) return textOf(v.candidates[0].content?.parts?.filter(p => !p.thought));
  return textOf(v?.output_text ?? v?.content ?? v?.text ?? v?.message);
}
export function responseText(text, contentType = '') {
  if (contentType.toLowerCase().includes('text/event-stream') || /^(?:\uFEFF)?\s*(?:data:|event:|:)/.test(text)) {
    let parts = [], result = '', done = false;
    const flush = () => {
      const data = parts.join('\n'); parts = [];
      if (!data || done) return;
      if (data.trim() === '[DONE]') { done = true; return; }
      result += answer(JSON.parse(data));
    };
    for (const line of text.replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)) {
      if (line === '') flush();
      else if (line.startsWith('data:')) parts.push(line.slice(5).replace(/^ /, ''));
    }
    flush(); return result;
  }
  try { return answer(JSON.parse(text)); } catch { return text; }
}
function decode(bytes, encoding = '') {
  for (const enc of encoding.toLowerCase().split(',').map(x => x.trim()).reverse()) {
    if (!enc || enc === 'identity') continue;
    if (enc === 'gzip' || enc === 'x-gzip') bytes = gunzipSync(bytes);
    else if (enc === 'deflate') bytes = inflateSync(bytes);
    else if (enc === 'br') bytes = brotliDecompressSync(bytes);
    else throw Error('Unsupported response encoding');
  }
  return bytes.toString('utf8');
}
export async function replay(v, timeout = 300000) {
  if (v.crossOrigin) throw Error('D blocked: the dumps point to different origins');
  const url = new URL(v.url), transport = url.protocol === 'https:' ? https : http;
  return new Promise((ok, fail) => {
    const req = transport.request(url, {method:v.method, headers:fixLength(v.raw,v.bytes), setHost:false, agent:false}, async res => {
      try {
        const chunks = [];
        for await (const chunk of res) chunks.push(chunk);
        const text = decode(Buffer.concat(chunks), res.headers['content-encoding']);
        ok({status: res.statusCode, text: responseText(text, res.headers['content-type'])});
      } catch (e) { ok({status: res.statusCode, text:'[response parse/transport error: ' + (e.code ?? e.name) + ']'}); }
    });
    req.on('error', fail);
    if (timeout) req.setTimeout(timeout, () => req.destroy(Object.assign(Error('idle timeout'), {code:'ETIMEDOUT'})));
    req.end(v.bytes);
  });
}
function print(v, i, status, text) {
  const chars = [...text], preview = [...text.replace(/[\r\n\u2028\u2029]/g, ' ')].slice(0,120).join('');
  console.log('[' + v.name + ' #' + i + '] HTTP ' + status + ' | длина ответа: ' + chars.length + ' | начало ответа: ' + JSON.stringify(preview));
}
async function main(args) {
  const get = (name, fallback) => args.find(x => x.startsWith('--' + name + '='))?.slice(name.length+3) ?? fallback;
  if (args.includes('--diff') === args.includes('--run')) throw Error('Choose exactly one: --diff or --run');
  const dir = resolve(get('dir', defaultDir));
  const a = loadDump(dir, 'st'), b = loadDump(dir, 'sl');
  if (args.includes('--diff')) { diff(a,b); return; }
  const n = Number(get('n',3)), timeout = Number(get('timeout-ms',300000)), all = variants(a,b);
  const only = [...new Set(get('only','A,B,C,D,E').split(',').map(x => x.trim().toUpperCase()))];
  if (!Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(timeout) || timeout < 0 || only.some(x => !owns(all,x))) throw Error('Invalid --n, --timeout-ms or --only');
  for (const key of only) for (let i = 1; i <= n; i++) {
    const v = all[key];
    try { const r = await replay(v,timeout); print(v,i,r.status,r.text); }
    catch(e) { print(v,i,'ERR','[' + (e.code ?? e.message) + ']'); process.exitCode = 1; }
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  try { await main(process.argv.slice(2)); }
  catch(e) { console.error('Replay failed: ' + (e.code ?? e.message)); process.exitCode = 1; }
}
