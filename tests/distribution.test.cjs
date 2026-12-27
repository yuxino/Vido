const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync, lstatSync } = require('node:fs');
const { createHash } = require('node:crypto');
const { posix } = require('node:path');
const { JSDOM } = require('jsdom');
const pkg = require('../package.json');
const text = file => readFileSync(file, 'utf8');
const contents = new Set(pkg.files);

test('the package types accept both setSource forms and reject mixed arguments', () => {
  require('node:child_process').execFileSync(process.execPath, [
    require.resolve('typescript/bin/tsc'), '--noEmit', '--strict', '--exactOptionalPropertyTypes',
    '--target', 'es2020', '--module', 'esnext', '--moduleResolution', 'bundler', '--rootDir', '.', 'tests/set-source.ts'
  ], { stdio: 'inherit' });
});

test('player downloads include every local README, demo and entry point dependency', () => {
  const check = file => assert.ok(contents.has(file), 'Missing from download: ' + file);
  for (const file of contents) assert.ok(lstatSync(file).isFile(), file);
  for (const file of ['LICENSE', pkg.main, pkg.module, pkg.types, pkg.exports['./style.css'].slice(2)]) check(file);
  for (const readme of ['README.md', 'README_ZH.md']) {
    check(readme);
    const source = text(readme);
    assert.ok(source.includes('file:./vido-' + pkg.version + '.tgz'));
    for (const match of source.matchAll(/\]\(([^)]+)\)|(?:src|href|poster)="([^"]+)"|(?:avatar|src): '((?:avatars|docs)\/[^']+)'/g)) {
      const link = match[1] || match[2] || match[3];
      if (!link.startsWith('http')) check(link);
    }
  }
  for (const page of ['demo/index.html', 'tests/regression.html']) {
    check(page);
    const doc = new JSDOM(text(page)).window.document;
    for (const el of doc.querySelectorAll('[src], [poster], [href]')) {
      for (const attr of ['src', 'poster', 'href']) {
        const link = el.getAttribute(attr);
        if (link && !link.startsWith('data:') && !(el.localName === 'a' && link.startsWith('https://'))) {
          check(posix.join(posix.dirname(page), link));
        }
      }
    }
  }
  assert.equal(text('dist/vido.css'), text('dist/vido.min.css'));
});

test('current and legacy demos use only the local silent sample', () => {
  for (const [file, prefix] of [['demo/index.html', '../docs/'], ['docs/index.html', ''], ['docs/params.json', '']]) {
    const html = file.endsWith('.json') ? JSON.parse(text(file)).body : text(file);
    assert.ok(html.includes(prefix + 'media/vido-motion.mp4'), file);
    assert.ok(html.includes(prefix + 'media/vido-motion.jpg'), file);
    assert.doesNotMatch(html, /https?:[^"'\s]+\.(mp4|mp3|webm|m4a)/i);
  }
  for (const [name, hash] of [
    ['vido-motion.mp4', '04de454c78ce1403bc5fd214cab08a3bb8995d6be963edc332789fab03bdc63e'],
    ['vido-motion.jpg', '70ca17852572a838da81b11ceaff930f81c699a06ce3420e7334bf4397770639']
  ]) {
    assert.equal(createHash('sha256').update(readFileSync('docs/media/' + name)).digest('hex'), hash);
  }
  for (const match of text('demo/demo.js').matchAll(/(?:avatar|src): '\.\.\/([^']+)'/g)) assert.ok(contents.has(match[1]), match[1]);
});

test('default embeds use the native dot and the optional marker is self-contained', () => {
  assert.deepEqual([...contents].filter(file => file.startsWith('avatars/')), ['avatars/play.svg']);
  assert.deepEqual([...contents].filter(file => /\.(png|webp|gif|jpe?g)$/i.test(file)).sort(),
    ['docs/media/vido-frames.jpg', 'docs/media/vido-motion.jpg']);
  assert.doesNotMatch(text('avatars/play.svg'), /<image|<script|href=|url\(/i);
  assert.doesNotMatch(text('demo/demo.js').split('});')[0], /avatar\s*:/);
});
