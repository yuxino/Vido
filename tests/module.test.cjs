const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { JSDOM } = require('jsdom');
const { Vido } = require('../dist/vido.cjs');
function fixture({ nested = true, initialError = null, labels, preview, tracks: initialTracks } = {}) {
  const dom = new JSDOM(`<div id="host" class="host"><p>Keep me</p>${nested ? '<video controls poster="old.jpg"><source src="a.mp4" type="video/mp4"></video>' : ''}</div>`, { url: 'https://example.test/' });
  const { document, Event } = dom.window;
  const el = document.getElementById('host');
  const video = el.querySelector('video') ?? document.createElement('video');
  const state = { paused: true, duration: NaN, currentTime: 0, ended: false, error: initialError, playCalls: 0, pauseCalls: 0, loadCalls: 0 };
  for (const key of ['paused', 'duration', 'currentTime', 'ended', 'error']) Object.defineProperty(video, key, { configurable: true, get: () => state[key], set: value => { state[key] = value; } });
  Object.defineProperty(video, 'buffered', { value: { length: 0 } });
  video.play = () => { state.playCalls++; state.paused = false; video.dispatchEvent(new Event('play')); return Promise.resolve(); };
  video.pause = () => { state.pauseCalls++; state.paused = true; video.dispatchEvent(new Event('pause')); };
  video.load = () => { state.loadCalls++; state.currentTime = 0; state.duration = NaN; state.error = null; video.dispatchEvent(new Event('emptied')); };
  const tracks = new dom.window.EventTarget();
  // Model a browser that enables new default tracks even when another cue is visible.
  tracks[Symbol.iterator] = function* () {
    for (const node of video.querySelectorAll('track')) {
      yield node.track ??= { kind: node.kind, label: node.label, language: node.srclang, mode: node.default ? 'showing' : 'disabled' };
    }
  };
  Object.defineProperty(video, 'textTracks', { value: tracks });
  const player = new Vido({ el, video, lang: 'en', labels, preview, tracks: initialTracks });
  const fire = name => video.dispatchEvent(new Event(name));
  const control = name => el.querySelector(`[data-vido-control="${name}"]`);
  return { dom, el, video, state, player, fire, control, Event, tracks };
}
const tick = () => new Promise(resolve => setImmediate(resolve));

function timeline(preview) {
  const f = fixture({ preview }), seek = f.control('seek'), writes = [];
  f.state.duration = 100; f.state.currentTime = 25; f.fire('loadedmetadata');
  Object.defineProperty(f.video, 'currentTime', {
    get: () => f.state.currentTime,
    set: value => { writes.push(value); f.state.currentTime = value; }
  });
  seek.getBoundingClientRect = () => ({ left: 30, width: 200 });
  seek.setPointerCapture = seek.releasePointerCapture = () => {};
  const pointer = (type, clientX, pointerType = 'mouse') => {
    const event = new f.dom.window.MouseEvent(type, { clientX, bubbles: true, cancelable: true });
    seek.dispatchEvent(Object.assign(event, { isPrimary: true, pointerId: 1, pointerType }));
  };
  const key = (key, shiftKey = false) => seek.dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key, shiftKey, bubbles: true, cancelable: true }));
  return { ...f, seek, writes, pointer, key, preview: f.el.querySelector('.vido-preview') };
}

test('ESM and CJS import without browser globals; browser bundle exports both constructors', async () => {
  assert.equal((await import('../dist/vido.js')).default.name, 'Vido');
  assert.equal(typeof Vido, 'function');
  const context = {}; vm.runInNewContext(fs.readFileSync('dist/vido.min.js', 'utf8'), context);
  assert.equal(typeof context.vido, 'function'); assert.equal(context.Vido, context.vido);
  assert.throws(() => new Vido({ el: '#missing' }), /target element not found/);
});
test('enhancement preserves source children and destroy restores native video and unrelated DOM', () => {
  const f = fixture(); const source = f.video.querySelector('source');
  assert.equal(f.video.controls, false); assert.equal(source.getAttribute('src'), 'a.mp4');
  assert.throws(() => new Vido({ el: f.el }), /already has a player/);
  f.player.destroy(); f.player.destroy();
  assert.equal(f.el.className, 'host'); assert.equal(f.el.getAttribute('tabindex'), null);
  assert.equal(f.el.querySelector('.vido-shell'), null); assert.equal(f.video.controls, true);
  assert.equal(f.video.parentElement, f.el); assert.equal(f.video.querySelector('source'), source);
  assert.equal(f.el.firstElementChild.textContent, 'Keep me');
  const second = new Vido({ el: f.el, video: f.video }); second.destroy();
});
test('destroy restores a supplied video from a different location', () => {
  const f = fixture({ nested: false });
  f.player.destroy();
  const holder = f.dom.window.document.createElement('section'); holder.append(f.video); f.el.after(holder);
  const player = new Vido({ el: f.el, video: f.video }); player.destroy();
  assert.equal(f.video.parentElement, holder);
});
test('native media events drive controls and native seek guards unknown/infinite duration', () => {
  const f = fixture(); assert.equal(f.control('seek').disabled, true);
  f.state.duration = 100; f.state.currentTime = 25; f.fire('loadedmetadata');
  assert.equal(f.control('seek').value, '250'); assert.equal(f.control('seek').disabled, false);
  f.control('seek').value = '800'; f.control('seek').dispatchEvent(new f.Event('input'));
  assert.equal(f.state.currentTime, 80);
  f.video.play(); assert.equal(f.control('play').getAttribute('aria-label'), 'Pause');
  f.video.pause(); assert.equal(f.control('play').getAttribute('aria-label'), 'Play');
  f.state.duration = Infinity; f.fire('durationchange'); assert.equal(f.control('seek').disabled, true);
  assert.match(f.el.textContent, /Live/); f.player.destroy();
});
test('hover and drag leave playback running until a single seek on release', () => {
  const f = timeline();
  f.video.play();
  f.pointer('pointermove', 130);
  assert.equal(f.preview.hidden, false); assert.match(f.preview.textContent, /0:50/);
  assert.equal(f.seek.value, '250');
  f.pointer('pointerleave', 240); assert.equal(f.preview.hidden, true);
  f.pointer('pointerdown', 60); f.pointer('pointermove', 180);
  f.state.currentTime++; f.fire('timeupdate');
  assert.match(f.preview.textContent, /1:15/);
  assert.deepEqual(f.writes, []); assert.equal(f.state.pauseCalls, 0);
  f.pointer('pointerup', 210); f.pointer('lostpointercapture', 210);
  assert.deepEqual(f.writes, [90]); assert.equal(f.state.paused, false);
  f.pointer('pointerdown', 31, 'touch'); f.pointer('pointerup', 31, 'touch');
  f.pointer('pointerdown', 229, 'touch'); f.pointer('pointerup', 229, 'touch');
  assert.deepEqual(f.writes, [90, 0.5, 99.5]);
  f.player.destroy();
});
test('cancelling a drag discards the target even when a late release arrives', () => {
  const f = timeline();
  for (const cancel of ['pointercancel', 'lostpointercapture', 'blur', 'Escape']) {
    f.seek.focus(); f.pointer('pointerdown', 200, 'touch');
    assert.equal(f.preview.hidden, false);
    if (cancel === 'Escape') f.key(cancel);
    else if (cancel === 'blur') f.seek.blur();
    else f.pointer(cancel, 200, 'touch');
    f.pointer('pointerup', 200, 'touch');
    assert.equal(f.preview.hidden, true, cancel);
    assert.equal(f.seek.value, '250', cancel);
    assert.deepEqual(f.writes, [], cancel);
  }
  f.player.destroy();
});
test('Shift+arrows preview by seconds, Escape cancels and Enter commits once', () => {
  const f = timeline();
  f.seek.focus();
  assert.equal(f.key('ArrowRight', true), false);
  f.key('ArrowRight', true);
  assert.match(f.preview.textContent, /0:27/);
  assert.match(f.seek.getAttribute('aria-valuetext'), /Preview 0:27/);
  f.key('Escape'); f.key('Enter');
  assert.equal(f.preview.hidden, true); assert.deepEqual(f.writes, []);
  assert.equal(f.seek.getAttribute('aria-valuetext'), '0:25 / 1:40');
  f.key('ArrowLeft', true); f.key('Enter'); f.key('Enter');
  assert.deepEqual(f.writes, [24]);
  assert.equal(f.dom.window.document.activeElement, f.seek);
  for (const key of ['ArrowLeft', 'Home', 'End']) assert.equal(f.key(key), true);
  f.player.destroy();
});
test('invalid duration, live media and media failure cancel previews and guard all seek paths', () => {
  const f = timeline();
  for (const [duration, error] of [[NaN], [Infinity], [0], [100, { code: 4 }]]) {
    f.state.duration = 100; f.fire('durationchange');
    f.pointer('pointerdown', 150);
    f.state.duration = duration; f.state.error = error;
    f.fire(error ? 'error' : 'durationchange');
    f.pointer('pointerup', 150); f.pointer('pointermove', 180);
    f.key('ArrowRight', true); f.key('Enter');
    f.seek.value = '800'; f.seek.dispatchEvent(new f.Event('input'));
    assert.equal(f.preview.hidden, true); assert.equal(f.seek.disabled, true);
    assert.deepEqual(f.writes, []);
  }
  f.player.destroy();
});
test('an old pointer release cannot seek a replacement source or a restored native video', () => {
  const f = timeline();
  f.seek.focus(); f.pointer('pointerdown', 160); f.player.setSource('b.mp4');
  assert.equal(f.dom.window.document.activeElement, f.control('play'));
  f.state.duration = 42; f.fire('loadedmetadata'); f.pointer('pointerup', 200);
  assert.equal(f.preview.hidden, true); assert.deepEqual(f.writes, []);
  f.pointer('pointerdown', 160); f.player.destroy(); f.pointer('pointerup', 200);
  assert.deepEqual(f.writes, []); assert.equal(f.video.controls, true);
});
test('setLanguage keeps playback, focus, caption selection and labels while translating active status', () => {
  const f = fixture({ labels: { seek: 'Scrub' } });
  const track = { kind: 'subtitles', label: 'English', mode: 'showing' };
  f.tracks[Symbol.iterator] = function* () { yield track; };
  f.tracks.dispatchEvent(new f.Event('addtrack'));
  f.state.duration = 100; f.state.currentTime = 25; f.video.playbackRate = 1.5; f.video.play();
  const captions = f.control('captions'); captions.focus();
  f.player.setLanguage('zh');
  assert.equal(f.control('play').title, '暂停'); assert.equal(f.control('seek').getAttribute('aria-label'), 'Scrub');
  assert.equal(f.dom.window.document.activeElement, captions);
  assert.equal(captions.options[0].text, '关闭'); assert.equal(captions.value, '0');
  assert.equal(track.mode, 'showing'); assert.equal(f.video.playbackRate, 1.5);
  assert.equal(f.state.currentTime, 25); assert.equal(f.state.paused, false);
  assert.equal(f.state.loadCalls, 0); assert.equal(f.state.pauseCalls, 0);
  f.state.error = { code: 4 }; f.fire('error'); f.player.setLanguage('en');
  assert.match(f.el.querySelector('[role=status]').textContent, /video could not load/);
  assert.equal(f.control('retry').textContent, 'Retry');
  f.player.destroy();
});
test('sprite loads on demand, follows the latest position and never selects a padded cell', () => {
  const f = timeline({ src: 'frames.webp', frames: 10, columns: 4 });
  const image = () => f.preview.querySelector('img');
  assert.equal(image(), null);
  f.pointer('pointermove', 30);
  const first = image();
  assert.equal(first.src, 'https://example.test/frames.webp');
  assert.equal(first.parentElement.hidden, true);
  assert.equal(f.preview.textContent, '0:00');
  f.pointer('pointermove', 230);
  assert.equal(first, image());
  Object.defineProperties(first, { naturalWidth: { value: 640 }, naturalHeight: { value: 270 } });
  first.dispatchEvent(new f.Event('load'));
  assert.equal(first.parentElement.hidden, false);
  assert.deepEqual([first.style.width, first.style.height], ['400%', '300%']);
  assert.deepEqual([parseFloat(first.style.left), parseFloat(first.style.top)], [-100, -200]);
  f.pointer('pointermove', 110);
  assert.equal(parseFloat(first.style.top), -100);
  assert.equal(f.preview.textContent, '0:40');
  f.player.src = 'local.mp4';
  assert.equal(f.preview.hidden, true);
  f.state.duration = 100; f.fire('loadedmetadata'); f.pointer('pointermove', 230);
  assert.equal(image(), null); assert.equal(f.preview.textContent, '1:40');
  f.player.destroy();
});
test('a failed or stale image never covers the timestamp or retries on every move', () => {
  const f = timeline({ src: '/slow.webp', frames: 5, columns: 2 });
  f.pointer('pointermove', 55);
  const old = f.preview.querySelector('img');
  f.player.setSource('next.mp4', undefined, { src: '/404.png', frames: 1, columns: 1 });
  f.state.duration = 100; f.fire('loadedmetadata'); f.pointer('pointermove', 110);
  const current = f.preview.querySelector('img');
  assert.notEqual(old, current);
  Object.defineProperties(old, { naturalWidth: { value: 640 }, naturalHeight: { value: 270 } });
  old.dispatchEvent(new f.Event('load'));
  current.dispatchEvent(new f.Event('error'));
  f.pointer('pointerleave', 180); f.pointer('pointermove', 180);
  assert.equal(current, f.preview.querySelector('img'));
  assert.equal(current.parentElement.hidden, true);
  assert.equal(f.preview.textContent, '1:15');
  f.player.destroy();
  assert.equal(current.hasAttribute('src'), false);
});
test('invalid sprite URLs or grids fall back to time without creating images', () => {
  for (const [src, frames, columns] of [['javascript:alert(1)', 2, 1], [' ', 10, 1], ['/x', 0, 1], ['/x', 3, 1.5], ['/x', Infinity, 1]]) {
    const f = timeline({ src, frames, columns });
    f.pointer('pointermove', 110);
    assert.equal(f.preview.textContent, '0:40'); assert.equal(f.preview.querySelector('img'), null);
    f.player.destroy();
  }
});
test('exact boundaries survive floating-point rounding and stale hover previews dismiss', () => {
  const f = timeline({ src: '/grid.png', frames: 100, columns: 10 });
  f.pointer('pointermove', 88); // 29% of 100 seconds
  assert.equal(f.preview.textContent, '0:29');
  assert.equal(f.preview.querySelector('img').style.left, '-900%');
  const doc = f.dom.window.document;
  doc.body.dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(f.preview.hidden, true);
  f.pointer('pointermove', 88);
  f.state.duration = 120; f.fire('durationchange'); assert.equal(f.preview.hidden, true);
  f.state.duration = NaN;
  f.el.dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key: 'ArrowLeft' }));
  assert.deepEqual(f.writes, []);
  f.player.destroy();
});
test('rejected play gives recoverable feedback; source changes ignore old rejections', async () => {
  const f = fixture(); let reject;
  f.video.play = () => new Promise((_, r) => { reject = r; });
  f.control('play').click(); reject(new Error('denied')); await tick();
  assert.match(f.el.querySelector('[role="status"]').textContent, /Playback could not start/);
  f.control('play').click(); f.player.setSource('b.mp4', 'b.jpg'); reject(new Error('stale')); await tick();
  assert.equal(f.el.querySelector('[role="status"]').hidden, true);
  assert.equal(f.player.src, 'b.mp4'); assert.match(f.video.poster, /b.jpg$/);
  f.player.destroy();
});
test('pending play can be cancelled and detached controls cannot change playback', async () => {
  const f = fixture(); let reject;
  f.video.play = () => new Promise((_, r) => { reject = r; });
  const play = f.control('play'); play.click(); play.click();
  assert.equal(f.state.pauseCalls, 1); reject(new Error('cancelled')); await tick();
  assert.equal(f.el.querySelector('[role="status"]').hidden, true);
  play.click(); f.player.destroy(); reject(new Error('after destroy')); await tick();
  const before = f.state.pauseCalls; play.click(); assert.equal(f.state.pauseCalls, before);
  assert.equal(f.el.querySelector('[role="status"]'), null);
});
test('media failure offers retry and clears when a new source loads', () => {
  const f = fixture(); f.state.error = { code: 4 }; f.fire('error');
  assert.equal(f.control('seek').disabled, true); assert.equal(f.control('retry').hidden, false);
  f.control('retry').click(); assert.equal(f.state.loadCalls, 1); assert.equal(f.state.playCalls, 1);
  f.fire('canplay'); assert.equal(f.el.querySelector('[role="status"]').hidden, true); f.player.destroy();
});
test('DIY image accepts safe URL as image href and rejects script schemes/markup; motion and color isolated', () => {
  const f = fixture(); f.player.setTheme({ avatar: '/avatar.svg', accent: '#555', motion: false });
  const image = f.el.querySelector('.vido-companion image');
  assert.equal(image.getAttribute('href'), 'https://example.test/avatar.svg');
  assert.equal(f.el.dataset.vidoMotion, 'false');
  f.player.setTheme({ avatar: 'javascript:alert(1)' });
  assert.equal(image.getAttribute('href'), null); assert.equal(f.el.querySelector('script'), null);
  f.player.setTheme({ avatar: '/avatar.svg' });
  f.player.setTheme({ avatar: false });
  assert.equal(image.hasAttribute('href'), false);
  assert.equal(f.el.classList.contains('vido-has-avatar'), false);
  f.player.setTheme({ avatar: '/next.svg' });
  assert.equal(image.getAttribute('href'), 'https://example.test/next.svg');
  assert.equal(f.el.classList.contains('vido-has-avatar'), true);
  f.player.destroy(); assert.equal(f.el.getAttribute('style'), null);
});
test('autoplay always starts muted and options do not discard supplied source nodes', () => {
  const f = fixture(); f.player.destroy();
  const player = new Vido({ el: f.el, video: f.video, autoplay: true, muted: false, tracks: [{ src: '/captions.vtt', srclang: 'en', label: 'English' }] });
  assert.equal(f.video.autoplay, true); assert.equal(f.video.muted, true);
  assert.equal(f.video.querySelectorAll('source').length, 1); assert.equal(f.video.querySelectorAll('track').length, 1);
  player.destroy(); assert.equal(f.video.querySelectorAll('track').length, 0);
});
const subtitle = label => ({ src: '/' + label + '.vtt', srclang: 'en', label });
function selectCaption(f, value) {
  const select = f.control('captions');
  select.value = String(value);
  select.dispatchEvent(new f.Event('change'));
  f.tracks.dispatchEvent(new f.Event('change'));
}
const visibleCaptions = f => [...f.tracks].filter(t => ['subtitles', 'captions'].includes(t.kind) && t.mode === 'showing');
const defaultTrack = label => ({ ...subtitle(label), default: true });
test('a selected page caption survives replacement without a second showing default', () => {
  const f = fixture({ tracks: [defaultTrack('A')] });
  const select = f.control('captions');
  f.video.insertAdjacentHTML('beforeend', '<track kind="captions" label="Page captions">');
  f.tracks.dispatchEvent(new f.Event('addtrack'));
  const [a, host] = f.tracks;
  assert.deepEqual(visibleCaptions(f), [a]);
  selectCaption(f, 1);
  assert.deepEqual(visibleCaptions(f), [host]);
  select.focus();
  f.player.setSource('b.mp4', { tracks: [defaultTrack('B')] });
  const b = f.video.querySelector('track[kind="subtitles"]');
  assert.deepEqual(visibleCaptions(f), [host]);
  assert.equal(b.default, false);
  assert.equal(select.selectedOptions[0].text, 'Page captions');
  assert.equal(f.dom.window.document.activeElement, select);
  // Simulate delayed automatic selection, even without a default attribute.
  b.track.mode = 'showing'; b.dispatchEvent(new f.Event('load'));
  assert.deepEqual(visibleCaptions(f), [host]);
  selectCaption(f, 1);
  assert.deepEqual(visibleCaptions(f), [b.track]);
  assert.equal(select.selectedOptions[0].text, 'B');
  f.player.destroy();
});
test('an externally enabled caption wins regardless of order, without changing other page tracks', () => {
  const f = fixture({ tracks: [defaultTrack('Same')] });
  f.video.insertAdjacentHTML('beforeend', '<track kind="captions" label="Same"><track kind="subtitles" label="Script"><track kind="metadata"><track kind="descriptions">');
  const [a, page, script, metadata, description] = f.tracks;
  script.mode = metadata.mode = 'hidden'; description.mode = 'showing';
  f.tracks.dispatchEvent(new f.Event('addtrack'));
  assert.deepEqual(visibleCaptions(f), [a]);
  page.mode = 'showing'; f.tracks.dispatchEvent(new f.Event('change'));
  assert.equal(a.mode, 'disabled'); assert.equal(page.mode, 'showing');
  assert.equal(f.control('captions').value, '1');
  selectCaption(f, 0);
  assert.equal(a.mode, 'showing'); assert.equal(page.mode, 'disabled');
  assert.equal(script.mode, 'hidden'); assert.equal(metadata.mode, 'hidden'); assert.equal(description.mode, 'showing');
  f.player.setSource('b.mp4', { tracks: [defaultTrack('B')] });
  assert.deepEqual(visibleCaptions(f).map(t => t.label), ['B']);
  assert.equal(f.control('captions').selectedOptions[0].text, 'B');
  f.player.destroy();
});
test('only explicit Off suppresses the next default until the viewer selects captions again', () => {
  const f = fixture({ tracks: [subtitle('No default')] });
  assert.equal(f.control('captions').value, '-1');
  f.player.setSource('a.mp4', { tracks: [defaultTrack('A')] });
  assert.deepEqual(visibleCaptions(f).map(t => t.label), ['A']);
  selectCaption(f, -1); f.player.src = 'a-hd.mp4';
  const next = defaultTrack('B');
  f.player.setSource('b.mp4', { tracks: [next] });
  assert.deepEqual(visibleCaptions(f), []); assert.equal(next.default, true);
  const b = f.video.querySelector('track');
  b.track.mode = 'showing'; b.dispatchEvent(new f.Event('load'));
  assert.deepEqual(visibleCaptions(f), []); assert.equal(f.control('captions').value, '-1');
  selectCaption(f, 0);
  assert.deepEqual(visibleCaptions(f).map(t => t.label), ['B']);
  f.player.setSource('c.mp4', { tracks: [defaultTrack('C')] });
  assert.deepEqual(visibleCaptions(f).map(t => t.label), ['C']);
  f.player.destroy();
});
test('late auto-selection cannot displace a manual track, even after an index change', () => {
  const f = fixture({ tracks: [defaultTrack('A'), subtitle('B')] });
  const [a, b] = f.tracks;
  selectCaption(f, 1);
  f.video.insertAdjacentHTML('afterbegin', '<track kind="captions" label="Page">');
  a.mode = 'showing'; f.tracks.dispatchEvent(new f.Event('change'));
  assert.deepEqual(visibleCaptions(f), [b]); assert.equal(f.control('captions').value, '2');
  f.video.querySelector('track[label="B"]').remove();
  // The menu can still refer to the removed track before removetrack is delivered.
  f.control('captions').dispatchEvent(new f.Event('change'));
  f.tracks.dispatchEvent(new f.Event('removetrack'));
  f.player.setSource('c.mp4', { tracks: [defaultTrack('C')] });
  assert.deepEqual(visibleCaptions(f).map(t => t.label), ['C']);
  f.player.destroy();
});
test('rapid replacement and late events never mutate a removed or surviving page track', () => {
  const f = fixture();
  const host = { kind: 'captions', mode: 'showing', label: 'Page' };
  const nodes = f.tracks[Symbol.iterator];
  let attached = true;
  f.tracks[Symbol.iterator] = function* () { yield* nodes(); if (attached) yield host; };
  f.player.setSource('b.mp4', { tracks: [defaultTrack('B')] });
  const b = f.video.querySelector('track');
  assert.deepEqual(visibleCaptions(f), [host]);
  f.player.setSource('c.mp4', { tracks: [defaultTrack('C')] });
  const c = f.video.querySelector('track');
  b.dispatchEvent(new f.Event('load'));
  assert.deepEqual(visibleCaptions(f), [host]);
  attached = false; f.tracks.dispatchEvent(new f.Event('removetrack'));
  f.player.setSource('d.mp4', { tracks: [defaultTrack('D')] });
  c.dispatchEvent(new f.Event('load')); f.tracks.dispatchEvent(new f.Event('change'));
  assert.deepEqual(visibleCaptions(f).map(t => t.label), ['D']);
  attached = true; f.tracks.dispatchEvent(new f.Event('addtrack'));
  assert.deepEqual(visibleCaptions(f), [host]);
  f.player.destroy(); f.tracks.dispatchEvent(new f.Event('change'));
  assert.equal(host.mode, 'showing'); assert.equal(f.video.querySelector('track'), null);
});
test('quality changes keep the same subtitle nodes, selection and Off setting', () => {
  const f = fixture({ tracks: [subtitle('A'), { ...subtitle('B'), default: true }] });
  const original = [...f.video.querySelectorAll('track')], select = f.control('captions');
  select.focus(); selectCaption(f, 1);
  f.player.src = 'hd.mp4';
  f.player.setSource('sd.mp4', 'sd.jpg', { src: 'sd.webp', frames: 4, columns: 2 });
  assert.equal(f.video.querySelectorAll('track')[1], original[1]);
  assert.equal(original[1].track.mode, 'showing'); assert.equal(select.value, '1');
  selectCaption(f, -1);
  f.player.setSource('hd.mp4', undefined, undefined);
  f.player.setSource('hd.mp4', { poster: 'hd.jpg' });
  assert.equal(f.video.getAttribute('poster'), 'hd.jpg');
  assert.equal(f.video.querySelector('track'), original[0]);
  assert.equal(original[1].track.mode, 'disabled'); assert.equal(select.value, '-1');
  assert.equal(f.dom.window.document.activeElement, select);
  f.player.destroy();
});
test('source options can update poster, preview and tracks together without changing positional calls', () => {
  const f = timeline();
  const sprite = src => ({ src, frames: 4, columns: 2 });
  const inspect = () => {
    f.state.duration = 100; f.fire('loadedmetadata'); f.pointer('pointermove', 110);
    return [f.video.getAttribute('poster'), f.preview.querySelector('img')?.getAttribute('src')];
  };
  f.player.setSource('a.mp4', 'a.jpg', sprite('a.webp'));
  assert.deepEqual(inspect(), ['a.jpg', 'https://example.test/a.webp']);
  f.player.setSource('b.mp4', { poster: 'b.jpg', preview: sprite('b.webp'), tracks: [subtitle('B')] });
  assert.deepEqual(inspect(), ['b.jpg', 'https://example.test/b.webp']);
  const b = f.video.querySelector('track');
  assert.equal(b.label, 'B');
  f.player.setSource('hd.mp4', undefined, sprite('hd.webp'));
  assert.deepEqual(inspect(), [null, 'https://example.test/hd.webp']);
  assert.equal(f.video.querySelector('track'), b);
  f.player.setSource('c.mp4', { tracks: [] });
  assert.deepEqual(inspect(), [null, undefined]); assert.equal(f.video.querySelector('track'), null);
  f.player.destroy();
});
test('explicit source tracks replace subtitles, and clearing the last one moves focus off the hidden control', () => {
  const f = fixture({ tracks: [subtitle('A')] });
  const select = f.control('captions'), doc = f.dom.window.document;
  select.focus(); selectCaption(f, 0);
  f.player.setSource('b.mp4', { tracks: [{ ...subtitle('B'), srclang: 'zh', default: true }] });
  assert.deepEqual([...select.options].map(o => o.text), ['Off', 'B']);
  const b = f.video.querySelector('track');
  assert.equal(b.getAttribute('src'), '/B.vtt'); assert.equal(b.srclang, 'zh'); assert.equal(b.default, true);
  assert.equal(doc.activeElement, select);
  selectCaption(f, 0);
  assert.equal(b.track.mode, 'showing'); assert.ok(f.el.querySelector('.vido-subtitled'));
  f.player.setSource('c.mp4', { tracks: [] });
  assert.equal(f.video.querySelector('track'), null); assert.equal(f.el.querySelector('.vido-subtitled'), null);
  assert.equal(select.hidden, true); assert.equal(doc.activeElement, f.control('play'));
  assert.equal(f.state.loadCalls, 2); assert.equal(f.state.playCalls, 0);
  const mute = f.control('mute'); mute.focus();
  f.player.setSource('d.mp4', { tracks: [subtitle('D')] });
  f.player.setSource('e.mp4', { tracks: [] });
  assert.equal(doc.activeElement, mute);
  f.player.destroy();
});
test('replace, clear and destroy leave host tracks and their modes intact', () => {
  const f = fixture(); f.player.destroy();
  f.video.insertAdjacentHTML('beforeend', '<track kind="captions" label="Host"><track kind="metadata" label="Data">');
  const [host, data] = f.video.querySelectorAll('track');
  const [caption, metadata] = f.tracks;
  caption.mode = 'showing'; metadata.mode = 'hidden';
  const programmatic = { kind: 'captions', label: 'Live', mode: 'disabled' };
  const elements = f.tracks[Symbol.iterator];
  f.tracks[Symbol.iterator] = function* () { yield* elements(); yield programmatic; };
  const player = new Vido({ el: f.el, video: f.video, tracks: [subtitle('Host')] });
  const select = f.control('captions'); select.focus();
  player.setSource('b.mp4', { tracks: [subtitle('B')] });
  assert.deepEqual([...select.options].map(o => o.text), ['关闭', 'Host', 'B', 'Live']);
  player.setSource('c.mp4', { tracks: [] });
  assert.equal(select.hidden, false); assert.equal(select.value, '0');
  assert.deepEqual([...select.options].map(o => o.text), ['关闭', 'Host', 'Live']);
  assert.equal(f.dom.window.document.activeElement, select);
  player.setSource('d.mp4', { tracks: [subtitle('D')] });
  player.destroy(); player.destroy(); player.setSource('ignored.mp4', { tracks: [subtitle('ignored')] });
  assert.equal(f.video.querySelectorAll('track').length, 2);
  assert.equal(host.parentNode, f.video); assert.equal(data.parentNode, f.video);
  assert.equal(caption.mode, 'showing'); assert.equal(metadata.mode, 'hidden');
  assert.equal(programmatic.mode, 'disabled');
  assert.equal(player.src, 'd.mp4');
});
test('rapid switches listen only to the current subtitle, even when loads finish out of order', () => {
  const f = fixture({ tracks: [subtitle('A')] }), select = f.control('captions');
  const a = f.video.querySelector('track');
  f.player.setSource('b.mp4', { tracks: [subtitle('B')] });
  const b = f.video.querySelector('track');
  f.player.setSource('c.mp4', { tracks: [subtitle('C')] });
  const c = f.video.querySelector('track');
  assert.equal(c.label, 'C'); assert.equal(f.video.querySelectorAll('track').length, 1);
  c.track.mode = 'showing'; c.dispatchEvent(new f.Event('load'));
  assert.equal(select.selectedOptions[0].text, 'C');
  selectCaption(f, -1);
  const off = select.options[0];
  for (const old of [b, a]) old.dispatchEvent(new f.Event('load'));
  assert.equal(select.options[0], off);
  for (const name of ['removetrack', 'addtrack', 'change']) f.tracks.dispatchEvent(new f.Event(name));
  assert.equal(select.value, '-1'); assert.equal(c.track.mode, 'disabled');
  assert.deepEqual([...select.options].map(o => o.text), ['Off', 'C']);
  const lastOff = select.options[0];
  f.player.destroy();
  assert.equal(c.parentNode, null);
  f.video.append(c); c.track.mode = 'showing'; c.dispatchEvent(new f.Event('load'));
  f.tracks.dispatchEvent(new f.Event('change'));
  assert.equal(select.options[0], lastOff); assert.equal(select.value, '-1');
});
test('shortcuts scoped to player surface leave input and page interactions alone', () => {
  const f = fixture(); f.state.duration = 100; f.state.currentTime = 20; f.fire('loadedmetadata');
  f.el.dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  assert.equal(f.state.currentTime, 25);
  f.control('seek').dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  assert.equal(f.state.currentTime, 25);
  f.dom.window.document.dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  assert.equal(f.state.playCalls, 0); f.player.destroy();
});
function keydown(target, key, options = {}) {
  const { KeyboardEvent } = target.ownerDocument.defaultView;
  const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...options });
  target.dispatchEvent(event);
  return event.defaultPrevented;
}
test('held Space, K, M and F suppress defaults but toggle once per press', () => {
  const f = fixture();
  let requests = 0;
  f.el.requestFullscreen = () => { requests++; };
  const hold = (target, key) => {
    assert.equal(keydown(target, key), true);
    assert.equal(keydown(target, key, { repeat: true }), true);
  };
  hold(f.el, ' ');
  assert.deepEqual([f.state.playCalls, f.state.pauseCalls], [1, 0]);
  hold(f.el, ' ');
  assert.deepEqual([f.state.playCalls, f.state.pauseCalls], [1, 1]);
  hold(f.video, 'K'); hold(f.video, 'k');
  assert.deepEqual([f.state.playCalls, f.state.pauseCalls], [2, 2]);
  hold(f.el, 'm'); assert.equal(f.video.muted, true);
  hold(f.el, 'M'); assert.equal(f.video.muted, false);
  hold(f.el, 'f'); assert.equal(requests, 1);
  hold(f.el, 'F'); assert.equal(requests, 2);
  f.player.destroy();
});
test('holding an arrow keeps seeking on the surface and stepping through Shift previews', () => {
  const f = timeline();
  for (const key of ['ArrowRight', 'ArrowLeft']) {
    keydown(f.el, key); keydown(f.el, key, { repeat: true });
  }
  assert.deepEqual(f.writes, [30, 35, 30, 25]);
  f.seek.focus();
  keydown(f.seek, 'ArrowRight', { shiftKey: true });
  keydown(f.seek, 'ArrowRight', { shiftKey: true, repeat: true });
  assert.equal(f.preview.textContent, '0:27');
  assert.equal(f.state.currentTime, 25);
  keydown(f.seek, 'Enter'); assert.equal(f.state.currentTime, 27);
  f.player.destroy();
});
test('IME composition owns its keys, including preview confirmation and dismissal', () => {
  const f = timeline();
  f.seek.focus(); f.key('ArrowRight', true);
  for (const ime of [{ isComposing: true }, { keyCode: 229 }]) {
    for (const key of [' ', 'k', 'm', 'f', 'ArrowLeft']) assert.equal(keydown(f.el, key, ime), false);
    for (const key of ['Enter', 'Escape', 'ArrowRight']) assert.equal(keydown(f.seek, key, { ...ime, shiftKey: true }), false);
    assert.equal(keydown(f.control('mute'), 'ArrowDown', ime), false);
    assert.equal(keydown(f.control('speed'), 'ArrowUp', ime), false);
  }
  assert.equal(f.preview.hidden, false); assert.equal(f.preview.textContent, '0:26');
  assert.equal(f.state.playCalls, 0); assert.equal(f.video.muted, false);
  assert.deepEqual(f.writes, []);
  f.key('Escape'); assert.equal(f.preview.hidden, true);
  f.player.destroy();
});
test('the same video cannot be mounted in two different containers', () => {
  const f = fixture(), other = f.dom.window.document.createElement('div');
  assert.throws(() => new Vido({ el: other, video: f.video }), /video already has a player/);
  f.player.destroy();
});
test('a pending fullscreen entry resolves safely after destroy', async () => {
  const f = fixture(); f.player.destroy(); let complete, exits = 0;
  f.el.requestFullscreen = () => new Promise(resolve => { complete = () => { Object.defineProperty(f.dom.window.document, 'fullscreenElement', { configurable: true, value: f.el }); resolve(); }; });
  f.dom.window.document.exitFullscreen = () => { exits++; Object.defineProperty(f.dom.window.document, 'fullscreenElement', { configurable: true, value: null }); return Promise.resolve(); };
  const player = new Vido({ el: f.el, video: f.video });
  f.el.querySelector('[data-vido-control="fullscreen"]').click();
  player.destroy(); complete(); await tick(); assert.equal(exits, 1);
});
test('destroy closes this video picture-in-picture, leaving other videos alone', () => {
  const f = fixture(); let exits = 0;
  Object.defineProperty(f.dom.window.document, 'pictureInPictureElement', { configurable: true, value: f.video });
  f.dom.window.document.exitPictureInPicture = () => { exits++; return Promise.resolve(); };
  f.player.destroy(); assert.equal(exits, 1);
});
test('late enhancement of an already-failed native video immediately exposes error and retry', () => {
  const f = fixture({ initialError: { code: 4 } });
  assert.equal(f.el.querySelector('[role="status"]').hidden, false);
  assert.match(f.el.querySelector('[role="status"]').textContent, /video could not load/);
  assert.equal(f.control('retry').hidden, false);
  assert.equal(f.control('seek').disabled, true);
  f.control('retry').click();
  assert.equal(f.state.loadCalls, 1); assert.equal(f.state.playCalls, 1);
  f.fire('canplay'); assert.equal(f.el.querySelector('[role="status"]').hidden, true);
  f.player.destroy();
});
test('source replacement clears stale artwork and offers recovery for a failed replacement', () => {
  const f = fixture(); assert.equal(f.video.getAttribute('poster'), 'old.jpg');
  f.player.setSource('broken.mp4'); assert.equal(f.video.hasAttribute('poster'), false);
  f.state.error = { code: 4 }; f.fire('error');
  assert.equal(f.control('retry').hidden, false);
  f.control('retry').click(); assert.equal(f.state.loadCalls, 2); assert.equal(f.state.playCalls, 1);
  f.player.setSource('good.mp4', 'good.jpg'); assert.equal(f.video.getAttribute('poster'), 'good.jpg');
  f.state.duration = 42; f.fire('loadedmetadata'); f.fire('canplay');
  assert.equal(f.control('seek').disabled, false); assert.equal(f.el.querySelector('[role="status"]').hidden, true);
  f.player.src = 'third.mp4'; assert.equal(f.video.hasAttribute('poster'), false);
  f.player.destroy();
});
test('multicolor progress accepts a palette, preserves playback/accent, and resets independently', () => {
  const f = fixture(); f.state.duration = 100; f.state.currentTime = 38; f.fire('loadedmetadata');
  f.player.setTheme({ accent: '#555', motion: false, colors: ['#aaa0e8', '#efb4c5', '#f0d6a3', '#b9cbef'] });
  assert.equal(f.el.classList.contains('vido-multicolor'), true);
  const palette = f.el.style.getPropertyValue('--vido-palette');
  assert.match(palette, /^linear-gradient\(90deg,/);
  assert.match(palette, /rgb\(170, 160, 232\)/); assert.match(palette, /rgb\(185, 203, 239\)/);
  assert.match(palette, /#fff calc\(25% - 1px\), #fff calc\(25% \+ 1px\)/);
  assert.equal(f.control('seek').value, '380'); assert.equal(f.el.dataset.vidoMotion, 'false');
  f.player.setTheme({ colors: false });
  assert.equal(f.el.classList.contains('vido-multicolor'), false);
  assert.equal(f.el.style.getPropertyValue('--vido-palette'), '');
  assert.equal(f.el.style.getPropertyValue('--vido-accent'), '#555');
  assert.equal(f.control('seek').value, '380'); f.player.destroy();
});
test('palette updates reject invalid sizes, unsupported colors and CSS injection atomically', () => {
  const f = fixture();
  const invalid = [[], ['red'], Array(7).fill('red'), ['red', 'not-a-color'], ['red', 'blue; background: url(https://example.test)'], ['inherit', 'pink'], ['var(--page-color)', 'pink'], ['env(test)', 'pink'], [null, 'pink'], 'red,blue'];
  for (const colors of invalid) {
    f.player.setTheme({ colors });
    assert.equal(f.el.classList.contains('vido-multicolor'), false);
    assert.equal(f.el.style.getPropertyValue('--vido-palette'), '');
  }
  f.player.setTheme({ colors: ['rebeccapurple', 'rgb(230, 170, 190)'] });
  const previous = f.el.style.getPropertyValue('--vido-palette'); assert.ok(previous);
  for (const colors of invalid) {
    f.player.setTheme({ colors });
    assert.equal(f.el.style.getPropertyValue('--vido-palette'), previous);
  }
  f.player.setTheme({ colors: ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] });
  assert.match(f.el.style.getPropertyValue('--vido-palette'), /purple 100%/);
  f.player.destroy(); assert.equal(f.el.getAttribute('style'), null);
});
test('speed menu supports selection, keyboard navigation, dismissal and cleanup', () => {
  const f = fixture();
  const doc = f.dom.window.document;
  const trigger = f.control('speed');
  const menu = f.el.querySelector('[role=menu]');
  const items = [...menu.querySelectorAll('[role=menuitemradio]')];
  const key = (target, value) => target.dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }));
  trigger.click();
  assert.equal(menu.hidden, false);
  assert.equal(doc.activeElement, items[2]);
  key(doc.activeElement, 'End'); assert.equal(doc.activeElement, items[5]);
  items[5].click();
  assert.equal(f.video.playbackRate, 2);
  assert.equal(trigger.textContent, '2×');
  assert.equal(items[5].getAttribute('aria-checked'), 'true');
  assert.equal(menu.hidden, true); assert.equal(doc.activeElement, trigger);
  key(trigger, 'ArrowDown'); key(doc.activeElement, 'ArrowRight');
  assert.equal(doc.activeElement, items[0]);
  key(doc.activeElement, 'Escape'); assert.equal(menu.hidden, true);
  assert.equal(doc.activeElement, trigger);
  trigger.click(); key(doc.activeElement, 'Tab'); assert.equal(menu.hidden, true);
  trigger.click(); doc.body.dispatchEvent(new f.Event('pointerdown', { bubbles: true }));
  assert.equal(menu.hidden, true);
  f.video.playbackRate = 1.25; f.fire('ratechange');
  assert.equal(items[3].getAttribute('aria-checked'), 'true');
  trigger.click(); f.control('play').focus(); assert.equal(menu.hidden, true);
  f.player.destroy(); items[0].click(); assert.equal(f.video.playbackRate, 1.25);
});
test('loading stays on the video surface and clears on pause or recovery', () => {
  const f = fixture(); const status = f.el.querySelector('[role=status]');
  assert.equal(status.parentElement.className, 'vido-surface');
  f.video.play();
  assert.equal(status.hidden, false);
  assert.equal(status.dataset.vidoLoading, 'true');
  f.fire('waiting'); assert.match(status.textContent, /Loading video/);
  f.video.pause(); assert.equal(status.hidden, true);
  f.video.play(); f.fire('canplay'); assert.equal(status.hidden, true);
  f.state.error = { code: 4 }; f.fire('error');
  assert.equal(status.dataset.vidoLoading, 'false');
  assert.equal(f.control('retry').hidden, false);
  f.player.destroy();
});
test('progress updates preserve existing icons and the focused playback control', () => {
  const f = fixture(); const play = f.control('play');
  play.focus();
  const pausedIcon = play.firstElementChild;
  f.fire('timeupdate'); f.fire('progress');
  assert.equal(play.firstElementChild, pausedIcon);
  f.video.play(); const playingIcon = play.firstElementChild;
  assert.notEqual(playingIcon, pausedIcon);
  f.fire('timeupdate'); f.fire('volumechange');
  assert.equal(play.firstElementChild, playingIcon);
  assert.equal(f.dom.window.document.activeElement, play);
  f.player.destroy();
});
test('the mute button handles volume steps when the range is hidden in a narrow embed', () => {
  const f = fixture(), mute = f.control('mute');
  const press = key => mute.dispatchEvent(new f.dom.window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  mute.focus();
  press('ArrowDown'); assert.equal(f.video.volume, 0.95);
  press('ArrowUp'); press('ArrowUp'); assert.equal(f.video.volume, 1);
  mute.click(); press('ArrowUp'); assert.equal(f.video.volume, 0.05); assert.equal(f.video.muted, false);
  press('ArrowDown'); assert.equal(f.video.muted, true);
  assert.equal(f.dom.window.document.activeElement, mute);
  f.player.destroy();
});

test('retired artwork stays on the dot without an image request; custom URLs still work', () => {
  const f = fixture(), image = f.el.querySelector('svg image');
  for (const avatar of ['../docs/vido-avatar.png?v=1', '/docs/vido-avatar.png#icon',
    'https://yuxino.github.io/Vido/docs/vido-avatar.png',
    'https://raw.githubusercontent.com/yuxino/Vido/main/docs/vido-avatar.png']) {
    f.player.setTheme({ avatar });
    assert.equal(image.getAttribute('href'), null);
    assert.equal(f.el.classList.contains('vido-has-avatar'), false);
  }
  for (const avatar of ['/avatars/play.svg', '/uploads/vido-avatar.png', 'vido-avatar.png',
    'https://cdn.example/docs/vido-avatar.png', '//cdn.example/docs/vido-avatar.png',
    'https://raw.githubusercontent.com/example/site/main/docs/vido-avatar.png']) {
    f.player.setTheme({ avatar });
    assert.equal(image.getAttribute('href'), new URL(avatar, f.el.ownerDocument.baseURI).href);
    assert.equal(f.el.classList.contains('vido-has-avatar'), true);
  }
  f.player.destroy();
});

test('imported site themes retire only specific artwork before assigning SVG href', () => {
  const f = fixture(), image = f.el.querySelector('svg image');
  const root = 'https://img.yuxino.cn/fe-build/vido-web/26/';
  const writes = [], set = image.setAttribute.bind(image);
  image.setAttribute = (key, value) => {
    if (key === 'href') writes.push(value);
    set(key, value);
  };
  for (const path of ['media/vido-avatar.png?v=1', 'vido-portrait-chibi.webp', 'media/vido-avatar%2Epng']) {
    f.player.setTheme({ avatar: '/my/icon.svg' });
    writes.length = 0;
    f.player.setTheme(JSON.parse(JSON.stringify({ avatar: root + path })));
    assert.deepEqual(writes, []);
    assert.equal(image.hasAttribute('href'), false);
    assert.equal(f.el.classList.contains('vido-has-avatar'), false);
  }
  for (const avatar of [root + 'media/other-happy.png', root + 'uploads/vido-avatar.png',
    root.replace('/vido-web/', '/other/') + 'media/vido-avatar.png',
    root.replace('img.yuxino.cn', 'cdn.example') + 'vido-portrait-chibi.webp']) {
    f.player.setTheme({ avatar });
    assert.equal(image.getAttribute('href'), avatar);
  }
  f.player.destroy();
});

test('transport shortcuts stay local after pressing a toolbar button', () => {
  const f = timeline(), play = f.control('play'), mute = f.control('mute');
  play.focus(); play.click();
  assert.equal(f.state.paused, false);
  assert.equal(keydown(play, 'k'), true);
  assert.equal(f.state.paused, true);
  keydown(play, 'k', { repeat: true });
  assert.equal(f.state.paused, true);
  assert.equal(keydown(play, 'ArrowRight'), true);
  assert.deepEqual(f.writes, [30]);
  assert.equal(keydown(play, 'm'), true);
  assert.equal(f.video.muted, true);
  assert.equal(f.el.ownerDocument.activeElement, play);
  assert.equal(keydown(mute, ' '), false);
  assert.equal(keydown(play, 'Enter'), false);
  for (const options of [{ ctrlKey: true }, { altKey: true }, { isComposing: true }]) {
    assert.equal(keydown(play, 'k', options), false);
  }
  const other = f.el.ownerDocument.createElement('button');
  f.el.append(other);
  for (const target of [other, f.control('seek'), f.control('volume'), f.control('captions')]) {
    assert.equal(keydown(target, 'k'), false);
  }
  assert.equal(f.state.paused, true);
  f.player.destroy();
});

test('after dragging, the focused timeline keeps playback keys and native navigation', () => {
  const f = timeline();
  let requests = 0;
  f.el.requestFullscreen = () => { requests++; };
  f.video.play();
  f.pointer('pointerdown', 80);
  f.pointer('pointerup', 130);
  assert.equal(f.el.ownerDocument.activeElement, f.seek);
  for (const key of ['k', ' ', 'm', 'f']) {
    assert.equal(keydown(f.seek, key), true);
    assert.equal(keydown(f.seek, key, { repeat: true }), true);
    if (key === 'k') assert.equal(f.state.paused, true);
  }
  assert.equal(f.state.paused, false);
  assert.equal(f.video.muted, true);
  assert.equal(requests, 1);
  for (const key of ['ArrowLeft', 'ArrowRight', 'Home', 'End']) {
    assert.equal(keydown(f.seek, key), false);
  }
  for (const options of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }]) {
    assert.equal(keydown(f.seek, ' ', options), false);
  }
  assert.deepEqual(f.writes, [50]);
  assert.equal(keydown(f.seek, 'ArrowRight', { shiftKey: true }), true);
  assert.equal(keydown(f.seek, 'Enter'), true);
  assert.deepEqual(f.writes, [50, 51]);
  f.player.destroy();
});

test('timeline keys respect host forms, modifiers, composition and lost focus', () => {
  const f = timeline(), doc = f.el.ownerDocument;
  const form = doc.createElement('form');
  form.innerHTML = '<input type="text"><textarea></textarea><select><option>English</option></select>';
  f.el.append(form);
  let requests = 0;
  f.el.requestFullscreen = () => { requests++; };
  f.seek.focus();
  assert.equal(doc.activeElement, f.seek);
  for (const flags of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { isComposing: true }, { keyCode: 229 }]) {
    for (const key of [' ', 'k', 'm', 'f']) assert.equal(keydown(f.seek, key, flags), false);
  }
  for (const field of [...form.elements, f.control('volume')]) {
    field.focus();
    assert.equal(doc.activeElement, field);
    for (const key of [' ', 'k', 'm', 'f', 'ArrowRight']) assert.equal(keydown(field, key), false);
    assert.equal(keydown(f.seek, 'k'), false);
  }
  assert.deepEqual([f.state.playCalls, f.state.pauseCalls, requests], [0, 0, 0]);
  assert.equal(f.video.muted, false);
  assert.deepEqual(f.writes, []);
  f.player.destroy();
});

test('timeline keys follow focus between players in the same document', () => {
  const f = timeline(), doc = f.el.ownerDocument;
  const host = doc.createElement('div'), video = doc.createElement('video');
  host.append(video);
  f.el.after(host);
  Object.defineProperty(video, 'duration', { value: 60 });
  const tracks = new f.dom.window.EventTarget();
  tracks[Symbol.iterator] = function* () {};
  Object.defineProperty(video, 'textTracks', { value: tracks });
  const other = new Vido({ el: host, video });
  const seek = host.querySelector('[data-vido-control="seek"]');
  f.seek.focus();
  assert.equal(keydown(f.seek, 'm'), true);
  assert.deepEqual([f.video.muted, video.muted], [true, false]);
  seek.focus();
  assert.equal(doc.activeElement, seek);
  assert.equal(keydown(f.seek, 'm'), false);
  assert.equal(keydown(seek, 'm'), true);
  assert.deepEqual([f.video.muted, video.muted], [true, true]);
  assert.equal(doc.activeElement, seek);
  other.destroy();
  assert.equal(keydown(seek, 'm'), false);
  assert.equal(f.video.muted, true);
  f.player.destroy();
});
