const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');

test('offline demo offers two local WebVTT tracks until the page is discarded', async () => {
  const listeners = {}, files = new Map();
  let config, destroyed = 0;
  const context = {
    Blob,
    location: { protocol: 'file:' },
    URL: {
      createObjectURL(blob) {
        const url = 'blob:demo/' + files.size;
        files.set(url, blob);
        return url;
      },
      revokeObjectURL(url) { files.delete(url); }
    },
    window: { addEventListener(name, fn) { listeners[name] = fn; } },
    document: { getElementById() { return { addEventListener() {} }; } },
    Vido: class {
      constructor(options) { config = options; }
      destroy() { destroyed++; }
    }
  };
  vm.runInNewContext(readFileSync('demo/demo.js', 'utf8'), context);
  assert.equal(config.avatar, undefined);
  assert.deepEqual(Array.from(config.tracks, track => track.srclang), ['en', 'zh']);
  assert.equal(files.size, 2);
  for (const track of config.tracks) {
    const file = files.get(track.src);
    assert.equal(file.type, 'text/vtt');
    const text = await file.text();
    assert.match(text, /^WEBVTT\n\n00:00\.000 --> /);
    assert.equal(text.match(/ --> /g).length, 3);
  }
  listeners.pagehide({ persisted: true });
  assert.equal(files.size, 2);
  assert.equal(destroyed, 0);
  listeners.pagehide({ persisted: false });
  assert.equal(files.size, 0);
  assert.equal(destroyed, 1);
});
