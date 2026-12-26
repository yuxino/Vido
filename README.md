<div align="center">
  <img src="docs/vido-avatar.png" width="112" alt="Vido chibi projectionist portrait">
  <h1>vido 2</h1>
  <p>A web video player with a customizable progress avatar.</p>
  <a href="https://vido.yuxino.cn">Website & interactive demo</a>
</div>

[English](README.md) · [简体中文](README_ZH.md)

Vido 2 is a TypeScript video player for websites, with **no framework or runtime dependencies**. Playback, volume, seeking, speed and caption controls sit below the picture and use the browser's native video APIs. The progress bar starts with a plain dot; you can replace it with an image of your own.

## Try it

```bash
npm install
npm test
npm start
```

Open [the local demo](http://127.0.0.1:4321/demo/index.html). It starts paused and muted. The build produces ESM, CommonJS, browser-global JavaScript and TypeScript declarations. The browser runtime has an enforced 15 KiB gzip budget; each build reports its current size.

## Add a player

For a website, keep a native video in the HTML so it also works before JavaScript loads:

```html
<link rel="stylesheet" href="dist/vido.css">
<div id="player">
  <video controls playsinline preload="metadata" poster="/poster.webp">
    <source src="/movie.mp4" type="video/mp4">
  </video>
</div>
<script type="module">
  import Vido from './dist/vido.js';
  const player = new Vido({
    el: '#player',
    lang: 'en',
    avatar: '/my-avatar.svg'
  });
</script>
```

The constructor also accepts an empty container with `src`, or an explicit `video` element. Existing `<source>` and `<track>` elements stay intact. For a plain script, load `dist/vido.min.js` and use `new vido(...)` or `new Vido(...)`. With a package/bundler, import the class from `vido` and CSS from `vido/style.css`.

```ts
import Vido from 'vido';
import 'vido/style.css';

const player = new Vido({ el: wrapper, video, lang: 'en' });
player.setTheme({ avatar: '/my-avatar.svg', accent: '#555', motion: false });
player.setSource('/another-movie.mp4', '/another-poster.webp');
// Standard native video methods and events remain available.
await player.video.play();
// Framework cleanup: remove listeners/UI and restore native video controls.
player.destroy();
```

Imports are safe during server rendering. Construct the player after mounting and call `destroy()` when unmounting. There is no iframe or Vue runtime to manage. A supplied video returns to its original DOM position with its current source and playback position. Vido removes any video it created. Handle rejection when calling `player.video.play()` yourself.

Use `player.setLanguage('zh')` or `player.setLanguage('en')` to switch the controls in place. Playback, the selected caption track and custom `labels` stay intact.

## Make it yours

| Option | Default | Meaning |
| --- | --- | --- |
| `el` | Required | A container element or CSS selector |
| `video` | First video inside `el` | A native video to enhance; otherwise Vido creates one |
| `src`, `poster` | Existing video values | Media and poster URLs |
| `preview` | Time only | Optional thumbnail sprite `{ src: string, frames: number, columns: number }` |
| `lang` | `'zh'` | `'zh'` or `'en'`; `labels` overrides individual strings |
| `avatar` | Plain dot | An image URL or `false`; SVG, raster and image blob URLs work |
| `accent` | Neutral charcoal | A CSS color for progress and focus |
| `colors` | `false` | 2–6 concrete CSS colors for a thicker, segmented progress bar; `false` restores the single accent |
| `motion` | `true` | Gentle avatar movement during playback; reduced-motion settings take priority |
| `autoplay`, `muted`, `loop` | Existing video values | Native playback settings; requested autoplay always starts muted |
| `playsinline` | `true` | Inline playback on supported mobile browsers |
| `tracks` | None added | WebVTT subtitle tracks: `{src, srclang, label, default?}` |
| `w`, `h` | Responsive | Legacy width and video-surface height, as CSS lengths or pixel numbers |

`setTheme()` updates only the fields you supply. Pass `avatar: false` to return to the dot. Avatars load through an SVG `<image>` URL; custom markup is never inserted into the page. An upload UI can create an image blob URL and pass it to `setTheme`; your app owns that URL and should revoke it when no longer used. Nothing is uploaded by Vido. The library does not store preferences or track viewers.

For a soft four-color progress bar, pass the same option to the constructor or `setTheme()`:

```ts
player.setTheme({ colors: ['#aaa0e8', '#efb4c5', '#f0d6a3', '#b9cbef'] });
player.setTheme({ colors: false }); // Back to the single accent.
```

Only the progress rail changes: slightly thicker, with small separators between colors. Controls stay neutral. Each palette must contain 2–6 valid color values supported by the browser; an invalid palette leaves the current theme intact. CSS variables and global keywords are not accepted as palette colors. Motion and system reduced-motion behavior are unchanged.

Subtitles appear in a native select only when caption/subtitle tracks exist. Cross-origin VTT needs appropriate CORS headers and the video's `crossorigin` attribute. Picture-in-picture and fullscreen buttons appear when their APIs are available; actual use also depends on browser permissions. On iPhone, fullscreen can use the native video player. Device buttons control volume where mobile browsers restrict it.

## Timeline previews

Hover over the timeline to check a time without interrupting playback. Click or tap to seek. Drag with a mouse or finger to preview, then release to seek once. Escape or a cancelled gesture discards the preview. Seeking and previews require a finite, positive duration.

For thumbnails, supply a single sprite in `preview` at construction or as the third argument to `setSource(src, poster?, preview?)`. Both `setSource(url)` and `player.src = url` clear the previous poster and sprite.

```ts
player.setSource('/clip.mp4', undefined, {
  src: '/clip-frames.webp', frames: 10, columns: 4
});
```

Each frame represents an equal slice of the duration. For a 60-second clip, this example uses one frame every six seconds. Arrange equal-sized cells left to right, then top to bottom. The last two cells of the third row are empty.

Vido requests the sprite once, on first use. If it’s missing or fails to load, the time still appears. Vido never extracts frames from your video or uploads it.

## Controls

Controls adapt to the width of the embed, even in a narrow column on a wide page. Tab moves between native buttons, ranges and selects. Shortcuts elsewhere on the page are untouched.

- **Timeline** — Shift+Left/Right previews in one-second steps. Enter seeks to the preview, Escape cancels. Unmodified arrows and Home/End keep their native slider behavior.
- **Mute button** — Up/Down adjusts volume by five percentage points where the browser allows it.
- **Player surface** — Space/K toggles playback, Left/Right seeks five seconds, M toggles mute and F opens fullscreen.

Speeds: 0.5×, 0.75×, 1×, 1.25×, 1.5×, 2×. Loading and media errors are visible; failed media can be retried. There is no HLS/DASH engine, playlist, account system, analytics or autoplay-with-sound workaround. Browser codec support and server byte-range support still matter.

Stable `data-vido-control` selectors: `player`, `play`, `seek`, `mute`, `volume`, `speed`, `captions`, `pip`, `fullscreen`, `retry`. Seek ranges from 0 to 1000 as a fraction of duration. Volume ranges from 0 to 1. Status uses `data-vido-role="status"`; root `data-vido-state` reflects native paused/playing state.

## Checks and migration

`npm test` checks module/SSR compatibility, native-state synchronization, preserved video nodes, destruction, stale play promises, recovery and safe avatar URLs. `npm run build` verifies types and the runtime budget. [The browser regression page](http://127.0.0.1:4321/tests/regression.html) exercises DOM behavior in a real browser; use the demo for actual decoding, audio, fullscreen and device checks. Automated DOM tests do not prove playback compatibility.

See [the 1.x → 2.0 migration notes](docs/migration-v2.md). Vue model methods and old `.v-*` CSS internals are intentionally gone.

## Demo media and license

The demo uses the original Vido sample, [初音未来 千本樱（电音版）](https://img.yuxino.cn/static/vido/BV19t41187z2_p1.mp4), from [BV19t41187z2](https://www.bilibili.com/video/BV19t41187z2/). It loads that external URL directly; the repository does not bundle or modify the video.

Vido code is [MIT licensed](LICENSE). Vido 2 no longer includes Vue. The Vue 1.0.26 runtime and its MIT copyright notice remain in historical 1.x revisions, not in the 2.0 distribution. Artwork is documented in [brand artwork notes](docs/brand-artwork.md).

## Progress avatar

The demo uses `avatars/gavin-happy.png`, a 192 × 192 transparent PNG of Gavin's white-haired character with lavender eyes and a crescent-moon bow. The image is separate from the JavaScript and displayed inside the SVG progress marker. Use it as your `avatar` option, or supply your own image URL. Set `colors` separately to change the progress bar's palette.

## Legacy GitHub Pages demo

The [legacy demo](https://yuxino.github.io/Vido/) is preserved in `docs/` and published from `main`. It remains separate from the current [Vido 2 website](https://vido.yuxino.cn).
