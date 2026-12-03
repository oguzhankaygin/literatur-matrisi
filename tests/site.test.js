import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, readdirSync} from 'node:fs';

const docs = new URL('../docs/', import.meta.url);
test('Service worker var olan sayfa dosyalarını ve planlanan PNG yollarını kapsar', () => {
  const worker = readFileSync(new URL('sw.js', docs), 'utf8');
  const list = worker.match(/const FILES = \[([\s\S]*?)\];/)[1];
  const paths = [...list.matchAll(/'([^']+)'/g)].map(match => match[1]);
  for (const path of paths) {
    const url = new URL(path, docs);
    if (path.endsWith('.png') && !existsSync(url)) continue;
    assert.ok(existsSync(url), path);
  }
  for (const file of readdirSync(docs)) assert.ok(paths.includes('./' + file) || file === 'lib', file);
  for (const file of readdirSync(new URL('lib/', docs))) assert.ok(paths.includes('./lib/' + file), file);
  const manifest = JSON.parse(readFileSync(new URL('manifest.webmanifest', docs)));
  assert.ok(manifest.short_name.length <= 15);
  for (const icon of manifest.icons) assert.ok(paths.includes(icon.src));
});

test('Service worker: ağ önceliği, çevrimdışı dönüş ve origin sınırı', async () => {
  const {runInNewContext} = await import('node:vm');
  const worker = readFileSync(new URL('sw.js', docs), 'utf8');
  const handlers = new Map();
  const puts = [];
  let online = true;
  let fallback;
  let fetches = 0;
  const network = {ok: true, type: 'basic', clone: () => 'clone'};
  const cache = {
    put: async (request, value) => puts.push([request.url, value]),
    match: async (request, options) => {
      assert.equal(options.ignoreSearch, true);
      return fallback;
    }
  };
  const origin = 'https://site.example';
  runInNewContext(worker, {
    URL,
    self: {location: {origin}, addEventListener: (name, handler) => handlers.set(name, handler)},
    caches: {open: async () => cache},
    fetch: async () => {
      fetches++;
      if (online) return network;
      throw new Error('offline');
    }
  });
  function dispatch(url, method) {
    let handled;
    handlers.get('fetch')({request: {url, method}, respondWith: promise => { handled = promise; }});
    return handled;
  }
  assert.equal(dispatch('https://api.openalex.org/works', 'GET'), undefined);
  assert.equal(dispatch(origin + '/', 'POST'), undefined);
  assert.equal(fetches, 0);
  assert.equal(await dispatch(origin + '/', 'GET'), network);
  assert.deepEqual(puts, [[origin + '/', 'clone']]);
  online = false;
  fallback = 'cached';
  assert.equal(await dispatch(origin + '/?q=1', 'GET'), fallback);
  assert.equal(puts.length, 1);
});
